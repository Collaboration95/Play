// In-process bridge to Raqmi's seller harness (HTTP, see prototypes/seller-harness/API_CONTRACT.md). Handles seller actions for
// sessions whose engine is 'harness'. The harness is the conversational brain (greeting, discovery questions, template
// recommendation, creative copy, free-text edits); the app's plan loop does the rest, exactly as an MCP chat engine would:
//
//   start -> context (get_seller_context: product + seller profile, server-side) -> harness /discover greeting
//   -> intent (mcq) -> harness discovery questions (questionnaire) -> harness /suggest
//   -> survey (only if the harness asks a clarifying question) -> template_picker (harness recommendation)
//   -> requirements (form, voucher fields bounded by seller.voucherNorms) -> draftPlan -> plan card (confirm)
//   -> approve: submitPlan -> GenerationJob for the game layer; the seller's request stays open while it builds
//   -> engine events: plan_issues (fix form -> resubmit with replacesJobId) | game_ready (preview + publish decision)
//      | generation_failed (requirements form again)
//   -> publish decision: publishGame({ jobId }) (app-authoritative feed + voucher budget)
//
// Product data sent to the harness is always the server-side record, never client input. Vouchers stay app-authoritative:
// this bridge never calls the harness /generate, /publish or /api/feed/:id/complete.
import type { CardAnswer, DecisionCard, FormCard, McqCard, PlanCard, QuestionnaireCard, SurveyCard, TemplatePickerCard } from '../../contracts/chat-cards'
import type {
  DiscoveryPlan, DiscoveryQuestion, Difficulty, GamePackage, GameTemplate, ProductItem, StudioDuration, StudioSuggestion,
} from '../../contracts/harness-types'
import { isStudioDuration, templates as TEMPLATE_IDS } from '../../contracts/harness-types'
import type { QueuedSellerAction, SellerAction, StudioPhase } from '../../contracts/studio'
import type { EngineEvent, GamePlan, PlanIssue } from '../../contracts/game-plan'
import { GAME_PLAN_VERSION } from '../../contracts/game-plan'
import type { SellerSessionContext } from '../../contracts/seller-context'
import { buildDraft, defaultTarget, templateParamsFor, TEMPLATE_META, type RewardInput } from '../fixtures'
import { onAction } from '../bus'
import * as jobs from '../jobs'
import { newId, store } from '../store'
import { endTurn, getSellerContext, planChips, postMessage, publishGame, setPreview, showCard, updateDraft } from '../tools/chat'
import { harnessUrl } from './select'

type Stage = 'intent' | 'discover' | 'survey' | 'template' | 'requirements' | 'plan' | 'building' | 'fix' | 'publish' | 'done'
type Objective = NonNullable<GamePlan['intent']['objective']>
type Norms = SellerSessionContext['seller']['voucherNorms']

interface BridgeState {
  stage: Stage
  harnessId?: string          // harness sessionId
  goal: string
  objective?: Objective
  userPrompt?: string         // intent + discovery answers, sent as suggest.userPrompt
  discovery?: DiscoveryPlan
  discoveryCardId?: string
  quickReplyCards: string[]   // cardIds of non-blocking "Quick replies" mcq cards
  suggestion?: StudioSuggestion
  recommended?: GameTemplate
  template: GameTemplate | null
  targetLabel?: string
  highlight?: string
  cueText?: string
  durationSeconds: StudioDuration
  difficulty: Difficulty
  voucherValue: number
  quantity: number
  minScoreToWin: number
  accentColor: string
  norms: Norms
  plan?: GamePlan & { planId: string }
  jobId?: string
  pkg?: GamePackage
  draftId: string
}

const g = globalThis as unknown as {
  __pcHarnessBridge?: { bus: unknown; unsubscribe: () => void }
  __pcHarnessState?: Map<string, BridgeState>
  __pcHarnessQueue?: Map<string, Promise<void>>
  __pcBus?: unknown
}
const states = () => (g.__pcHarnessState ??= new Map())
const queues = () => (g.__pcHarnessQueue ??= new Map())
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
const isTemplate = (v: unknown): v is GameTemplate => (TEMPLATE_IDS as readonly unknown[]).includes(v)
const DEFAULT_ACCENT = '#ee4d2d'

/** Subscribe once per bus instance (resetBus creates a new bus, so we re-subscribe after a reset). */
export function ensureHarnessBridge() {
  if (g.__pcHarnessBridge && g.__pcHarnessBridge.bus === g.__pcBus && g.__pcBus) return
  g.__pcHarnessBridge?.unsubscribe()
  const unsubscribe = onAction(handle)
  g.__pcHarnessBridge = { bus: g.__pcBus, unsubscribe: () => { unsubscribe() } }
}

