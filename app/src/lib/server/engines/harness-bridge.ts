// In-process bridge to Raqmi's seller harness (HTTP, see seller-harness/API_CONTRACT.md). Handles seller actions for
// sessions whose engine is 'harness': maps each action to /api/seller/{discover,suggest,refine,generate,publish} and
// renders the results through tools/chat.ts, with the same card flow as mock-chat.
// Flow: discover (greeting + one mcq card per question; skipped on harnesses without /discover) -> suggest (answers go
// in userPrompt) -> survey if the harness still needs clarification -> template -> customise -> generate -> publish.
// Product data sent to the harness is always the server-side record (store / seller-context), never client input.
// Vouchers stay app-authoritative: this bridge never calls the harness /api/feed/:id/complete.
import type { CardAnswer, ChatCard, CustomiseCard, DecisionCard, McqCard, TemplatePickerCard } from '../../contracts/chat-cards'
import type {
  DiscoveryPlan, DiscoveryQuestion, Difficulty, GamePackage, GameTemplate, GenerationResult, ProductItem, SellerDraft,
  StudioDuration, StudioSuggestion,
} from '../../contracts/harness-types'
import type { ProductContext, SellerProfile } from '../../contracts/seller-context'
import { isStudioDuration, templates as TEMPLATE_IDS } from '../../contracts/harness-types'
import type { QueuedSellerAction, SellerAction, StudioPhase } from '../../contracts/studio'
import { rewardRule, TEMPLATE_META, type RewardInput } from '../fixtures'
import { onAction } from '../bus'
import { newId, store } from '../store'
import { endTurn, postMessage, publishGame, setPreview, showCard, showProgress, updateDraft } from '../tools/chat'
import { DEFAULT_SHOP_ID, getProductContext, getSellerProfile } from '../seller-context'
import { harnessUrl } from './select'

type Stage = 'discover' | 'survey' | 'template' | 'customise' | 'generate' | 'publish' | 'done'

interface BridgeState {
  harnessId?: string          // harness sessionId
  goal: string
  userPrompt?: string         // discovery answers, sent as suggest.userPrompt
  discovery?: { questions: DiscoveryQuestion[]; answers: { question: string; answer: string }[]; cardId?: string; quickPrompts: string[] }
  quickReplyCards: string[]   // cardIds of non-blocking "Quick replies" mcq cards
  stage: Stage
  suggestion?: StudioSuggestion
  draft?: SellerDraft         // latest harness draft
  template: GameTemplate | null
  durationSeconds: StudioDuration
  difficulty: Difficulty
  reward: RewardInput
  pkg?: GamePackage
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
  // Serialise turns per session: the harness answers 409 to concurrent edits of one session.
  const prev = queues().get(q.sessionId) ?? Promise.resolve()
  const next: Promise<void> = prev.then(() => turn(q.sessionId, q.action)).catch((e: unknown) => {
    try {
      postMessage({ sessionId: q.sessionId, text: `Sorry, the harness had a problem: ${(e as Error).message}` })
      endTurn({ sessionId: q.sessionId })
    } catch { /* session gone */ }
  })
  queues().set(q.sessionId, next)
}

// ---------- HTTP ----------

class HarnessError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

async function call<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${harnessUrl()}${path}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store',
    signal: AbortSignal.timeout(45_000),
  })
  const data = (await res.json().catch(() => ({}))) as T & { error?: string }
  if (!res.ok) throw new HarnessError(res.status, data.error ?? `HTTP ${res.status}`)
  return data
}

/** The app's own product record (what packages/feed carry). */
function product(sessionId: string): ProductItem {
  const s = store().sessions.get(sessionId)!
  const p = store().products.get(s.productId)
  if (!p) throw new Error(`Unknown product ${s.productId}`)
  const { productId, productName, imageUrl, productFeatures, price, currency, storefrontUrl } = p
  return { productId, productName, imageUrl, productFeatures, price, currency, storefrontUrl }
}

// seller-context may not be implemented yet (stub throws): fall back to the store's ProductItem / no profile.
function productContext(productId: string): ProductContext | undefined {
  try { return getProductContext(productId) } catch { return undefined }
}
function sellerProfile(sessionId: string): SellerProfile | undefined {
  try { return getSellerProfile(store().sessions.get(sessionId)?.shopId ?? DEFAULT_SHOP_ID) } catch { return undefined }
}

