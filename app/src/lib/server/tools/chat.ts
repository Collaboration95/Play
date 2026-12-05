// Chat tool functions. The chat MCP server, the in-process mock engine and tests all call these.
// One implementation per action: MCP is only a transport over this file.
import type { ChatCard } from '../../contracts/chat-cards'
import type { GamePackage, GenerationStep, SellerDraft } from '../../contracts/harness-types'
import type { StudioPhase } from '../../contracts/studio'
import { emit, waitForActions } from '../bus'
import { newId, store } from '../store'

export class ToolError extends Error {}

function session(sessionId: string) {
  const s = store().sessions.get(sessionId)
  if (!s) throw new ToolError(`Unknown sessionId ${sessionId}`)
  return s
}

/** Long-poll for seller actions. Marks the MCP chat engine as connected. */
export async function waitForSellerAction(input: { sessionId?: string; since?: number; timeoutMs?: number }, from: 'mcp' | 'mock' = 'mcp') {
  if (from === 'mcp') store().engineSeen.chat = Date.now()
  const r = await waitForActions({ sessionId: input.sessionId, since: input.since ?? 0, timeoutMs: input.timeoutMs ?? 20_000 })
  if (from === 'mcp') store().engineSeen.chat = Date.now()
  return r
}

export function getSellerContext(input: { sessionId: string }) {
  const s = session(input.sessionId)
  const product = store().products.get(s.productId) ?? null
  return {
    sessionId: s.sessionId, product, sellerGoal: s.sellerGoal, draft: s.draft, phase: s.phase,
    transcript: s.transcript.slice(-10),
  }
}

export function postMessage(input: { sessionId: string; text: string }) {
  const s = session(input.sessionId)
  s.transcript.push({ role: 'assistant', text: input.text, at: Date.now() })
  emit(s.sessionId, { type: 'text', text: input.text })
  return { ok: true }
}

export function showCard(input: { sessionId: string; card: ChatCard }) {
  const s = session(input.sessionId)
  const card = { ...input.card, cardId: input.card.cardId || newId('card') } as ChatCard
  emit(s.sessionId, { type: 'card', card })
  return { ok: true, cardId: card.cardId }
}

export function updateDraft(input: { sessionId: string; draft: SellerDraft; phase: StudioPhase }) {
  const s = session(input.sessionId)
  s.draft = input.draft
  s.phase = input.phase
  emit(s.sessionId, { type: 'draft', draft: input.draft, phase: input.phase })
  return { ok: true }
}

export function showProgress(input: { sessionId: string; steps: GenerationStep[]; title?: string }) {
  return showCard({
    sessionId: input.sessionId,
    card: { cardId: newId('progress'), kind: 'progress', title: input.title ?? 'Building your game', required: false, steps: input.steps },
  })
}

export function setPreview(input: { sessionId: string; gamePackage: GamePackage }) {
  const s = session(input.sessionId)
  if (!store().templates.has(input.gamePackage.gameTemplate)) throw new ToolError(`Template ${input.gamePackage.gameTemplate} is not registered`)
  s.phase = 'preview'
  emit(s.sessionId, { type: 'preview', gamePackage: input.gamePackage })
  return { ok: true }
}

/** Publishes to the buyer feed (top), creates the voucher budget. */
export function publishGame(input: { sessionId: string; gamePackage: GamePackage; perBuyerCap?: number }) {
  const s = session(input.sessionId)
  const pkg: GamePackage = { ...input.gamePackage, status: 'published', approvedBySeller: true }
  const st = store()
  st.packages.set(pkg.id, { pkg, plays: 0, publishedAt: Date.now(), seed: false })
  st.budgets.set(pkg.id, { packageId: pkg.id, remaining: pkg.reward.type === 'voucher' ? pkg.reward.quantity : 0, perBuyerCap: input.perBuyerCap ?? 1 })
  s.phase = 'published'
  emit(s.sessionId, { type: 'published', packageId: pkg.id, feedPosition: 0 })
  return { ok: true, packageId: pkg.id, feedPosition: 0, feedUrl: `/games?start=${pkg.id}` }
}

export function endTurn(input: { sessionId: string }) {
  session(input.sessionId)
  emit(input.sessionId, { type: 'end' })
  return { ok: true }
}