function handle(q: QueuedSellerAction) {
  const s = store().sessions.get(q.sessionId)
  if (!s || s.engine !== 'harness') return
  // Serialise turns per session: the harness answers 409 to concurrent edits, and engine events must not interleave.
  const prev = queues().get(q.sessionId) ?? Promise.resolve()
  const next: Promise<void> = prev.then(() => turn(q.sessionId, q.action)).catch((e: unknown) => {
    console.error(`[harness-bridge] ${q.sessionId}: ${(e as Error).message}`)
    try {
      postMessage({ sessionId: q.sessionId, text: `Sorry, the seller harness had a problem: ${(e as Error).message}. Please try again.` })
      const st = states().get(q.sessionId)
      if (st) reemit(q.sessionId, st)
      endTurn({ sessionId: q.sessionId })
    } catch { /* session gone */ }
  })
  queues().set(q.sessionId, next)
}

// ---------- context (server-side only) ----------

/** get_seller_context: product + seller profile from the app store. Throws if the session has no context. */
function context(sessionId: string): SellerSessionContext {
  return getSellerContext({ sessionId })
}

/** The app's own product record (what packages/feed carry). */
function product(sessionId: string): ProductItem {
  const s = store().sessions.get(sessionId)!
  const p = store().products.get(s.productId)
  if (!p) throw new Error(`Unknown product ${s.productId}`)
  const { productId, productName, imageUrl, productFeatures, price, currency, storefrontUrl } = p
  return { productId, productName, imageUrl, productFeatures, price, currency, storefrontUrl }
}

const appBase = () => process.env.APP_PUBLIC_URL || `http://localhost:${process.env.PORT || 3000}`
const absUrl = (u: string | undefined, fallback: string) => {
  try { return new URL(u || fallback, appBase()).href } catch { return new URL(fallback, appBase()).href }
}

/**
 * Server-side product for the harness: ProductItem fields (the harness requires absolute http(s) imageUrl/storefrontUrl,
 * so app-relative URLs are made absolute against APP_PUBLIC_URL) plus the richer ProductContext fields.
 */
function harnessProduct(sessionId: string) {
  const item = product(sessionId)
  const ctx = context(sessionId).product
  const storefrontUrl = absUrl(ctx.storefrontUrl ?? item.storefrontUrl, `/buyer/product/${item.productId}`)
  const { originalPrice, category, images, specs, variants, stock, rating, ratingCount, sold } = ctx
  return {
    productId: item.productId,
    productName: ctx.title || item.productName,
    imageUrl: absUrl(ctx.images?.[0] || item.imageUrl, storefrontUrl),
    productFeatures: ctx.features?.length ? ctx.features : item.productFeatures,
    price: ctx.price ?? item.price,
    currency: ctx.currency || item.currency,
    storefrontUrl,
    originalPrice, category, images, specs, variants, stock, rating, ratingCount, sold,
  }
}

// ---------- harness HTTP ----------

class HarnessError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

async function call<T>(path: string, body: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${harnessUrl()}${path}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store',
      signal: AbortSignal.timeout(45_000),
    })
  } catch (e) {
    throw new HarnessError(0, `harness at ${harnessUrl()} did not answer ${path} (${(e as Error).message})`)
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string }
  if (!res.ok) throw new HarnessError(res.status, `${path}: ${data.error ?? `HTTP ${res.status}`}`)
  return data
}

async function discover(sessionId: string): Promise<DiscoveryPlan | null> {
  try {
    return await call<DiscoveryPlan>('/api/seller/discover', { product: harnessProduct(sessionId), sellerProfile: context(sessionId).seller })
  } catch (e) {
    // 404: harness predates /discover. Other failures (e.g. 502 invalid LLM output): skip discovery questions; the
    // session still runs on the harness (suggest/refine), so this is not a mock fallback.
    console.warn(`[harness-bridge] discover failed, skipping discovery questions: ${(e as Error).message}`)
    return null
  }
}

async function suggest(sessionId: string, st: BridgeState): Promise<StudioSuggestion> {
  const r = await call<StudioSuggestion>('/api/seller/suggest', {
    product: harnessProduct(sessionId), sellerProfile: context(sessionId).seller, sellerGoal: st.goal.slice(0, 200),
    ...(st.userPrompt?.trim() ? { userPrompt: st.userPrompt.trim().slice(0, 1000) } : {}),
  })
  st.harnessId = r.sessionId
  return r
}

/** Runs fn with the harness session id. 409: retry once. 404 (harness restarted): re-suggest, re-pick template, retry once. */
async function withSession<T>(sessionId: string, st: BridgeState, fn: (id: string) => Promise<T>): Promise<T> {
  if (!st.harnessId) await suggest(sessionId, st)
  try {
    return await fn(st.harnessId!)
  } catch (e) {
    if (!(e instanceof HarnessError)) throw e
    if (e.status === 409) { await sleep(300); return fn(st.harnessId!) }
    if (e.status !== 404) throw e
    await suggest(sessionId, st)
    if (st.template) {
      await call<StudioSuggestion>('/api/seller/refine', {
        sessionId: st.harnessId, message: `Use ${TEMPLATE_META[st.template].title}.`, overrides: { gameTemplate: st.template },
      })
    }
    return fn(st.harnessId!)
  }
}

