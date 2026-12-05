// Chat tool functions. The chat MCP server, the in-process mock engine and tests all call these.
// One implementation per action: MCP is only a transport over this file.
import type {
  CardAnswer, ChatCard, FormCard, McqCard, Option, PlanCard, QuestionnaireCard, QuestionnaireQuestion, TemplatePickerCard,
} from '../../contracts/chat-cards'
import type { GamePackage, GameTemplate, GenerationStep, SellerDraft } from '../../contracts/harness-types'
import type { QueuedSellerAction, StudioPhase } from '../../contracts/studio'
import type { GamePlan } from '../../contracts/game-plan'
import type { SellerSessionContext } from '../../contracts/seller-context'
import { emit, waitForActions, waitForAsk } from '../bus'
import { TEMPLATE_META } from '../fixtures'
import * as jobs from '../jobs'
import { getProductContext, getSellerSessionContext } from '../seller-context'
import { newId, store } from '../store'

export class ToolError extends Error {}

function session(sessionId: string) {
  const s = store().sessions.get(sessionId)
  if (!s) throw new ToolError(`Unknown sessionId ${sessionId}`)
  return s
}

const ASK_MAX_MS = 25_000
const ASK_DEFAULT_MS = 20_000
const clampWait = (ms?: number) => Math.max(0, Math.min(ms ?? ASK_DEFAULT_MS, ASK_MAX_MS))

// ---------- seller action queue ----------

export type SellerActionWithContext = QueuedSellerAction & { context?: SellerSessionContext; contextError?: string }

/** Long-poll for seller actions. Marks the MCP chat engine as connected. Start actions carry the session context. */
export async function waitForSellerAction(
  input: { sessionId?: string; since?: number; timeoutMs?: number; includeAwaited?: boolean },
  from: 'mcp' | 'mock' = 'mcp',
) {
  if (from === 'mcp') store().engineSeen.chat = Date.now()
  const r = await waitForActions({
    sessionId: input.sessionId, since: input.since ?? 0, timeoutMs: input.timeoutMs ?? 20_000, includeAwaited: input.includeAwaited,
  })
  if (from === 'mcp') store().engineSeen.chat = Date.now()
  const actions: SellerActionWithContext[] = r.actions.map((a) => {
    if (a.action.type !== 'start') return a
    try { return { ...a, context: getSellerSessionContext(a.sessionId) } }
    catch (e) { return { ...a, contextError: e instanceof Error ? e.message : String(e) } }
  })
  return { actions, cursor: r.cursor, skippedAwaited: r.skippedAwaited }
}

// ---------- context ----------

/** Product + seller profile + prior answers, always from the server store. */
export function getSessionContext(input: { sessionId: string }): SellerSessionContext {
  session(input.sessionId)
  return getSellerSessionContext(input.sessionId)
}

/** Legacy alias: the session context plus draft, phase and the last 10 transcript lines. */
export function getSellerContext(input: { sessionId: string }) {
  const s = session(input.sessionId)
  return { ...getSellerSessionContext(s.sessionId), draft: s.draft, phase: s.phase, transcript: s.transcript.slice(-10) }
}

// ---------- one-way output ----------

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

/**
 * The GamePackage built for a generation job. Reads `job.gamePackage` (set by the game layer when the job is ready;
 * not part of the GenerationJob contract yet), else the package registered under job.game.packageId.
 */
function packageForJob(sessionId: string, jobId: string): GamePackage {
  const job = jobs.getJob(jobId)
  if (job.sessionId !== sessionId) throw new ToolError(`Job ${jobId} belongs to another session`)
  if (job.status !== 'ready') throw new ToolError(`Job ${jobId} is ${job.status}, not ready; wait for the game_ready event`)
  const pkg = (job as unknown as { gamePackage?: GamePackage }).gamePackage
    ?? (job.game?.packageId ? store().packages.get(job.game.packageId)?.pkg : undefined)
  if (!pkg) throw new ToolError(`Job ${jobId} has no built GamePackage yet`)
  return pkg
}

/** Publishes to the buyer feed (top), creates the voucher budget. Pass gamePackage, or jobId of a ready generation job. */
export function publishGame(input: { sessionId: string; gamePackage?: GamePackage; jobId?: string; perBuyerCap?: number }) {
  const s = session(input.sessionId)
  const source = input.gamePackage ?? (input.jobId ? packageForJob(s.sessionId, input.jobId) : undefined)
  if (!source) throw new ToolError('Pass gamePackage or jobId')
  const pkg: GamePackage = { ...source, status: 'published', approvedBySeller: true }
  const st = store()
  // One live game per product (as in feat/playables): the previous live package for this product leaves the feed
  // (status back to 'validated'); its in-flight plays still complete and its vouchers stay valid.
  const replaced: string[] = []
  for (const [id, e] of st.packages) {
    if (id === pkg.id || e.pkg.productId !== pkg.productId || e.pkg.status !== 'published') continue
    st.packages.set(id, { ...e, pkg: { ...e.pkg, status: 'validated' } })
    replaced.push(id)
  }
  st.packages.set(pkg.id, { pkg, plays: 0, publishedAt: Date.now(), seed: false })
  st.budgets.set(pkg.id, { packageId: pkg.id, remaining: pkg.reward.type === 'voucher' ? pkg.reward.quantity : 0, perBuyerCap: input.perBuyerCap ?? 1 })
  s.phase = 'published'
  emit(s.sessionId, { type: 'published', packageId: pkg.id, feedPosition: 0 })
  return { ok: true, packageId: pkg.id, feedPosition: 0, feedUrl: `/games?start=${pkg.id}`, replaced }
}

