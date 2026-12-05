// In-process bridge to Raqmi's seller harness (HTTP, see seller-harness/API_CONTRACT.md). Handles seller actions for
// sessions whose engine is 'harness': maps each action to /api/seller/{suggest,refine,generate,publish} and renders the
// results through tools/chat.ts, with the same card flow as mock-chat.
import type { CardAnswer, ChatCard, CustomiseCard, DecisionCard, TemplatePickerCard } from '../../contracts/chat-cards'
import type {
  Difficulty, GamePackage, GameTemplate, GenerationResult, ProductItem, SellerDraft, StudioDuration, StudioSuggestion,
} from '../../contracts/harness-types'
import { isStudioDuration, templates as TEMPLATE_IDS } from '../../contracts/harness-types'
import type { QueuedSellerAction, SellerAction, StudioPhase } from '../../contracts/studio'
import { rewardRule, TEMPLATE_META, type RewardInput } from '../fixtures'
import { onAction } from '../bus'
import { newId, store } from '../store'
import { endTurn, postMessage, publishGame, setPreview, showCard, showProgress, updateDraft } from '../tools/chat'
import { harnessUrl } from './select'

type Stage = 'survey' | 'template' | 'customise' | 'generate' | 'publish' | 'done'

interface BridgeState {
  harnessId?: string          // harness sessionId
  goal: string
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

function product(sessionId: string): ProductItem {
  const s = store().sessions.get(sessionId)!
  const p = store().products.get(s.productId)
  if (!p) throw new Error(`Unknown product ${s.productId}`)
  return p
}

async function suggest(sessionId: string, st: BridgeState): Promise<StudioSuggestion> {
  const p = product(sessionId)
  const r = await call<StudioSuggestion>('/api/seller/suggest', { productId: p.productId, sellerGoal: st.goal.slice(0, 200) })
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
  if (r.gameTemplate && st.stage !== 'template' && st.stage !== 'survey') st.template = r.gameTemplate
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
  return { ...d, gameConfig, reward: rewardRule(st.reward, p.currency) }
}

function pushDraft(sessionId: string, st: BridgeState, phase: StudioPhase) {
  const draft = currentDraft(sessionId, st)
  if (draft) updateDraft({ sessionId, draft, phase })
}

const PHASE: Record<Stage, StudioPhase> = {
  survey: 'understand', template: 'choose_template', customise: 'customise', generate: 'confirm', publish: 'preview', done: 'published',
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
    case 'survey': return void showCard({ sessionId, card: surveyCard(sessionId, st) })
    case 'template': return void showCard({ sessionId, card: templateCard(st) })
    case 'customise': return void showCard({ sessionId, card: customiseCard(st) })
    case 'generate': return void showCard({ sessionId, card: decisionCard('generate', st) })
    case 'publish': return void showCard({ sessionId, card: decisionCard('publish', st) })
    case 'done': return
  }
}

function intro(r: StudioSuggestion) {
  return [r.assistantIntro, r.editablePrompt ? `"${r.editablePrompt}"` : ''].filter(Boolean).join(' ')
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
      durationSeconds: 20, difficulty: 'easy', reward: { type: 'none' },
    }
    states().set(sessionId, st)
    const r = await suggest(sessionId, st)
    absorb(st, r)
    syncSettingsFromDraft(st)
    st.reward = rewardFromRule(r.draft.reward)
    st.stage = r.clarifyingQuestion ? 'survey' : 'template'
    postMessage({ sessionId, text: intro(r) })
    if (r.clarifyingQuestion) postMessage({ sessionId, text: r.clarifyingQuestion })
    pushDraft(sessionId, st, PHASE[st.stage as Stage])
    reemit(sessionId, st)
    return void endTurn({ sessionId })
  }

  if (action.type === 'card') await cardTurn(sessionId, st, action.answer)
  else await textTurn(sessionId, st, action.text)
  endTurn({ sessionId })
}

async function cardTurn(sessionId: string, st: BridgeState, a: CardAnswer) {
  const p = product(sessionId)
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
      postMessage({ sessionId, text: `${title} it is. ${r.editablePrompt} Tap a chip or just tell me what to change.` })
      pushDraft(sessionId, st, PHASE.customise)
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
  st.pkg = r.gamePackage
  st.draft = { ...r.gamePackage, status: 'draft' }
  st.template = r.gamePackage.gameTemplate
  st.stage = 'publish'
  updateDraft({ sessionId, draft: { ...r.gamePackage, status: 'draft' }, phase: 'preview' })
  setPreview({ sessionId, gamePackage: r.gamePackage })
  const passed = r.generationSteps.filter((x) => x.status === 'passed').length
  postMessage({ sessionId, text: `Built and tested: ${passed}/${r.generationSteps.length} checks passed. Try it:` })
  reemit(sessionId, st)
}

async function publish(sessionId: string, st: BridgeState) {
  const pkg = st.pkg!
  const published = await withSession(sessionId, st, (id) => call<GamePackage>('/api/seller/publish', { sessionId: id, packageId: pkg.id }))
  const r = publishGame({ sessionId, gamePackage: published })
  st.stage = 'done'
  updateDraft({ sessionId, draft: published, phase: 'published' })
  postMessage({ sessionId, text: `${TEMPLATE_META[published.gameTemplate].title} is live at the top of the playable feed: ${r.feedUrl}` })
}

async function textTurn(sessionId: string, st: BridgeState, text: string) {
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
    text: changes.length ? `Done: ${changes.join(', ')}. ${r.editablePrompt}` : `${r.assistantIntro} "${r.editablePrompt}"`,
  })
  pushDraft(sessionId, st, PHASE[st.stage])
  reemit(sessionId, st)
}
