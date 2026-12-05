// Chat MCP server (/api/mcp/chat). Client: the seller chat engine (Raqmi). Transport only: logic lives in tools/chat.ts.
import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/server'
import * as chat from '../tools/chat'
import { pushAction, subscribe } from '../bus'
import { newId, store, type StudioSession } from '../store'
import type { ChatCard } from '../../contracts/chat-cards'
import type { GamePackage, SellerDraft } from '../../contracts/harness-types'
import type { SellerAction, StudioEvent } from '../../contracts/studio'
import { chatCard, gamePackage, generationStep, run, sellerAction, sellerDraft, studioPhase } from './schemas'
import { registerChatResources } from './resources'

export const CHAT_INSTRUCTIONS = `Seller studio chat engine bridge. Loop: wait_for_seller_action -> get_seller_context -> post_message / show_card / update_draft / show_progress / set_preview / publish_game -> end_turn. Keep the returned cursor and pass it as since. The harness decides cards and options; the LLM only writes copy. Read prompt integrate-chat-engine or resource contract://chat-cards.ts first.`

const sessionId = z.string().min(1).describe('Studio session id from wait_for_seller_action.')

function createSession(productId: string, sellerGoal: string): StudioSession {
  const s: StudioSession = {
    sessionId: newId('sim'), productId, sellerGoal, draft: null, phase: 'understand',
    transcript: [], engine: 'mcp', createdAt: Date.now(),
  }
  store().sessions.set(s.sessionId, s)
  return s
}

function render(e: StudioEvent): string {
  switch (e.type) {
    case 'text': return `assistant: ${e.text}`
    case 'card': {
      const c = e.card
      const opts = 'options' in c ? ` options=[${c.options.map((o) => o.value).join(', ')}]` : ''
      const extra = c.kind === 'decision' ? ` action=${c.action}` : c.kind === 'progress' ? ` steps=${c.steps.map((s) => `${s.id}:${s.status}`).join(',')}` : ''
      return `[card ${c.kind} id=${c.cardId}${c.required ? ' required' : ''}] ${c.title}${opts}${extra}`
    }
    case 'draft': return `[draft phase=${e.phase} template=${e.draft.gameTemplate ?? 'none'}]`
    case 'preview': return `[preview ${e.gamePackage.id} template=${e.gamePackage.gameTemplate}]`
    case 'published': return `[published ${e.packageId} feedPosition=${e.feedPosition}]`
    case 'end': return '[end of turn]'
  }
}

function describeAction(a: SellerAction): string {
  if (a.type === 'start') return `seller (start): product=${a.productId} goal="${a.sellerGoal}"`
  if (a.type === 'text') return `seller: ${a.text}`
  if (a.type === 'engine') return `engine event: ${JSON.stringify(a.event)}`
  const ans = a.answer
  const v = 'value' in ans ? ans.value : JSON.stringify('values' in ans ? ans.values : ans.answers)
  return `seller taps [${ans.kind} ${ans.cardId}] ${v}`
}

/** Dev tool: plays a scripted seller against whichever engine is polling, returns the transcript. */
async function simulateSeller(input: { script: SellerAction[]; productId: string; sellerGoal: string; timeoutPerStepMs?: number }) {
  const s = createSession(input.productId, input.sellerGoal)
  const timeout = input.timeoutPerStepMs ?? 20_000
  const script = input.script[0]?.type === 'start'
    ? input.script
    : [{ type: 'start', productId: input.productId, sellerGoal: input.sellerGoal } as SellerAction, ...input.script]

  const lines: string[] = []
  const lastCard = new Map<string, string>()   // kind -> cardId, for "$last" answers
  let onEnd: (() => void) | null = null
  const unsub = subscribe(s.sessionId, (e) => {
    lines.push(render(e))
    if (e.type === 'card') lastCard.set(e.card.kind, e.card.cardId)
    if (e.type === 'end') onEnd?.()
  })
  try {
    for (const step of script) {
      let action = step
      if (action.type === 'card' && (action.answer.cardId === '$last' || !action.answer.cardId)) {
        action = { ...action, answer: { ...action.answer, cardId: lastCard.get(action.answer.kind) ?? '' } }
      }
      if (action.type === 'text') s.transcript.push({ role: 'seller', text: action.text, at: Date.now() })
      lines.push(describeAction(action))
      const ended = new Promise<boolean>((resolve) => {
        const t = setTimeout(() => { onEnd = null; resolve(false) }, timeout)
        onEnd = () => { clearTimeout(t); onEnd = null; resolve(true) }
      })
      pushAction(s.sessionId, action)
      if (!(await ended)) { lines.push(`[timeout: no end_turn within ${timeout}ms]`); break }
    }
  } finally {
    unsub()
  }
  return { sessionId: s.sessionId, phase: s.phase, transcript: lines.join('\n') }
}