const appBase = () => process.env.APP_PUBLIC_URL || `http://localhost:${process.env.PORT || 3000}`
const absUrl = (u: string | undefined, fallback: string) => {
  try { return new URL(u || fallback, appBase()).href } catch { return new URL(fallback, appBase()).href }
}

/**
 * Server-side product for the harness: ProductItem fields (the harness validates these and requires absolute http(s)
 * imageUrl/storefrontUrl, so app-relative/empty URLs are made absolute against APP_PUBLIC_URL) plus the richer
 * ProductContext fields, which the current harness strips but may use later.
 */
function harnessProduct(sessionId: string) {
  const item = product(sessionId)
  const ctx = productContext(item.productId)
  const storefrontUrl = absUrl(ctx?.storefrontUrl ?? item.storefrontUrl, `/buyer/product/${item.productId}`)
  const base: ProductItem = {
    productId: item.productId,
    productName: ctx?.title || item.productName,
    imageUrl: absUrl(ctx?.images?.[0] || item.imageUrl, storefrontUrl),
    productFeatures: ctx?.features?.length ? ctx.features : item.productFeatures,
    price: ctx?.price ?? item.price,
    currency: ctx?.currency || item.currency,
    storefrontUrl,
  }
  if (!ctx) return base
  const { originalPrice, category, images, specs, variants, stock, rating, ratingCount, sold } = ctx
  return { ...base, originalPrice, category, images, specs, variants, stock, rating, ratingCount, sold }
}

/** Overlay the app's product record on harness output (undo the absolutised URLs; the app's catalog is authoritative). */
function withAppProduct<T extends ProductItem>(sessionId: string, x: T): T {
  return { ...x, ...product(sessionId) }
}

async function discover(sessionId: string): Promise<DiscoveryPlan | null> {
  try {
    return await call<DiscoveryPlan>('/api/seller/discover', { product: harnessProduct(sessionId), sellerProfile: sellerProfile(sessionId) })
  } catch (e) {
    // 404: harness predates /discover (e.g. 5006c19), use the suggest-first flow. Other failures (e.g. 502 invalid
    // plan from the LLM) also degrade to suggest-first rather than failing the session.
    if (!(e instanceof HarnessError) || e.status !== 404) console.warn(`[harness-bridge] discover failed, using suggest-first: ${(e as Error).message}`)
    return null
  }
}

async function suggest(sessionId: string, st: BridgeState): Promise<StudioSuggestion> {
  const r = await call<StudioSuggestion>('/api/seller/suggest', {
    product: harnessProduct(sessionId), sellerProfile: sellerProfile(sessionId), sellerGoal: st.goal.slice(0, 200),
    ...(st.userPrompt?.trim() ? { userPrompt: st.userPrompt.trim() } : {}),
  })
  st.harnessId = r.sessionId
  return r
}

/** Runs fn with the harness session id. 409: retry once. 404: re-suggest from saved intent (and re-pick template), retry once. */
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

function absorb(st: BridgeState, r: StudioSuggestion) {
  st.suggestion = r
  st.draft = r.draft
  if (r.gameTemplate && st.stage !== 'template' && st.stage !== 'survey' && st.stage !== 'discover') st.template = r.gameTemplate
}

function syncSettingsFromDraft(st: BridgeState) {
  const c = st.draft?.gameConfig
  if (c) { st.durationSeconds = c.durationSeconds; st.difficulty = c.difficulty }
}

function rewardFromRule(r: SellerDraft['reward'] | undefined): RewardInput {
  return r && r.type === 'voucher' ? { type: 'voucher', value: r.value, quantity: r.quantity, minScoreToWin: r.minScoreToWin } : { type: 'none' }
}

/** Harness draft with the locally kept customise values applied. */
function currentDraft(sessionId: string, st: BridgeState): SellerDraft | null {
  const d = st.draft
  if (!d) return null
  const p = product(sessionId)
  const gameConfig = d.gameConfig
    ? { ...d.gameConfig, durationSeconds: st.durationSeconds, durationLabel: `${st.durationSeconds} seconds`, difficulty: st.difficulty }
    : null
  return { ...d, ...p, gameConfig, reward: rewardRule(st.reward, p.currency) }
}