export function endTurn(input: { sessionId: string }) {
  session(input.sessionId)
  emit(input.sessionId, { type: 'end' })
  return { ok: true }
}

// ---------- two-way blocking asks ----------

export type AskResult =
  | { status: 'answered'; requestId: string; answer: CardAnswer }
  | { status: 'pending'; requestId: string }

/** Wait for the seller's answer to an ask_* card. requestId = cardId. Returns pending on timeout (call again). */
export async function awaitAnswer(input: { requestId: string; timeoutMs?: number }): Promise<AskResult> {
  const ask = store().asks.get(input.requestId)
  if (!ask) throw new ToolError(`Unknown requestId ${input.requestId}`)
  await waitForAsk(() => Boolean(store().asks.get(input.requestId)?.answer), clampWait(input.timeoutMs))
  const answer = store().asks.get(input.requestId)?.answer
  return answer ? { status: 'answered', requestId: input.requestId, answer } : { status: 'pending', requestId: input.requestId }
}

/**
 * Record a pending ask, render the card, end the seller's turn (unless keepTurnOpen) so the UI unlocks, then block
 * until the seller answers or timeoutMs passes.
 */
export async function askCard(
  sessionId: string, card: ChatCard, timeoutMs?: number, opts: { keepTurnOpen?: boolean } = {},
): Promise<AskResult> {
  const s = session(sessionId)
  const c = { ...card, cardId: card.cardId || newId('ask') } as ChatCard
  if (store().asks.has(c.cardId)) throw new ToolError(`cardId ${c.cardId} was already used`)
  store().asks.set(c.cardId, { requestId: c.cardId, sessionId: s.sessionId, card: c, createdAt: Date.now() })
  emit(s.sessionId, { type: 'card', card: c })
  if (!opts.keepTurnOpen) emit(s.sessionId, { type: 'end' })
  return awaitAnswer({ requestId: c.cardId, timeoutMs })
}

interface AskCommon { sessionId: string; title: string; body?: string; required?: boolean; timeoutMs?: number; keepTurnOpen?: boolean }

export function askMcq(input: AskCommon & { mode: 'single' | 'multi'; options: Option[]; allowOther?: boolean; minSelect?: number; maxSelect?: number }) {
  if (input.mode === 'multi' && input.minSelect != null && input.maxSelect != null && input.minSelect > input.maxSelect) {
    throw new ToolError('minSelect must be <= maxSelect')
  }
  const card: McqCard = {
    cardId: '', kind: 'mcq', title: input.title, body: input.body, required: input.required ?? true,
    mode: input.mode, options: input.options, allowOther: input.allowOther ?? false,
    ...(input.mode === 'multi' ? { minSelect: input.minSelect, maxSelect: input.maxSelect } : {}),
  }
  return askCard(input.sessionId, card, input.timeoutMs, input)
}

export function askSurvey(input: AskCommon & { questions: QuestionnaireQuestion[]; submitLabel?: string }) {
  const ids = new Set(input.questions.map((q) => q.id))
  if (ids.size !== input.questions.length) throw new ToolError('Question ids must be unique')
  for (const q of input.questions) {
    if (q.type !== 'text' && !q.options?.length) throw new ToolError(`Question ${q.id} (${q.type}) needs options`)
  }
  const card: QuestionnaireCard = {
    cardId: '', kind: 'questionnaire', title: input.title, body: input.body, required: input.required ?? true,
    questions: input.questions, submitLabel: input.submitLabel,
  }
  return askCard(input.sessionId, card, input.timeoutMs, input)
}

/** Template options built server-side from the registered templates. */
export function templateOptions(templateIds?: string[], recommended?: string): TemplatePickerCard['options'] {
  const registered = [...store().templates.values()]
  const picked = templateIds?.length ? registered.filter((t) => templateIds.includes(t.id)) : registered
  const unknown = templateIds?.filter((id) => !registered.some((t) => t.id === id)) ?? []
  if (unknown.length) throw new ToolError(`Templates not registered: ${unknown.join(', ')}`)
  if (recommended && !picked.some((t) => t.id === recommended)) throw new ToolError(`recommended ${recommended} is not among the offered templates`)
  if (!picked.length) throw new ToolError('No registered templates to offer')
  return picked.map((t) => {
    const meta = TEMPLATE_META[t.id as GameTemplate]
    return {
      value: t.id, label: meta?.title ?? t.id, hint: meta?.blurb, recommended: t.id === recommended || undefined,
      previewBadge: t.id === recommended ? 'Best fit' : (meta?.bestFor ?? t.mechanic), mechanic: meta?.mechanic ?? t.mechanic,
    }
  })
}