const refine = (sessionId: string, st: BridgeState, body: { message: string; overrides?: Record<string, unknown> }) =>
  withSession(sessionId, st, (id) => call<StudioSuggestion>('/api/seller/refine', { sessionId: id, ...body }))

// ---------- state sync ----------

/** Take the harness's creative (template, target, cue, highlight, difficulty, duration) into the bridge state. */
function absorb(sessionId: string, st: BridgeState, r: StudioSuggestion, opts: { takeTemplate?: boolean } = {}) {
  st.suggestion = r
  const rec = r.recommendedTemplate?.id ?? r.gameTemplate ?? undefined
  if (isTemplate(rec)) st.recommended = rec
  if (opts.takeTemplate && isTemplate(r.gameTemplate)) st.template = r.gameTemplate
  const c = r.draft?.gameConfig
  if (c) {
    if (isStudioDuration(c.durationSeconds)) st.durationSeconds = c.durationSeconds
    if (c.difficulty === 'easy' || c.difficulty === 'medium' || c.difficulty === 'hard') st.difficulty = c.difficulty
    if (c.productHighlight?.trim()) st.highlight = c.productHighlight.trim()
    // Target/cue belong to the harness's template; only keep them when it matches ours.
    if (!st.template || r.gameTemplate === st.template) {
      const t = c.templateParams?.targetLabel
      if (typeof t === 'string' && t.trim()) st.targetLabel = t.trim()
      if (c.cueText?.trim()) st.cueText = c.cueText.trim()
    }
  }
  if (st.template && !st.targetLabel) st.targetLabel = defaultTarget(st.template, product(sessionId))
}

function reward(st: BridgeState): RewardInput {
  return { type: 'voucher', value: st.voucherValue, quantity: st.quantity, minScoreToWin: st.minScoreToWin }
}

function pushDraft(sessionId: string, st: BridgeState, phase: StudioPhase) {
  const draft = buildDraft({
    id: st.draftId, product: product(sessionId), template: st.template, sellerGoal: st.goal,
    durationSeconds: st.durationSeconds, difficulty: st.difficulty, reward: reward(st),
    highlight: st.highlight, targetLabel: st.targetLabel,
  })
  if (draft.gameConfig) {
    draft.gameConfig.theme = { ...draft.gameConfig.theme, accentColor: st.accentColor }
    if (st.cueText) draft.gameConfig.cueText = st.cueText
  }
  if (st.suggestion?.editablePrompt) draft.editablePrompt = st.suggestion.editablePrompt
  updateDraft({ sessionId, draft, phase })
}

const PHASE: Record<Stage, StudioPhase> = {
  intent: 'understand', discover: 'understand', survey: 'understand', template: 'choose_template', requirements: 'customise',
  plan: 'confirm', building: 'generating', fix: 'customise', publish: 'preview', done: 'published',
}

// ---------- cards ----------

const money = (st: BridgeState, v: number) => (st.norms.currency === 'MYR' ? `RM${v}` : `${st.norms.currency} ${v}`)
const maxVoucher = (st: BridgeState) => Math.max(1, Math.min(100, st.norms.maxValue))
/** Vouchers the monthly budget allows at the current value (the app's hard cap is 10000 in total value). */
const maxQuantity = (st: BridgeState) =>
  Math.max(1, Math.min(10_000, Math.floor(Math.min(st.norms.monthlyBudget || jobs.MAX_REWARD_BUDGET, jobs.MAX_REWARD_BUDGET) / Math.max(1, st.voucherValue))))

const INTENTS: { value: string; label: string; objective: Objective; hint: string }[] = [
  { value: 'sales', label: 'Drive sales with a voucher', objective: 'conversion', hint: 'Winners get a voucher for this product' },
  { value: 'explain', label: 'Explain a product feature', objective: 'awareness', hint: 'Shoppers learn one fact by playing' },
  { value: 'clear', label: 'Clear stock', objective: 'clearance', hint: 'Bigger reward, quick game' },
  { value: 'launch', label: 'Launch buzz', objective: 'launch', hint: 'Get a new product noticed' },
]

function intentCard(): McqCard {
  return {
    cardId: newId('card'), kind: 'mcq', title: 'What should this game do for you?', required: true, mode: 'single', allowOther: true,
    options: INTENTS.map((o, i) => ({ value: o.value, label: o.label, hint: o.hint, recommended: i === 0 })),
  }
}

/** The harness's discovery questions as one questionnaire card. */
function discoveryCard(st: BridgeState): QuestionnaireCard | null {
  const qs: DiscoveryQuestion[] = st.discovery?.questions ?? []
  if (!qs.length) return null
  st.discoveryCardId = newId('card')
  return {
    cardId: st.discoveryCardId, kind: 'questionnaire', title: 'A few quick questions', body: 'So the game fits your shoppers.',
    required: true, submitLabel: 'Continue',
    questions: qs.map((q, i) => ({
      id: q.id || `q${i + 1}`, label: q.question, type: 'single', allowOther: true,
      options: q.options.map((o) => ({ value: o, label: o })),
    })),
  }
}