function pushDraft(sessionId: string, st: BridgeState, phase: StudioPhase) {
  const draft = currentDraft(sessionId, st)
  if (draft) updateDraft({ sessionId, draft, phase })
}

const PHASE: Record<Stage, StudioPhase> = {
  discover: 'understand', survey: 'understand', template: 'choose_template', customise: 'customise', generate: 'confirm', publish: 'preview', done: 'published',
}

// ---------- cards ----------

function surveyCard(sessionId: string, st: BridgeState): ChatCard {
  const p = product(sessionId)
  return {
    cardId: newId('card'), kind: 'survey', title: st.suggestion?.clarifyingQuestion || 'What should shoppers notice?',
    body: 'Pick the one feature the game should show off.', required: true, field: 'productHighlight', mode: 'single', allowOther: true,
    options: p.productFeatures.map((f, i) => ({ value: f, label: f, recommended: i === 0 })),
  }
}

function discoveryCard(st: BridgeState): McqCard | null {
  const d = st.discovery
  const q = d?.questions[d.answers.length]
  if (!d || !q) return null
  const n = d.questions.length
  d.cardId = newId('card')
  return {
    cardId: d.cardId, kind: 'mcq', title: q.question, body: n > 1 ? `Question ${d.answers.length + 1} of ${n}` : undefined,
    required: true, mode: 'single', allowOther: true,
    options: q.options.map((o) => ({ value: o, label: o })),
  }
}

/** Non-blocking chips: the harness's suggestedReplies (or discovery quickPrompts). Tapping one = typing it. */
function quickRepliesCard(st: BridgeState, replies: string[] | undefined): McqCard | null {
  const opts = [...new Set((replies ?? []).map((r) => r.trim()).filter(Boolean))].slice(0, 4)
  if (!opts.length) return null
  const cardId = newId('card')
  st.quickReplyCards.push(cardId)
  return {
    cardId, kind: 'mcq', title: 'Quick replies', required: false, mode: 'single', allowOther: false,
    options: opts.map((o) => ({ value: o, label: o })),
  }
}

function templateCard(st: BridgeState): TemplatePickerCard {
  const sug = st.suggestion
  const manual = Boolean(sug?.requiresManualTemplatePick)
  const rec: GameTemplate = sug?.recommendedTemplate?.id ?? sug?.gameTemplate ?? 'perfect-fill'
  return {
    cardId: newId('card'), kind: 'template_picker', title: 'Pick a game',
    body: manual ? 'Choose one of the supported games.' : 'These fit your product. I recommend the first one.', required: true,
    options: [rec, ...TEMPLATE_IDS.filter((t) => t !== rec)].map((t) => {
      const isRec = t === rec && !manual
      const recInfo = t === rec ? sug?.recommendedTemplate : null
      return {
        value: t, label: TEMPLATE_META[t].title, hint: recInfo?.description ?? TEMPLATE_META[t].blurb, recommended: isRec,
        previewBadge: recInfo?.previewBadge ?? TEMPLATE_META[t].bestFor, mechanic: TEMPLATE_META[t].mechanic,
      }
    }),
  }
}

function customiseCard(st: BridgeState): CustomiseCard {
  return {
    cardId: newId('card'), kind: 'customise', title: 'My plan', body: 'Tap a chip or just tell me what to change.',
    required: true, template: st.template ?? 'perfect-fill',
    fields: [
      { key: 'durationSeconds', label: 'Duration', type: 'segmented', options: [15, 20, 30], value: st.durationSeconds },
      { key: 'difficulty', label: 'Difficulty', type: 'segmented', options: ['easy', 'medium', 'hard'], value: st.difficulty },
      { key: 'reward', label: 'Reward', type: 'reward', currency: 'MYR', value: st.reward },
    ],
  }
}

