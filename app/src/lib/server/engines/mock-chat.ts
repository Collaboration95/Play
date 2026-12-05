// Built-in scripted chat engine (CHAT_ENGINE=mock). Handles seller actions for sessions whose engine is 'mock' and
// drives the UI only through tools/chat.ts + jobs.ts, mirroring the recommended chat-layer flow of an MCP engine:
//   start -> greeting (seller context) -> intent (mcq) -> template_picker -> requirements (form) -> draftPlan
//   -> plan card -> approve: submitPlan, end turn -> engine events from the game layer:
//      build_progress: nothing (the progress card updates itself)
//      plan_issues: message + fix form -> resubmit with replacesJobId
//      game_ready: preview + publish decision -> confirm: publishGame
//      generation_failed: message + requirements form
// In-process engines never block on a card: each answer arrives as the next seller action.
import type { CardAnswer, DecisionCard, FormCard, McqCard, PlanCard, TemplatePickerCard } from '../../contracts/chat-cards'
import type { Difficulty, GamePackage, GameTemplate, ProductItem, StudioDuration } from '../../contracts/harness-types'
import { isStudioDuration, templates as TEMPLATE_IDS } from '../../contracts/harness-types'
import type { QueuedSellerAction, SellerAction, StudioPhase } from '../../contracts/studio'
import type { EngineEvent, GamePlan, PlanIssue } from '../../contracts/game-plan'
import { GAME_PLAN_VERSION } from '../../contracts/game-plan'
import type { SellerSessionContext } from '../../contracts/seller-context'
import {
  buildDraft, buildGamePackage, cueFor, defaultSellerGoal, defaultTarget, gameTitleFor, ideaFor, templateParamsFor, TEMPLATE_META,
  type RewardInput,
} from '../fixtures'
import { onAction } from '../bus'
import { newId, store } from '../store'
import * as jobs from '../jobs'
import { getSellerSessionContext } from '../seller-context'
import { endTurn, postMessage, publishGame, setPreview, showCard, updateDraft } from '../tools/chat'

type Stage = 'intent' | 'template' | 'requirements' | 'plan' | 'building' | 'fix' | 'publish' | 'done'
type Objective = NonNullable<GamePlan['intent']['objective']>

interface Norms { typicalValue: number; maxValue: number; typicalQuantity: number; currency: string }

interface MockState {
  stage: Stage
  goal: string
  /** True when the seller typed no goal and the server default (defaultSellerGoal) is in use. */
  goalDefaulted?: boolean
  objective?: Objective
  highlight?: string
  template: GameTemplate | null
  targetLabel?: string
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
  __pcMockChat?: { bus: unknown; unsubscribe: () => void }
  __pcMockState?: Map<string, MockState>
  __pcMockQueue?: Map<string, Promise<void>>
  __pcBus?: unknown
}
const states = () => (g.__pcMockState ??= new Map())
const queues = () => (g.__pcMockQueue ??= new Map())

/** Subscribe once per bus instance (resetBus creates a new bus, so we re-subscribe after a reset). */
export function ensureMockChatEngine() {
  if (g.__pcMockChat && g.__pcMockChat.bus === g.__pcBus && g.__pcBus) return
  g.__pcMockChat?.unsubscribe()
  const unsubscribe = onAction(handle)
  g.__pcMockChat = { bus: g.__pcBus, unsubscribe: () => { unsubscribe() } }
}

function handle(q: QueuedSellerAction) {
  const s = store().sessions.get(q.sessionId)
  if (!s || s.engine !== 'mock') return
  // Serialise turns per session so an engine event never interleaves with a seller turn.
  const prev = queues().get(q.sessionId) ?? Promise.resolve()
  const next: Promise<void> = prev.then(() => turn(q.sessionId, q.action)).catch((e: unknown) => {
    try {
      postMessage({ sessionId: q.sessionId, text: `Sorry, something went wrong: ${(e as Error).message}` })
      endTurn({ sessionId: q.sessionId })
    } catch { /* session gone */ }
  })
  queues().set(q.sessionId, next)
}

// ---------- context ----------

const DEFAULT_NORMS: Norms = { typicalValue: 5, maxValue: 20, typicalQuantity: 100, currency: 'MYR' }
const DEFAULT_ACCENT = '#ee4d2d'

function product(sessionId: string): ProductItem & { seller?: string } {
  const s = store().sessions.get(sessionId)!
  const p = store().products.get(s.productId)
  if (!p) throw new Error(`Unknown product ${s.productId}`)
  return p
}