function surveyCard(sessionId: string, st: BridgeState): SurveyCard {
  const features = context(sessionId).product.features
  return {
    cardId: newId('card'), kind: 'survey', title: st.suggestion?.clarifyingQuestion || 'What should shoppers notice?',
    body: 'Pick the one feature the game should show off.', required: true, field: 'productHighlight', mode: 'single', allowOther: true,
    options: features.map((f, i) => ({ value: f, label: f, recommended: f === st.highlight || (!st.highlight && i === 0) })),
  }
}

function templateCard(st: BridgeState): TemplatePickerCard {
  const sug = st.suggestion
  const manual = Boolean(sug?.requiresManualTemplatePick)
  const registered = [...store().templates.keys()].filter(isTemplate)
  const ids = registered.length ? registered : [...TEMPLATE_IDS]
  const rec = st.recommended && ids.includes(st.recommended) ? st.recommended : ids[0]
  return {
    cardId: newId('card'), kind: 'template_picker', title: 'Pick a game',
    body: manual ? 'Choose one of the supported games.' : 'These fit your product. I recommend the first one.', required: true,
    options: [rec, ...ids.filter((t) => t !== rec)].map((t) => {
      const recInfo = t === rec ? sug?.recommendedTemplate : null
      return {
        value: t, label: TEMPLATE_META[t].title, hint: recInfo?.description ?? TEMPLATE_META[t].blurb, recommended: t === rec && !manual,
        previewBadge: recInfo?.previewBadge ?? (t === rec && !manual ? 'Best fit' : TEMPLATE_META[t].bestFor), mechanic: TEMPLATE_META[t].mechanic,
      }
    }),
  }
}

function requirementsCard(st: BridgeState, title = 'Set it up', body?: string): FormCard {
  const unit = st.norms.currency === 'MYR' ? 'RM' : st.norms.currency
  return {
    cardId: newId('card'), kind: 'form', title, required: true, submitLabel: 'Continue',
    body: body ?? `Voucher defaults come from your usual campaigns (${money(st, st.norms.typicalValue)} x ${st.norms.typicalQuantity}).`,
    fields: [
      { key: 'difficulty', label: 'Difficulty', type: 'segmented', value: st.difficulty,
        options: (['easy', 'medium', 'hard'] as const).map((d) => ({ value: d, label: d[0].toUpperCase() + d.slice(1) })) },
      { key: 'durationSeconds', label: 'Duration', type: 'segmented', value: String(st.durationSeconds),
        options: [15, 20, 30].map((d) => ({ value: String(d), label: `${d}s` })) },
      { key: 'voucherValue', label: 'Voucher value', type: 'slider', value: st.voucherValue, min: 1, max: maxVoucher(st), step: 1,
        unit, hint: `You usually give ${money(st, st.norms.typicalValue)}, at most ${money(st, st.norms.maxValue)}` } as FormCard['fields'][number],
      { key: 'quantity', label: 'Vouchers', type: 'number', value: st.quantity, min: 1, max: maxQuantity(st), step: 10 },
      { key: 'accentColor', label: 'Accent colour', type: 'color', value: st.accentColor },
    ],
  }
}

function planCard(plan: GamePlan): PlanCard {
  return {
    cardId: newId('card'), kind: 'plan', title: 'Here is the plan', body: plan.copy.cueText, required: true, plan,
    chips: planChips(plan),
    options: [{ value: 'approve', label: 'Build it', style: 'primary' }, { value: 'edit', label: 'Change something', style: 'secondary' }],
  }
}

function publishCard(st: BridgeState): DecisionCard {
  const t = st.template ? TEMPLATE_META[st.template].title : 'Your game'
  return {
    cardId: newId('card'), kind: 'decision', action: 'publish', title: 'Publish to the Shopee Play feed?', required: true,
    body: `${t} · ${st.durationSeconds}s · ${st.difficulty} · ${money(st, st.voucherValue)} voucher x${st.quantity}`,
    options: [{ value: 'confirm', label: 'Publish', style: 'primary' }, { value: 'edit', label: 'Change something', style: 'secondary' }],
  }
}

/** Non-blocking chips: the harness's suggestedReplies (or discovery quickPrompts). Tapping one = typing it. */
function quickRepliesCard(st: BridgeState, replies: string[] | undefined): McqCard | null {
  const opts = [...new Set((replies ?? []).map((r) => r.trim()).filter(Boolean))].slice(0, 4)
  if (!opts.length) return null
  const cardId = newId('card')
  st.quickReplyCards.push(cardId)
  return { cardId, kind: 'mcq', title: 'Quick replies', required: false, mode: 'single', allowOther: false, options: opts.map((o) => ({ value: o, label: o })) }
}

function emitQuickReplies(sessionId: string, st: BridgeState, r: StudioSuggestion) {
  const c = quickRepliesCard(st, r.suggestedReplies?.length ? r.suggestedReplies : st.discovery?.quickPrompts)
  if (c) showCard({ sessionId, card: c })
}