export function pickTemplate(input: Omit<AskCommon, 'title'> & { title?: string; templateIds?: string[]; recommended?: string }) {
  const card: TemplatePickerCard = {
    cardId: '', kind: 'template_picker', title: input.title ?? 'Pick a game', body: input.body, required: input.required ?? true,
    options: templateOptions(input.templateIds, input.recommended),
  }
  return askCard(input.sessionId, card, input.timeoutMs, input)
}

export function askCustomise(input: AskCommon & { fields: FormCard['fields']; submitLabel?: string }) {
  const keys = new Set(input.fields.map((f) => f.key))
  if (keys.size !== input.fields.length) throw new ToolError('Field keys must be unique')
  const card: FormCard = {
    cardId: '', kind: 'form', title: input.title, body: input.body, required: input.required ?? true,
    fields: input.fields, submitLabel: input.submitLabel,
  }
  return askCard(input.sessionId, card, input.timeoutMs, input)
}

function money(value: number, currency: string) {
  return currency === 'MYR' ? `RM${value}` : `${currency} ${value}`
}

/** Plan chips the seller reviews before generation. */
export function planChips(plan: GamePlan): PlanCard['chips'] {
  const products = plan.productIds.map((id) => { try { return getProductContext(id) } catch { return null } })
  const featured = products[0]
  const currency = featured?.currency ?? 'MYR'
  const productLabel = featured ? featured.title + (plan.productIds.length > 1 ? ` +${plan.productIds.length - 1}` : '') : plan.productIds.join(', ')
  const r = plan.reward
  const reward = r.type === 'none'
    ? 'No reward'
    : `${money(r.value, currency)} off x ${r.quantity}, win at ${r.minScoreToWin}+${r.consolation ? `, ${money(1, currency)} consolation` : ''}`
  return [
    { label: 'Game', value: TEMPLATE_META[plan.templateId as GameTemplate]?.title ?? plan.templateId, field: 'templateId' },
    { label: 'Product', value: productLabel, field: 'productIds' },
    { label: 'Difficulty', value: plan.difficulty[0].toUpperCase() + plan.difficulty.slice(1), field: 'difficulty' },
    { label: 'Duration', value: `${plan.durationSeconds}s`, field: 'durationSeconds' },
    { label: 'Reward', value: reward, field: 'reward' },
    { label: 'Copy', value: `${plan.copy.title}: ${plan.copy.cueText}`, field: 'copy' },
  ]
}

/** Validate the plan, then show the plan card (approve / edit) and block for the answer. Invalid plans are returned, not shown. */
export async function confirmPlan(input: Omit<AskCommon, 'title'> & { title?: string; plan: unknown }) {
  session(input.sessionId)
  const v = jobs.validatePlan(withSession(input.plan, input.sessionId))
  if (!v.ok || !v.plan) return { status: 'invalid' as const, issues: v.issues, missing: v.missing }
  const card: PlanCard = {
    cardId: '', kind: 'plan', title: input.title ?? 'Here is the plan', body: input.body, required: input.required ?? true,
    plan: v.plan, chips: planChips(v.plan),
    options: [
      { value: 'approve', label: 'Build it', style: 'primary' },
      { value: 'edit', label: 'Change something', style: 'secondary' },
    ],
  }
  return askCard(input.sessionId, card, input.timeoutMs, input)
}

// ---------- game plans ----------

/** The plan always targets the calling session: sessionId from the tool input wins over plan.sessionId. */
function withSession(plan: unknown, sessionId: string) {
  if (!plan || typeof plan !== 'object' || Array.isArray(plan)) throw new ToolError('plan must be a GamePlan object')
  return { ...(plan as Record<string, unknown>), sessionId }
}

export function draftGamePlan(input: { sessionId: string; plan: unknown }) {
  session(input.sessionId)
  return jobs.draftPlan(withSession(input.plan, input.sessionId))
}

export function submitGamePlan(input: { sessionId: string; plan: unknown; replacesJobId?: string }) {
  session(input.sessionId)
  return jobs.submitPlan(withSession(input.plan, input.sessionId), input.replacesJobId ? { replacesJobId: input.replacesJobId } : undefined)
}

export function getPlanStatus(input: { jobId: string }) {
  const j = jobs.getJob(input.jobId)
  return {
    jobId: j.jobId, planId: j.planId, sessionId: j.sessionId, status: j.status, stage: j.stage, pct: j.pct, message: j.message,
    issues: j.issues, game: j.game, previewUrl: j.previewUrl, error: j.error, progressCardId: j.progressCardId, updatedAt: j.updatedAt,
  }
}