function decisionCard(action: 'generate' | 'publish', st: BridgeState): DecisionCard {
  const reward = st.reward.type === 'voucher' ? `RM${st.reward.value} voucher x${st.reward.quantity}` : 'no reward'
  const summary = `${TEMPLATE_META[st.template ?? 'perfect-fill'].title} · ${st.durationSeconds}s · ${st.difficulty} · ${reward}`
  return action === 'generate'
    ? {
        cardId: newId('card'), kind: 'decision', action, title: 'Ready to build?', body: summary, required: true,
        options: [{ value: 'confirm', label: 'Build it', style: 'primary' }, { value: 'edit', label: 'Change something', style: 'secondary' }],
      }
    : {
        cardId: newId('card'), kind: 'decision', action, title: 'Publish to the feed?', body: summary, required: true,
        options: [{ value: 'confirm', label: 'Publish', style: 'primary' }, { value: 'edit', label: 'Tweak it', style: 'secondary' }],
      }
}

function reemit(sessionId: string, st: BridgeState) {
  switch (st.stage) {
    case 'discover': { const c = discoveryCard(st); return void (c && showCard({ sessionId, card: c })) }
    case 'survey': return void showCard({ sessionId, card: surveyCard(sessionId, st) })
    case 'template': return void showCard({ sessionId, card: templateCard(st) })
    case 'customise': return void showCard({ sessionId, card: customiseCard(st) })
    case 'generate': return void showCard({ sessionId, card: decisionCard('generate', st) })
    case 'publish': return void showCard({ sessionId, card: decisionCard('publish', st) })
    case 'done': return
  }
}

/** Harness-written reply when present (newer harness), else the scripted intro + prompt (older harness). */
function intro(r: StudioSuggestion) {
  return r.assistantReply?.trim() || [r.assistantIntro, r.editablePrompt ? `"${r.editablePrompt}"` : ''].filter(Boolean).join(' ')
}

/** Shows Quick replies for a fresh suggestion, unless the turn is about to block on a non-chat card. */
function emitQuickReplies(sessionId: string, st: BridgeState, r: StudioSuggestion) {
  if (st.stage === 'done' || st.stage === 'publish' || st.stage === 'discover') return
  const c = quickRepliesCard(st, r.suggestedReplies?.length ? r.suggestedReplies : st.discovery?.quickPrompts)
  if (c) showCard({ sessionId, card: c })
}

// ---------- turns ----------

async function turn(sessionId: string, action: SellerAction) {
  if (action.type === 'engine') return // game-layer events: not handled by this engine yet
  const s = store().sessions.get(sessionId)
  if (!s) return
  let st = states().get(sessionId)

  if (action.type === 'start' || !st) {
    st = {
      goal: action.type === 'start' ? action.sellerGoal : s.sellerGoal, stage: 'template', template: null,
      durationSeconds: 20, difficulty: 'easy', reward: { type: 'none' }, quickReplyCards: [],
    }
    states().set(sessionId, st)
    const plan = await discover(sessionId)
    if (plan?.questions?.length) {
      st.discovery = { questions: plan.questions, answers: [], quickPrompts: plan.quickPrompts ?? [] }
      st.stage = 'discover'
      if (plan.greeting?.trim()) postMessage({ sessionId, text: plan.greeting.trim() })
      reemit(sessionId, st)
      return void endTurn({ sessionId })
    }
    if (plan) st.discovery = { questions: [], answers: [], quickPrompts: plan.quickPrompts ?? [] }
    await startSuggestion(sessionId, st, plan?.greeting?.trim())
    return void endTurn({ sessionId })
  }

  if (action.type === 'card') await cardTurn(sessionId, st, action.answer)
  else await textTurn(sessionId, st, action.text)
  endTurn({ sessionId })
}

/** First suggest of the session (after discovery, or straight away on harnesses without /discover). */
async function startSuggestion(sessionId: string, st: BridgeState, lead?: string) {
  const r = await suggest(sessionId, st)
  absorb(st, r)
  syncSettingsFromDraft(st)
  st.reward = rewardFromRule(r.draft.reward)
  st.stage = r.clarifyingQuestion ? 'survey' : 'template'
  const said = intro(r)
  postMessage({ sessionId, text: [lead, said].filter(Boolean).join(' ') })
  // Newer harness: clarifyingQuestion may be the same text as assistantReply; don't say it twice.
  if (r.clarifyingQuestion && r.clarifyingQuestion.trim() !== said) postMessage({ sessionId, text: r.clarifyingQuestion })
  pushDraft(sessionId, st, PHASE[st.stage])
  emitQuickReplies(sessionId, st, r)
  reemit(sessionId, st)
}