/** Seller context from seller-context.ts; falls back to the store product so the mock never dies on a missing profile. */
function sellerContext(sessionId: string): { title: string; shopName: string; features: string[]; norms: Norms } {
  let ctx: SellerSessionContext | undefined
  try { ctx = getSellerSessionContext(sessionId) } catch (e) {
    console.warn(`[mock-chat] getSellerSessionContext failed, using store product: ${(e as Error).message}`)
  }
  const p = product(sessionId)
  const n = ctx?.seller.voucherNorms
  return {
    title: ctx?.product.title ?? p.productName,
    shopName: ctx?.seller.shopName ?? p.seller ?? 'your shop',
    features: ctx?.product.features.length ? ctx.product.features : p.productFeatures,
    norms: n ? { typicalValue: n.typicalValue, maxValue: n.maxValue, typicalQuantity: n.typicalQuantity, currency: n.currency } : DEFAULT_NORMS,
  }
}

const money = (st: MockState, v: number) => (st.norms.currency === 'MYR' ? `RM${v}` : `${st.norms.currency} ${v}`)
const isTemplate = (v: unknown): v is GameTemplate => (TEMPLATE_IDS as readonly unknown[]).includes(v)
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
const maxVoucher = (st: MockState) => Math.max(1, Math.min(100, st.norms.maxValue))

function recommend(p: ProductItem, goal: string): GameTemplate {
  const text = [p.productName, goal, ...p.productFeatures].join(' ').toLowerCase()
  if (/\d+\s?ml|capacity|volume|bottle|fill/.test(text)) return 'perfect-fill'
  if (/colou?r|style|variant|cap|hat/.test(text)) return 'cap-toss'
  if (/case|drop|fit|protect|compatib/.test(text)) return 'case-match'
  return 'perfect-fill'
}

function reward(st: MockState): RewardInput {
  return { type: 'voucher', value: st.voucherValue, quantity: st.quantity, minScoreToWin: st.minScoreToWin }
}

function pushDraft(sessionId: string, st: MockState, phase: StudioPhase) {
  const draft = buildDraft({
    id: st.draftId, product: product(sessionId), template: st.template, sellerGoal: st.goal,
    durationSeconds: st.durationSeconds, difficulty: st.difficulty, reward: reward(st),
    highlight: st.highlight, targetLabel: st.targetLabel,
  })
  if (draft.gameConfig) draft.gameConfig.theme = { ...draft.gameConfig.theme, accentColor: st.accentColor }
  updateDraft({ sessionId, draft, phase })
}

// ---------- cards ----------

const INTENTS: { value: string; label: string; objective: Objective; hint: string }[] = [
  { value: 'explain', label: 'Explain a product feature', objective: 'awareness', hint: 'Shoppers learn one fact by playing' },
  { value: 'sales', label: 'Drive sales with a voucher', objective: 'conversion', hint: 'Winners get a voucher for this product' },
  { value: 'clear', label: 'Clear stock', objective: 'clearance', hint: 'Bigger reward, quick game' },
  { value: 'launch', label: 'Launch buzz', objective: 'launch', hint: 'Get a new product noticed' },
]

function intentCard(): McqCard {
  return {
    cardId: newId('card'), kind: 'mcq', title: 'What should this game do for you?', required: true,
    mode: 'single', allowOther: true,
    options: INTENTS.map((o, i) => ({ value: o.value, label: o.label, hint: o.hint, recommended: i === 1 })),
  }
}

function templateCard(p: ProductItem, goal: string, durationSeconds: number): TemplatePickerCard {
  const rec = recommend(p, goal)
  const registered = [...store().templates.keys()].filter(isTemplate)
  const ids = registered.length ? registered : [...TEMPLATE_IDS]
  const ordered = ids.includes(rec) ? [rec, ...ids.filter((t) => t !== rec)] : ids
  return {
    cardId: newId('card'), kind: 'template_picker', title: 'Pick a game',
    body: `${ideaFor(ordered[0], durationSeconds, defaultTarget(ordered[0], p))} I recommend ${TEMPLATE_META[ordered[0]].title}.`,
    required: true,
    options: ordered.map((t) => ({
      value: t, label: TEMPLATE_META[t].title, hint: TEMPLATE_META[t].blurb, recommended: t === ordered[0],
      previewBadge: t === ordered[0] ? 'Best fit' : TEMPLATE_META[t].bestFor, mechanic: TEMPLATE_META[t].mechanic,
    })),
  }
}