/** Show the card the current stage waits on (again). */
function reemit(sessionId: string, st: BridgeState) {
  switch (st.stage) {
    case 'intent': return void showCard({ sessionId, card: intentCard() })
    case 'discover': { const c = discoveryCard(st); return void (c && showCard({ sessionId, card: c })) }
    case 'survey': return void showCard({ sessionId, card: surveyCard(sessionId, st) })
    case 'template': return void showCard({ sessionId, card: templateCard(st) })
    case 'requirements': return void showCard({ sessionId, card: requirementsCard(st) })
    case 'fix': return void showCard({ sessionId, card: requirementsCard(st, 'Fix the plan', 'Resubmitting reuses the same build.') })
    case 'plan': return void (st.plan && showCard({ sessionId, card: planCard(st.plan) }))
    case 'publish': return void showCard({ sessionId, card: publishCard(st) })
    case 'building': case 'done': return
  }
}

/** Harness-written reply when present (newer harness), else its scripted intro. */
function intro(r: StudioSuggestion) {
  return r.assistantReply?.trim() || [r.assistantIntro, r.editablePrompt ? `"${r.editablePrompt}"` : ''].filter(Boolean).join(' ')
}

// ---------- plan ----------

function buildPlan(sessionId: string, st: BridgeState): GamePlan {
  const p = product(sessionId)
  const ctx = context(sessionId)
  const template = st.template ?? st.recommended ?? 'perfect-fill'
  const target = st.targetLabel ?? defaultTarget(template, p)
  const title = `${TEMPLATE_META[template].title}: ${ctx.product.title}`.slice(0, 60)
  return {
    v: GAME_PLAN_VERSION,
    ...(st.plan?.planId ? { planId: st.plan.planId } : {}),
    sessionId,
    productIds: [p.productId],
    intent: { goal: st.goal, objective: st.objective, audience: ctx.seller.audience, productHighlight: st.highlight },
    templateId: template,
    mechanicParams: templateParamsFor(template, target),
    difficulty: st.difficulty,
    durationSeconds: st.durationSeconds,
    reward: { type: 'voucher', value: st.voucherValue, quantity: st.quantity, minScoreToWin: st.minScoreToWin, perBuyerCap: 1, consolation: true },
    copy: { title, cueText: (st.cueText || `Stop at ${target}`).slice(0, 120) },
    brand: { accentColor: st.accentColor, mood: 'playful' },
    constraints: [],
    ...(st.suggestion?.editablePrompt ? { sellerPrompt: st.suggestion.editablePrompt.slice(0, 1000) } : {}),
  }
}

const issueText = (issues: PlanIssue[]) => issues.map((i) => `${i.field}: ${i.message}`).join('; ')