/** Records one discovery answer; shows the next question or, after the last one, runs the first suggest. */
async function answerDiscovery(sessionId: string, st: BridgeState, answer: string) {
  const d = st.discovery!
  const q = d.questions[d.answers.length]
  const value = answer.trim()
  if (!q || !value) return reemit(sessionId, st)
  d.answers.push({ question: q.question, answer: value })
  if (d.answers.length < d.questions.length) return reemit(sessionId, st)
  st.userPrompt = d.answers.map((x) => `${x.question} ${x.answer}.`).join(' ')
  await startSuggestion(sessionId, st)
}

async function cardTurn(sessionId: string, st: BridgeState, a: CardAnswer) {
  const p = product(sessionId)
  if (a.kind === 'mcq') {
    const value = a.other?.trim() || a.values[0] || ''
    if (st.quickReplyCards.includes(a.cardId)) return value ? textTurn(sessionId, st, value) : reemit(sessionId, st)
    if (st.stage === 'discover') return answerDiscovery(sessionId, st, value)
    postMessage({ sessionId, text: 'That question has expired.' })
    pushDraft(sessionId, st, PHASE[st.stage])
    return reemit(sessionId, st)
  }
  switch (a.kind) {
    case 'survey': {
      // Harness gap: sellerGoal is frozen after suggest, so the answer goes in as a refine message.
      const highlight = a.other?.trim() || a.values[0] || p.productFeatures[0]
      const r = await refine(sessionId, st, { message: `Show off ${highlight}.` })
      absorb(st, r)
      syncSettingsFromDraft(st)
      st.stage = 'template'
      postMessage({ sessionId, text: `Great, let's make shoppers notice ${highlight}. ${intro(r)}` })
      pushDraft(sessionId, st, PHASE.template)
      emitQuickReplies(sessionId, st, r)
      return reemit(sessionId, st)
    }
    case 'template_picker': {
      const title = TEMPLATE_META[a.value].title
      // Harness gap: an overrides-only refine is a 400, so always send a message with it.
      const r = await refine(sessionId, st, { message: `Use ${title}.`, overrides: { gameTemplate: a.value } })
      st.template = a.value
      absorb(st, r)
      syncSettingsFromDraft(st)
      st.reward = rewardFromRule(r.draft.reward)
      st.stage = 'customise'
      postMessage({ sessionId, text: `${title} it is. ${r.assistantReply?.trim() || r.editablePrompt} Tap a chip or just tell me what to change.` })
      pushDraft(sessionId, st, PHASE.customise)
      emitQuickReplies(sessionId, st, r)
      return reemit(sessionId, st)
    }
    case 'customise': {
      applyCustomise(st, a.values)
      st.stage = 'generate'
      postMessage({ sessionId, text: 'Looks good. Shall I build it?' })
      pushDraft(sessionId, st, PHASE.generate)
      return reemit(sessionId, st)
    }
    case 'decision': {
      if (a.value !== 'confirm') {
        st.stage = 'customise'
        postMessage({ sessionId, text: 'Sure, what would you like to change?' })
        pushDraft(sessionId, st, PHASE.customise)
        return reemit(sessionId, st)
      }
      if (st.stage === 'generate') return generate(sessionId, st)
      if (st.stage === 'publish' && st.pkg) return publish(sessionId, st)
      postMessage({ sessionId, text: 'Nothing to confirm right now.' })
      pushDraft(sessionId, st, PHASE[st.stage])
      return reemit(sessionId, st)
    }
  }
}

function applyCustomise(st: BridgeState, values: Partial<Record<'durationSeconds' | 'difficulty' | 'reward', unknown>>) {
  const d = Number(values.durationSeconds)
  if (isStudioDuration(d)) st.durationSeconds = d
  if (values.difficulty === 'easy' || values.difficulty === 'medium' || values.difficulty === 'hard') st.difficulty = values.difficulty
  const r = values.reward as Partial<{ type: string; value: number; quantity: number; minScoreToWin: number }> | undefined
  if (r?.type === 'none') st.reward = { type: 'none' }
  else if (r && (r.type === 'voucher' || r.value !== undefined)) {
    const prev = st.reward.type === 'voucher' ? st.reward : { value: 5, quantity: 100, minScoreToWin: 70 }
    st.reward = {
      type: 'voucher',
      value: Number(r.value ?? prev.value) || prev.value,
      quantity: Number(r.quantity ?? prev.quantity) || prev.quantity,
      minScoreToWin: Math.max(0, Math.min(100, Number(r.minScoreToWin ?? prev.minScoreToWin))),
    }
  }
}