export function initChatServer(server: McpServer) {
  server.registerTool('wait_for_seller_action', {
    title: 'Wait for seller action',
    description: 'Long-poll for the next seller actions (start / text / card tap). Call in a loop; pass the returned cursor as `since` next time. Returns {actions: QueuedSellerAction[], cursor}. Empty actions after timeout is normal: just call again. Polling marks your engine as connected (otherwise the built-in mock engine answers).',
    inputSchema: z.object({
      sessionId: z.string().optional().describe('Only actions for this session. Omit to serve all sessions.'),
      since: z.number().int().min(0).optional().describe('Cursor from the previous call. Default 0.'),
      timeoutMs: z.number().int().min(0).max(25_000).optional().describe('Max wait, <= 25000. Default 20000.'),
    }),
  }, run((a) => chat.waitForSellerAction(a, 'mcp')))

  server.registerTool('get_seller_context', {
    title: 'Get seller context',
    description: 'Read the session after an action arrives: product, sellerGoal, current draft, phase, last 10 transcript lines. Call once per action before deciding what to show.',
    inputSchema: z.object({ sessionId }),
  }, run((a) => chat.getSellerContext(a)))

  server.registerTool('post_message', {
    title: 'Post assistant message',
    description: 'Show an assistant chat bubble to the seller. Short, friendly copy only. Never put prices, reward rules or links in LLM-generated text; those come from cards.',
    inputSchema: z.object({ sessionId, text: z.string().min(1) }),
  }, run((a) => chat.postMessage(a)))

  server.registerTool('show_card', {
    title: 'Show card',
    description: 'Render a typed card (survey, template_picker, customise, decision, progress, preview) in the seller chat. Shape: contract://chat-cards.ts. Which card per phase: contract://studio-phases.md. Options must be legal values decided by the harness. Returns the cardId the seller answer will echo.',
    inputSchema: z.object({ sessionId, card: chatCard }),
  }, run((a) => chat.showCard({ sessionId: a.sessionId, card: a.card as ChatCard })))

  server.registerTool('update_draft', {
    title: 'Update draft',
    description: 'Replace the current SellerDraft and phase. Call whenever the draft or phase changes so the UI summary chip stays current.',
    inputSchema: z.object({ sessionId, draft: sellerDraft, phase: studioPhase }),
  }, run((a) => chat.updateDraft({ sessionId: a.sessionId, draft: a.draft as unknown as SellerDraft, phase: a.phase })))

  server.registerTool('show_progress', {
    title: 'Show generation progress',
    description: 'Shortcut for a progress card while generating/validating a game (phase generating). Pass the GenerationStep[] from the validator.',
    inputSchema: z.object({ sessionId, steps: z.array(generationStep), title: z.string().optional() }),
  }, run((a) => chat.showProgress(a)))

  server.registerTool('set_preview', {
    title: 'Set playable preview',
    description: 'Mount a playable preview of a GamePackage in the studio and move to phase preview. The template must be registered. Follow with a decision card (action publish).',
    inputSchema: z.object({ sessionId, gamePackage }),
  }, run((a) => chat.setPreview({ sessionId: a.sessionId, gamePackage: a.gamePackage as unknown as GamePackage })))

  server.registerTool('publish_game', {
    title: 'Publish game',
    description: 'Publish the package to the top of the buyer feed and create its voucher budget. Only after the seller confirmed the publish decision card. Returns packageId and feedUrl.',
    inputSchema: z.object({ sessionId, gamePackage, perBuyerCap: z.number().int().min(1).optional().describe('Vouchers per buyer. Default 1.') }),
  }, run((a) => chat.publishGame({ sessionId: a.sessionId, gamePackage: a.gamePackage as unknown as GamePackage, perBuyerCap: a.perBuyerCap })))

  server.registerTool('end_turn', {
    title: 'End turn',
    description: 'Close the current seller turn. Always call once after your last message/card for an action, or the seller UI keeps waiting.',
    inputSchema: z.object({ sessionId }),
  }, run((a) => chat.endTurn(a)))

  server.registerTool('simulate_seller', {
    title: 'Simulate seller (dev)',
    description: 'Dev/testing only. Creates a new studio session, plays the scripted seller actions one by one against whichever engine is polling, waits for end_turn after each, and returns the rendered transcript. Use cardId "$last" in a card answer to target the last card of that kind. A start action is prepended if missing. Run your engine loop in parallel, or it times out.',
    inputSchema: z.object({
      script: z.array(sellerAction),
      productId: z.string(),
      sellerGoal: z.string(),
      timeoutPerStepMs: z.number().int().min(100).max(60_000).optional().describe('Default 20000.'),
    }),
  }, run((a) => simulateSeller(a as Parameters<typeof simulateSeller>[0])))

  registerChatResources(server)
}