/** Copy legal suggestions from issues into the form defaults (still bounded by voucherNorms). */
function applySuggestions(st: BridgeState, issues: PlanIssue[]) {
  for (const i of issues) {
    const s = i.suggestion
    if (s === undefined || s === null) continue
    switch (i.field) {
      case 'difficulty': if (s === 'easy' || s === 'medium' || s === 'hard') st.difficulty = s; break
      case 'durationSeconds': if (isStudioDuration(Number(s))) st.durationSeconds = Number(s) as StudioDuration; break
      case 'reward.value': if (Number(s) > 0) st.voucherValue = clamp(Number(s), 1, maxVoucher(st)); break
      case 'reward.quantity': if (Number(s) >= 1) st.quantity = clamp(Math.round(Number(s)), 1, maxQuantity(st)); break
      case 'reward.minScoreToWin': if (Number.isFinite(Number(s))) st.minScoreToWin = clamp(Number(s), 0, 100); break
      case 'brand.accentColor': if (typeof s === 'string' && /^#[0-9a-fA-F]{6}$/.test(s)) st.accentColor = s; break
      case 'mechanicParams.targetLabel': if (typeof s === 'string' && s) { st.targetLabel = s; st.cueText = undefined } break
      case 'templateId': if (isTemplate(s)) st.template = s; break
    }
  }
}

function applyForm(st: BridgeState, v: Record<string, unknown>) {
  if (v.difficulty === 'easy' || v.difficulty === 'medium' || v.difficulty === 'hard') st.difficulty = v.difficulty
  const d = Number(v.durationSeconds)
  if (isStudioDuration(d)) st.durationSeconds = d
  const val = Number(v.voucherValue)
  if (Number.isFinite(val) && val > 0) st.voucherValue = clamp(Math.round(val), 1, maxVoucher(st))
  const q = Number(v.quantity)
  if (Number.isFinite(q) && q >= 1) st.quantity = clamp(Math.round(q), 1, maxQuantity(st))
  if (typeof v.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(v.accentColor)) st.accentColor = v.accentColor
}

/** draftPlan -> plan card, or the issues + the requirements form again. */
function proposePlan(sessionId: string, st: BridgeState) {
  const r = jobs.draftPlan(buildPlan(sessionId, st))
  if (!r.ok || !r.plan) {
    applySuggestions(st, r.issues)
    st.stage = 'requirements'
    const why = r.issues.length ? issueText(r.issues) : `missing ${r.missing.join(', ')}`
    postMessage({ sessionId, text: `That setup needs a tweak: ${why}. I've filled in values that work.` })
    pushDraft(sessionId, st, PHASE.requirements)
    return void showCard({ sessionId, card: requirementsCard(st, 'Fix the setup') })
  }
  st.plan = r.plan
  st.stage = 'plan'
  const warnings = r.issues.filter((i) => i.severity === 'warning')
  postMessage({ sessionId, text: warnings.length ? `Here's the plan. Note: ${issueText(warnings)}.` : "Here's the plan. Approve it and I'll build the game." })
  pushDraft(sessionId, st, PHASE.plan)
  showCard({ sessionId, card: planCard(r.plan) })
}

/** submitPlan. On success the game layer builds it and reports back through engine actions. Returns true if queued. */
function submit(sessionId: string, st: BridgeState, plan: GamePlan, replacesJobId?: string): boolean {
  const r = jobs.submitPlan(plan, replacesJobId ? { replacesJobId } : undefined)
  if (!r.ok) {
    applySuggestions(st, r.issues)
    st.stage = 'requirements'
    postMessage({ sessionId, text: `I couldn't submit that plan: ${r.issues.length ? issueText(r.issues) : `missing ${r.missing.join(', ')}`}. Let's adjust it.` })
    pushDraft(sessionId, st, PHASE.requirements)
    showCard({ sessionId, card: requirementsCard(st, 'Fix the setup') })
    return false
  }
  st.jobId = r.jobId
  st.plan = { ...plan, planId: r.planId }
  st.pkg = undefined
  st.stage = 'building'
  pushDraft(sessionId, st, PHASE.building)
  postMessage({ sessionId, text: 'Building your game now. This takes a few seconds.' })
  return true
}

// ---------- turns ----------

async function turn(sessionId: string, action: SellerAction) {
  const s = store().sessions.get(sessionId)
  if (!s) return
  if (action.type === 'engine') return engineTurn(sessionId, action.event)
  let st = states().get(sessionId)

  if (action.type === 'start' || !st) {
    const ctx = context(sessionId)
    const n = ctx.seller.voucherNorms
    st = {
      stage: 'intent', goal: action.type === 'start' ? action.sellerGoal : s.sellerGoal, template: null,
      durationSeconds: 20, difficulty: 'easy', minScoreToWin: 70, accentColor: DEFAULT_ACCENT, quickReplyCards: [],
      norms: n, voucherValue: clamp(n.typicalValue, 1, Math.max(1, Math.min(100, n.maxValue))),
      quantity: clamp(n.typicalQuantity, 1, 10_000), highlight: ctx.product.features[0], draftId: newId('pkg'),
    }
    st.quantity = clamp(st.quantity, 1, maxQuantity(st))
    states().set(sessionId, st)
    const plan = await discover(sessionId)
    st.discovery = plan ?? undefined
    const who = ctx.seller.ownerName || ctx.seller.shopName
    const greeting = plan?.greeting?.trim() || `Hi ${who}! Let's turn ${ctx.product.title} into a playable game for ${ctx.seller.shopName}.`
    postMessage({ sessionId, text: greeting })
    pushDraft(sessionId, st, PHASE.intent)
    showCard({ sessionId, card: intentCard() })
    return void endTurn({ sessionId })
  }

  // Building: keep the seller's request open so the progress card streams and game_ready lands in the same turn.
  const keepOpen = action.type === 'card' ? await cardTurn(sessionId, st, action.answer) : await textTurn(sessionId, st, action.text)
  if (!keepOpen) endTurn({ sessionId })
}

/** First suggest of the session (after intent + discovery). */
async function startSuggestion(sessionId: string, st: BridgeState) {
  const r = await suggest(sessionId, st)
  absorb(sessionId, st, r)
  st.stage = r.clarifyingQuestion ? 'survey' : 'template'
  const said = intro(r)
  if (said) postMessage({ sessionId, text: said })
  if (r.clarifyingQuestion && r.clarifyingQuestion.trim() !== said) postMessage({ sessionId, text: r.clarifyingQuestion })
  pushDraft(sessionId, st, PHASE[st.stage])
  emitQuickReplies(sessionId, st, r)
  reemit(sessionId, st)
}

/** Returns true when the seller's request should stay open (a build was queued). */
async function cardTurn(sessionId: string, st: BridgeState, a: CardAnswer): Promise<boolean> {
  if (a.kind === 'mcq' && st.quickReplyCards.includes(a.cardId)) {
    const value = a.other?.trim() || a.values[0] || ''
    return value ? textTurn(sessionId, st, value) : (reemit(sessionId, st), false)
  }
  switch (a.kind) {
    case 'mcq': {
      if (st.stage !== 'intent') { postMessage({ sessionId, text: 'That question has expired.' }); reemit(sessionId, st); return false }
      const picked = INTENTS.find((o) => o.value === a.values[0])
      const other = a.other?.trim()
      st.objective = picked?.objective ?? 'engagement'
      const label = other || picked?.label || 'Get shoppers playing'
      const original = st.goal.trim()
      st.goal = original && original.toLowerCase() !== label.toLowerCase() ? `${label} (${original})` : label
      store().sessions.get(sessionId)!.sellerGoal = st.goal
      st.userPrompt = `Goal: ${label}.`
      if (st.discovery?.questions?.length) {
        st.stage = 'discover'
        postMessage({ sessionId, text: `${picked ? picked.label : 'Got it'}. A few quick questions so the game fits your shoppers:` })
        pushDraft(sessionId, st, PHASE.discover)
        reemit(sessionId, st)
        return false
      }
      await startSuggestion(sessionId, st)
      return false
    }
    case 'questionnaire': {
      if (st.stage !== 'discover') { postMessage({ sessionId, text: 'That question has expired.' }); reemit(sessionId, st); return false }
      const qs = st.discovery?.questions ?? []
      const lines = qs.map((q, i) => {
        const x = a.answers[q.id || `q${i + 1}`]
        const v = x?.other?.trim() || x?.text?.trim() || x?.values?.join(', ') || ''
        return v ? `${q.question} ${v}.` : ''
      }).filter(Boolean)
      st.userPrompt = [st.userPrompt, ...lines].filter(Boolean).join(' ')
      await startSuggestion(sessionId, st)
      return false
    }
    case 'survey': {
      const highlight = a.other?.trim() || a.values[0] || context(sessionId).product.features[0]
      st.highlight = highlight
      // sellerGoal is frozen after suggest on the harness, so the answer goes in as a refine message.
      const r = await refine(sessionId, st, { message: `Show off ${highlight}.` })
      absorb(sessionId, st, r)
      st.highlight = highlight
      st.stage = 'template'
      postMessage({ sessionId, text: `Great, let's make shoppers notice ${highlight}. ${intro(r)}`.trim() })
      pushDraft(sessionId, st, PHASE.template)
      emitQuickReplies(sessionId, st, r)
      reemit(sessionId, st)
      return false
    }
    case 'template_picker': {
      if (!isTemplate(a.value)) { postMessage({ sessionId, text: 'Please pick one of the games on the card.' }); reemit(sessionId, st); return false }
      const title = TEMPLATE_META[a.value].title
      const changed = st.template !== a.value
      st.template = a.value
      if (changed) { st.targetLabel = undefined; st.cueText = undefined }
      // An overrides-only refine is a 400 on the harness, so always send a message with it.
      const r = await refine(sessionId, st, { message: `Use ${title}.`, overrides: { gameTemplate: a.value } })
      absorb(sessionId, st, r)
      st.stage = 'requirements'
      postMessage({ sessionId, text: `${title} it is. ${r.assistantReply?.trim() || ''} A few settings:`.replace(/\s+/g, ' ').trim() })
      pushDraft(sessionId, st, PHASE.requirements)
      showCard({ sessionId, card: requirementsCard(st) })
      return false
    }
    case 'form': {
      applyForm(st, a.values)
      if (st.stage === 'fix' && st.jobId) {
        // Fixing a plan the game engine rejected: revise and resubmit, reusing the same progress card.
        postMessage({ sessionId, text: 'Thanks, resubmitting with your changes.' })
        return submit(sessionId, st, buildPlan(sessionId, st), st.jobId)
      }
      proposePlan(sessionId, st)
      return false
    }
    case 'plan': {
      if (st.stage !== 'plan') { postMessage({ sessionId, text: 'That plan is no longer current.' }); reemit(sessionId, st); return false }
      if (a.value === 'approve') return submit(sessionId, st, st.plan ?? buildPlan(sessionId, st))
      if (a.note?.trim()) await applyText(sessionId, st, a.note)
      st.stage = 'requirements'
      postMessage({ sessionId, text: 'Sure, change anything below.' })
      pushDraft(sessionId, st, PHASE.requirements)
      showCard({ sessionId, card: requirementsCard(st) })
      return false
    }
    case 'decision': {
      if (st.stage !== 'publish' || !st.pkg || !st.jobId) { postMessage({ sessionId, text: 'Nothing to confirm right now.' }); return false }
      if (a.value === 'confirm') {
        const r = publishGame({ sessionId, jobId: st.jobId })
        st.stage = 'done'
        const pkg = store().packages.get(r.packageId)?.pkg ?? st.pkg
        updateDraft({ sessionId, draft: { ...pkg, status: 'published' }, phase: PHASE.done })
        postMessage({ sessionId, text: `${TEMPLATE_META[pkg.gameTemplate]?.title ?? 'Your game'} is live at the top of the Shopee Play feed: ${r.feedUrl}` })
        return false
      }
      st.stage = 'requirements'
      st.pkg = undefined
      postMessage({ sessionId, text: a.value === 'edit' ? 'Sure. Change the settings and I will rebuild it.' : "OK, I won't publish it. Change anything below." })
      pushDraft(sessionId, st, PHASE.requirements)
      showCard({ sessionId, card: requirementsCard(st) })
      return false
    }
    default:
      postMessage({ sessionId, text: 'Noted.' })
      reemit(sessionId, st)
      return false
  }
}

/** Free-text edit through harness /refine. Returns what changed (template, difficulty, duration, target). */
async function applyText(sessionId: string, st: BridgeState, text: string): Promise<{ changes: string[]; r: StudioSuggestion }> {
  const before = { template: st.template, difficulty: st.difficulty, duration: st.durationSeconds, target: st.targetLabel }
  const r = await refine(sessionId, st, { message: text.slice(0, 500) })
  const wasTemplate = st.template
  // A seller who already picked a game can switch it by asking; before the picker, the harness only recommends.
  absorb(sessionId, st, r, { takeTemplate: Boolean(wasTemplate) && isTemplate(r.gameTemplate) && r.gameTemplate !== wasTemplate })
  if (st.template !== wasTemplate) { st.targetLabel = undefined; st.cueText = undefined; absorb(sessionId, st, r) }
  // Voucher wording ("RM8 voucher") is applied locally, bounded by voucherNorms; the harness never sets rewards.
  const rm = text.toLowerCase().match(/rm\s?(\d+)/)
  const changes: string[] = []
  if (st.template && st.template !== before.template) changes.push(TEMPLATE_META[st.template].title)
  if (st.difficulty !== before.difficulty) changes.push(`difficulty ${st.difficulty}`)
  if (st.durationSeconds !== before.duration) changes.push(`${st.durationSeconds}s`)
  if (st.targetLabel && st.targetLabel !== before.target && before.target) changes.push(`target ${st.targetLabel}`)
  if (rm) {
    st.voucherValue = clamp(Number(rm[1]), 1, maxVoucher(st))
    st.quantity = clamp(st.quantity, 1, maxQuantity(st))
    changes.push(`${money(st, st.voucherValue)} voucher${Number(rm[1]) > st.voucherValue ? ` (your max is ${money(st, st.norms.maxValue)})` : ''}`)
  }
  return { changes, r }
}

async function textTurn(sessionId: string, st: BridgeState, text: string): Promise<boolean> {
  switch (st.stage) {
    case 'building': postMessage({ sessionId, text: "Still building. I'll show the preview as soon as it's ready." }); return false
    case 'done': postMessage({ sessionId, text: 'Your game is live. Start a new session to make another one.' }); return false
    case 'intent': return cardTurn(sessionId, st, { cardId: '', kind: 'mcq', values: [], other: text })
    case 'discover': {
      // A typed reply answers the open questions as a whole.
      st.userPrompt = [st.userPrompt, text.trim()].filter(Boolean).join(' ')
      await startSuggestion(sessionId, st)
      return false
    }
  }
  const { changes, r } = await applyText(sessionId, st, text)
  if (st.stage === 'survey') st.stage = 'template'
  // Edits after a build or plan go back through the plan card.
  if (st.stage === 'publish' || st.stage === 'plan') { st.stage = 'requirements'; st.pkg = undefined }
  const reply = r.assistantReply?.trim() || ''
  postMessage({ sessionId, text: changes.length ? `Done: ${changes.join(', ')}. ${reply}`.trim() : (reply || intro(r) || 'Noted.') })
  pushDraft(sessionId, st, PHASE[st.stage])
  emitQuickReplies(sessionId, st, r)
  reemit(sessionId, st)
  return false
}

// ---------- engine events (from the game layer) ----------

function engineTurn(sessionId: string, e: EngineEvent) {
  const st = states().get(sessionId)
  if (!st || e.kind === 'build_progress') return // the progress card is updated in place by jobs.ts
  if (e.jobId !== st.jobId) return // stale (superseded) job

  switch (e.kind) {
    case 'plan_issues': {
      applySuggestions(st, e.issues)
      st.stage = 'fix'
      postMessage({ sessionId, text: `The game engine flagged the plan: ${issueText(e.issues)}. I've filled in values that work; check and resubmit.` })
      pushDraft(sessionId, st, PHASE.fix)
      reemit(sessionId, st)
      break
    }
    case 'game_ready': {
      const pkg = jobs.getJobPackage(e.jobId)
      st.pkg = pkg
      st.stage = 'publish'
      updateDraft({ sessionId, draft: { ...pkg, status: 'draft' }, phase: PHASE.publish })
      setPreview({ sessionId, gamePackage: pkg })
      postMessage({ sessionId, text: 'Built and tested. Try it, then publish when you are happy:' })
      reemit(sessionId, st)
      break
    }
    case 'generation_failed': {
      st.stage = 'requirements'
      st.jobId = undefined
      postMessage({ sessionId, text: `The build failed: ${e.reason}. Adjust the settings and I'll try again.` })
      pushDraft(sessionId, st, PHASE.requirements)
      reemit(sessionId, st)
      break
    }
  }
  // Closes the seller's open "Build it" request. With no request open, 'end' is dropped and the rest is backlogged.
  endTurn({ sessionId })
}