async function generate(sessionId: string, st: BridgeState) {
  pushDraft(sessionId, st, 'generating')
  postMessage({ sessionId, text: 'Building your game now.' })
  const r = await withSession(sessionId, st, (id) => call<GenerationResult>('/api/seller/generate', {
    sessionId: id, durationSeconds: st.durationSeconds, difficulty: st.difficulty, reward: st.reward,
  }))
  if (r.generationSteps?.length) showProgress({ sessionId, steps: r.generationSteps })
  if (!r.valid || !r.gamePackage) {
    st.stage = 'customise'
    postMessage({ sessionId, text: `I could not validate that setup: ${r.errors.join('; ') || 'unknown error'}. Let's adjust it.` })
    pushDraft(sessionId, st, PHASE.customise)
    return reemit(sessionId, st)
  }
  const pkg = withAppProduct(sessionId, r.gamePackage)
  st.pkg = pkg
  st.draft = { ...pkg, status: 'draft' }
  st.template = pkg.gameTemplate
  st.stage = 'publish'
  updateDraft({ sessionId, draft: { ...pkg, status: 'draft' }, phase: 'preview' })
  setPreview({ sessionId, gamePackage: pkg })
  const passed = r.generationSteps.filter((x) => x.status === 'passed').length
  postMessage({ sessionId, text: `Built and tested: ${passed}/${r.generationSteps.length} checks passed. Try it:` })
  reemit(sessionId, st)
}

async function publish(sessionId: string, st: BridgeState) {
  const pkg = st.pkg!
  const published = withAppProduct(sessionId,
    await withSession(sessionId, st, (id) => call<GamePackage>('/api/seller/publish', { sessionId: id, packageId: pkg.id })))
  const r = publishGame({ sessionId, gamePackage: published })
  st.stage = 'done'
  updateDraft({ sessionId, draft: published, phase: 'published' })
  postMessage({ sessionId, text: `${TEMPLATE_META[published.gameTemplate].title} is live at the top of the playable feed: ${r.feedUrl}` })
}

async function textTurn(sessionId: string, st: BridgeState, text: string) {
  if (st.stage === 'discover') return answerDiscovery(sessionId, st, text) // typed answer = "Other"
  if (st.stage === 'done') {
    postMessage({ sessionId, text: 'Your game is live. Start a new session to make another one.' })
    return pushDraft(sessionId, st, PHASE.done)
  }
  const before = st.draft?.gameConfig
  const beforeTemplate = st.template
  const r = await refine(sessionId, st, { message: text })
  absorb(st, r)
  syncSettingsFromDraft(st)
  const after = r.draft.gameConfig
  const changes: string[] = []
  if (r.gameTemplate && st.template && beforeTemplate && r.gameTemplate !== beforeTemplate) changes.push(TEMPLATE_META[r.gameTemplate].title)
  if (after && after.difficulty !== before?.difficulty) changes.push(`difficulty ${after.difficulty}`)
  if (after && after.durationSeconds !== before?.durationSeconds) changes.push(`${after.durationSeconds}s`)
  if (after && after.templateParams.targetLabel !== before?.templateParams.targetLabel) changes.push(`target ${after.templateParams.targetLabel}`)
  if (st.stage === 'survey') st.stage = 'template'
  // A refine invalidates the generated package: the harness needs a fresh generate before publish.
  if (st.stage === 'publish') { st.stage = 'generate'; st.pkg = undefined }
  postMessage({
    sessionId,
    text: changes.length ? `Done: ${changes.join(', ')}. ${r.assistantReply?.trim() || r.editablePrompt}` : intro(r),
  })
  pushDraft(sessionId, st, PHASE[st.stage])
  emitQuickReplies(sessionId, st, r)
  reemit(sessionId, st)
}