function requirementsCard(st: MockState, title = 'Set it up', body = 'Defaults come from your usual vouchers. Change anything.'): FormCard {
  return {
    cardId: newId('card'), kind: 'form', title, body, required: true, submitLabel: 'Continue',
    fields: [
      { key: 'difficulty', label: 'Difficulty', type: 'segmented', value: st.difficulty,
        options: (['easy', 'medium', 'hard'] as const).map((d) => ({ value: d, label: d[0].toUpperCase() + d.slice(1) })) },
      { key: 'durationSeconds', label: 'Duration', type: 'segmented', value: String(st.durationSeconds),
        options: [15, 20, 30].map((d) => ({ value: String(d), label: `${d}s` })) },
      { key: 'voucherValue', label: 'Voucher value', type: 'slider', value: st.voucherValue, min: 1, max: maxVoucher(st), step: 1,
        unit: st.norms.currency === 'MYR' ? 'RM' : st.norms.currency, hint: `You usually give ${money(st, st.norms.typicalValue)}` },
      { key: 'quantity', label: 'Vouchers', type: 'number', value: st.quantity, min: 1, max: 10_000, step: 10 },
      { key: 'accentColor', label: 'Accent colour', type: 'color', value: st.accentColor },
    ],
  }
}

function planCard(st: MockState, plan: GamePlan): PlanCard {
  return {
    cardId: newId('card'), kind: 'plan', title: 'Here is the plan', body: plan.copy.cueText, required: true, plan,
    chips: [
      { label: 'Game', value: st.template ? TEMPLATE_META[st.template].title : plan.templateId, field: 'templateId' },
      { label: 'Goal', value: plan.intent.goal, field: 'intent.goal' },
      { label: 'Difficulty', value: plan.difficulty, field: 'difficulty' },
      { label: 'Duration', value: `${plan.durationSeconds}s`, field: 'durationSeconds' },
      { label: 'Reward', value: `${money(st, st.voucherValue)} off x ${st.quantity}`, field: 'reward' },
    ],
    options: [
      { value: 'approve', label: 'Build it', style: 'primary' },
      { value: 'edit', label: 'Change something', style: 'secondary' },
    ],
  }
}

function publishCard(st: MockState): DecisionCard {
  const t = st.template ? TEMPLATE_META[st.template].title : 'Your game'
  return {
    cardId: newId('card'), kind: 'decision', action: 'publish', title: 'Publish to the feed?', required: true,
    body: `${t} · ${st.durationSeconds}s · ${st.difficulty} · ${money(st, st.voucherValue)} voucher x${st.quantity}`,
    options: [
      { value: 'confirm', label: 'Publish', style: 'primary' },
      { value: 'edit', label: 'Tweak it', style: 'secondary' },
    ],
  }
}

// ---------- plan ----------

function buildPlan(sessionId: string, st: MockState): GamePlan {
  const p = product(sessionId)
  const template = st.template ?? 'perfect-fill'
  const target = st.targetLabel ?? defaultTarget(template, p)
  return {
    v: GAME_PLAN_VERSION,
    ...(st.plan?.planId ? { planId: st.plan.planId } : {}),
    sessionId,
    productIds: [p.productId],
    intent: { goal: st.goal, objective: st.objective, productHighlight: st.highlight },
    templateId: template,
    mechanicParams: templateParamsFor(template, target),
    difficulty: st.difficulty,
    durationSeconds: st.durationSeconds,
    reward: { type: 'voucher', value: st.voucherValue, quantity: st.quantity, minScoreToWin: st.minScoreToWin, perBuyerCap: 1, consolation: true },
    copy: { title: gameTitleFor(template).slice(0, 60), cueText: cueFor(template, target).slice(0, 120) },
    brand: { accentColor: st.accentColor, mood: 'playful' },
    constraints: [],
  }
}

function issueText(issues: PlanIssue[]) {
  return issues.map((i) => `${i.field}: ${i.message}`).join('; ')
}

/** Copy legal suggestions from issues into the form defaults. */
function applySuggestions(st: MockState, issues: PlanIssue[]) {
  for (const i of issues) {
    const s = i.suggestion
    if (s === undefined || s === null) continue
    switch (i.field) {
      case 'difficulty': if (s === 'easy' || s === 'medium' || s === 'hard') st.difficulty = s; break
      case 'durationSeconds': if (isStudioDuration(Number(s))) st.durationSeconds = Number(s) as StudioDuration; break
      case 'reward.value': if (Number(s) > 0) st.voucherValue = clamp(Number(s), 1, maxVoucher(st)); break
      case 'reward.quantity': if (Number(s) >= 1) st.quantity = clamp(Math.round(Number(s)), 1, 10_000); break
      case 'reward.minScoreToWin': if (Number.isFinite(Number(s))) st.minScoreToWin = clamp(Number(s), 0, 100); break
      case 'brand.accentColor': if (typeof s === 'string' && /^#[0-9a-fA-F]{6}$/.test(s)) st.accentColor = s; break
      case 'mechanicParams.targetLabel': if (typeof s === 'string' && s) st.targetLabel = s; break
    }
  }
}

function applyForm(st: MockState, v: Record<string, unknown>) {
  if (v.difficulty === 'easy' || v.difficulty === 'medium' || v.difficulty === 'hard') st.difficulty = v.difficulty
  const d = Number(v.durationSeconds)
  if (isStudioDuration(d)) st.durationSeconds = d
  const val = Number(v.voucherValue)
  if (Number.isFinite(val) && val > 0) st.voucherValue = clamp(Math.round(val), 1, maxVoucher(st))
  const q = Number(v.quantity)
  if (Number.isFinite(q) && q >= 1) st.quantity = clamp(Math.round(q), 1, 10_000)
  if (typeof v.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(v.accentColor)) st.accentColor = v.accentColor
}

/** draftPlan -> plan card, or the issues + the requirements form again. */
function proposePlan(sessionId: string, st: MockState) {
  const r = jobs.draftPlan(buildPlan(sessionId, st))
  if (!r.ok || !r.plan) {
    applySuggestions(st, r.issues)
    st.stage = 'requirements'
    const why = r.issues.length ? issueText(r.issues) : `missing ${r.missing.join(', ')}`
    postMessage({ sessionId, text: `That setup needs a tweak: ${why}. I've filled in values that work.` })
    pushDraft(sessionId, st, 'customise')
    showCard({ sessionId, card: requirementsCard(st, 'Fix the setup') })
    return
  }
  st.plan = r.plan
  st.stage = 'plan'
  const warnings = r.issues.filter((i) => i.severity === 'warning')
  postMessage({ sessionId, text: warnings.length ? `Here's the plan. Note: ${issueText(warnings)}.` : "Here's the plan. Approve it and I'll build the game." })
  pushDraft(sessionId, st, 'confirm')
  showCard({ sessionId, card: planCard(st, r.plan) })
}

/** submitPlan; on success the game layer takes over and reports back through engine actions. */
function submit(sessionId: string, st: MockState, plan: GamePlan, replacesJobId?: string) {
  const r = jobs.submitPlan(plan, replacesJobId ? { replacesJobId } : undefined)
  if (!r.ok) {
    applySuggestions(st, r.issues)
    st.stage = 'requirements'
    postMessage({ sessionId, text: `I couldn't submit that plan: ${r.issues.length ? issueText(r.issues) : `missing ${r.missing.join(', ')}`}. Let's adjust it.` })
    pushDraft(sessionId, st, 'customise')
    showCard({ sessionId, card: requirementsCard(st, 'Fix the setup') })
    return
  }
  st.jobId = r.jobId
  st.plan = { ...plan, planId: r.planId }
  st.stage = 'building'
  pushDraft(sessionId, st, 'generating')
  postMessage({ sessionId, text: 'Building your game...' })
}

/** The GamePackage the game layer produced for a job. getJobPackage is added to jobs.ts by the game worktree. */
function jobPackage(sessionId: string, st: MockState, jobId: string, packageId: string): GamePackage {
  const get = (jobs as unknown as { getJobPackage?: (id: string) => GamePackage | undefined }).getJobPackage
  const pkg = get?.(jobId)
  if (pkg) return pkg
  console.warn(`[mock-chat] no package for job ${jobId} (jobs.getJobPackage ${get ? 'returned nothing' : 'missing'}); building one from the plan`)
  return buildGamePackage({
    id: packageId, product: product(sessionId), template: st.template ?? 'perfect-fill', sellerGoal: st.goal,
    durationSeconds: st.durationSeconds, difficulty: st.difficulty, reward: reward(st),
    highlight: st.highlight, targetLabel: st.targetLabel, status: 'validated',
  })
}

// ---------- script ----------

async function turn(sessionId: string, action: SellerAction) {
  const s = store().sessions.get(sessionId)
  if (!s) return
  if (action.type === 'engine') return engineTurn(sessionId, action.event)
  let st = states().get(sessionId)

  if (action.type === 'start' || !st) {
    const ctx = sellerContext(sessionId)
    const typed = (action.type === 'start' ? action.sellerGoal : s.sellerGoal)?.trim()
    const goal = typed || defaultSellerGoal(product(sessionId))
    if (!typed) s.sellerGoal = goal
    st = {
      stage: 'intent', goal, goalDefaulted: !typed, template: null, durationSeconds: 20, difficulty: 'easy',
      voucherValue: clamp(ctx.norms.typicalValue, 1, Math.max(1, Math.min(100, ctx.norms.maxValue))),
      quantity: clamp(ctx.norms.typicalQuantity, 1, 10_000), minScoreToWin: 70, accentColor: DEFAULT_ACCENT,
      norms: ctx.norms, highlight: ctx.features[0], draftId: newId('pkg'),
    }
    states().set(sessionId, st)
    const sells = ctx.features.length ? ` Your listing highlights ${ctx.features.slice(0, 3).join(', ')}.` : ''
    postMessage({ sessionId, text: `Hi ${ctx.shopName}! Let's turn ${ctx.title} into a playable game.${sells}` })
    pushDraft(sessionId, st, 'understand')
    showCard({ sessionId, card: intentCard() })
    return void endTurn({ sessionId })
  }

  if (action.type === 'card') cardTurn(sessionId, st, action.answer)
  else textTurn(sessionId, st, action.text)
  endTurn({ sessionId })
}

function cardTurn(sessionId: string, st: MockState, a: CardAnswer) {
  const p = product(sessionId)
  switch (a.kind) {
    case 'mcq': {
      if (st.stage !== 'intent') return void postMessage({ sessionId, text: 'Noted.' })
      const picked = INTENTS.find((o) => o.value === a.values[0])
      const other = a.other?.trim()
      st.objective = picked?.objective ?? 'engagement'
      const label = other || picked?.label || 'Get shoppers playing'
      const original = st.goal.trim()
      // A server-default goal is already the seller-facing line: keep it unless the seller wrote their own.
      if (st.goalDefaulted) { if (other) { st.goal = other; st.goalDefaulted = false } }
      else st.goal = original && original.toLowerCase() !== label.toLowerCase() ? `${label} (${original})` : label
      store().sessions.get(sessionId)!.sellerGoal = st.goal
      st.stage = 'template'
      postMessage({ sessionId, text: `${picked ? picked.label : 'Got it'}. These games from your library fit ${p.productName}:` })
      pushDraft(sessionId, st, 'choose_template')
      showCard({ sessionId, card: templateCard(p, `${st.goal} ${st.highlight ?? ''}`, st.durationSeconds) })
      return
    }
    case 'template_picker': {
      st.template = a.value
      st.targetLabel = defaultTarget(a.value, p)
      st.stage = 'requirements'
      postMessage({ sessionId, text: `${TEMPLATE_META[a.value].title} it is. A few settings:` })
      pushDraft(sessionId, st, 'customise')
      showCard({ sessionId, card: requirementsCard(st) })
      return
    }
    case 'form': {
      applyForm(st, a.values)
      if (st.stage === 'fix' && st.jobId) {
        // Fixing a plan the game engine rejected: revise and resubmit, reusing the same progress card.
        postMessage({ sessionId, text: 'Thanks, resubmitting with your changes.' })
        return submit(sessionId, st, buildPlan(sessionId, st), st.jobId)
      }
      return proposePlan(sessionId, st)
    }
    case 'plan': {
      if (st.stage !== 'plan') return void postMessage({ sessionId, text: 'That plan is no longer current.' })
      if (a.value === 'approve') return submit(sessionId, st, st.plan ?? buildPlan(sessionId, st))
      if (a.note?.trim()) applyText(st, a.note)
      st.stage = 'requirements'
      postMessage({ sessionId, text: 'Sure, change anything below.' })
      pushDraft(sessionId, st, 'customise')
      showCard({ sessionId, card: requirementsCard(st) })
      return
    }
    case 'decision': {
      if (st.stage !== 'publish' || !st.pkg) return void postMessage({ sessionId, text: 'Nothing to confirm right now.' })
      if (a.value === 'confirm') {
        const r = publishGame({ sessionId, gamePackage: st.pkg })
        st.stage = 'done'
        postMessage({ sessionId, text: `${TEMPLATE_META[st.pkg.gameTemplate]?.title ?? 'Your game'} is live at the top of the playable feed: ${r.feedUrl}` })
        return
      }
      if (a.value === 'edit') {
        st.stage = 'requirements'
        st.pkg = undefined
        postMessage({ sessionId, text: 'Sure. Change the settings and I will rebuild it.' })
        pushDraft(sessionId, st, 'customise')
        showCard({ sessionId, card: requirementsCard(st) })
        return
      }
      postMessage({ sessionId, text: "OK, I won't publish it. Tap Publish on the card whenever you're ready." })
      return
    }
    default:
      postMessage({ sessionId, text: 'Noted.' })
  }
}

/** Light-touch tweaks from free text. Returns what changed. */
function applyText(st: MockState, text: string): string[] {
  const t = text.toLowerCase()
  const changes: string[] = []
  if (/harder|\bhard\b|difficult|challeng/.test(t)) { st.difficulty = 'hard'; changes.push('difficulty hard') }
  else if (/easier|\beasy\b|simple/.test(t)) { st.difficulty = 'easy'; changes.push('difficulty easy') }
  else if (/medium|normal/.test(t)) { st.difficulty = 'medium'; changes.push('difficulty medium') }
  const dur = t.match(/\b(15|20|30)\s?(s|sec|secs|seconds)\b/)
  if (dur) { st.durationSeconds = Number(dur[1]) as StudioDuration; changes.push(`${dur[1]}s`) }
  const rm = t.match(/rm\s?(\d+)/)
  if (rm) { st.voucherValue = clamp(Number(rm[1]), 1, maxVoucher(st)); changes.push(`${money(st, st.voucherValue)} voucher`) }
  const ml = t.match(/(\d+)\s?ml/)
  if (ml && st.template === 'perfect-fill') { st.targetLabel = `${ml[1]}ml`; changes.push(`target ${ml[1]}ml`) }
  return changes
}

function textTurn(sessionId: string, st: MockState, text: string) {
  switch (st.stage) {
    case 'building':
      return void postMessage({ sessionId, text: "Still building. I'll show the preview as soon as it's ready." })
    case 'publish':
      return void postMessage({ sessionId, text: 'Your game is ready. Publish it from the card, or tap Tweak it to change settings.' })
    case 'done':
      return void postMessage({ sessionId, text: 'Your game is live. Start a new session to make another one.' })
  }
  // Before submit: apply simple tweaks to the defaults, keep the stage (the open card stays in the UI).
  const changes = st.stage === 'intent' ? [] : applyText(st, text)
  if (changes.length) {
    postMessage({ sessionId, text: `Noted: ${changes.join(', ')}. Carry on with the card above.` })
    if (st.template) pushDraft(sessionId, st, store().sessions.get(sessionId)!.phase)
  } else {
    postMessage({ sessionId, text: 'Got it. Use the card above to continue.' })
  }
}

// ---------- engine events (from the game layer, no browser request necessarily open) ----------

function engineTurn(sessionId: string, e: EngineEvent) {
  const st = states().get(sessionId)
  if (!st || e.kind === 'build_progress') return // progress card is updated in place by jobs.ts
  if (e.jobId !== st.jobId) return // stale job (superseded)

  switch (e.kind) {
    case 'plan_issues': {
      applySuggestions(st, e.issues)
      st.stage = 'fix'
      postMessage({ sessionId, text: `The game engine flagged the plan: ${issueText(e.issues)}. I've filled in values that work; check and resubmit.` })
      pushDraft(sessionId, st, 'customise')
      showCard({ sessionId, card: requirementsCard(st, 'Fix the plan', 'Resubmitting reuses the same build.') })
      break
    }
    case 'game_ready': {
      const pkg = jobPackage(sessionId, st, e.jobId, e.packageId)
      st.pkg = pkg
      st.stage = 'publish'
      updateDraft({ sessionId, draft: { ...pkg, status: 'draft' }, phase: 'preview' })
      setPreview({ sessionId, gamePackage: pkg })
      postMessage({ sessionId, text: 'Built and tested. Try it, then publish when you are happy:' })
      showCard({ sessionId, card: publishCard(st) })
      break
    }
    case 'generation_failed': {
      st.stage = 'requirements'
      st.jobId = undefined
      postMessage({ sessionId, text: `The build failed: ${e.reason}. Adjust the settings and I'll try again.` })
      pushDraft(sessionId, st, 'customise')
      showCard({ sessionId, card: requirementsCard(st) })
      break
    }
  }
  // Seller-facing output: close any waiting stream. With no stream open, 'end' is dropped and the rest is backlogged.
  endTurn({ sessionId })
}
