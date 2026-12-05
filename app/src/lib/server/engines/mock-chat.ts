// Built-in scripted chat engine. Handles seller actions for sessions whose engine is 'mock'
// and drives the UI only through tools/chat.ts, exactly like an external MCP engine would.
import type { CardAnswer, ChatCard, CustomiseCard, DecisionCard, TemplatePickerCard } from '../../contracts/chat-cards'
import type { Difficulty, GamePackage, GameTemplate, ProductItem, StudioDuration } from '../../contracts/harness-types'
import { isStudioDuration, templates as TEMPLATE_IDS } from '../../contracts/harness-types'
import type { QueuedSellerAction, SellerAction, StudioPhase } from '../../contracts/studio'
import { buildDraft, buildGamePackage, defaultTarget, generationSteps, TEMPLATE_META, type RewardInput } from '../fixtures'
import { onAction } from '../bus'
import { newId, store } from '../store'
import { endTurn, postMessage, publishGame, setPreview, showCard, updateDraft } from '../tools/chat'
import { validatePackage } from '../tools/game'

type Stage = 'survey' | 'template' | 'customise' | 'generate' | 'publish' | 'done'

interface MockState {
  goal: string
  highlight?: string
  template: GameTemplate | null
  targetLabel?: string
  durationSeconds: StudioDuration
  difficulty: Difficulty
  reward: RewardInput
  stage: Stage
  pkgId: string
  pkg?: GamePackage
}

const g = globalThis as unknown as {
  __pcMockChat?: { bus: unknown; unsubscribe: () => void }
  __pcMockState?: Map<string, MockState>
  __pcMockQueue?: Map<string, Promise<void>>
  __pcBus?: unknown
}
const states = () => (g.__pcMockState ??= new Map())
const queues = () => (g.__pcMockQueue ??= new Map())
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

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
  // Serialise turns per session so timed progress never interleaves with the next action.
  const prev = queues().get(q.sessionId) ?? Promise.resolve()
  const next: Promise<void> = prev.then(() => turn(q.sessionId, q.action)).catch((e: unknown) => {
    try {
      postMessage({ sessionId: q.sessionId, text: `Sorry, something went wrong: ${(e as Error).message}` })
      endTurn({ sessionId: q.sessionId })
    } catch { /* session gone */ }
  })
  queues().set(q.sessionId, next)
}

// ---------- helpers ----------

function product(sessionId: string): ProductItem {
  const s = store().sessions.get(sessionId)!
  const p = store().products.get(s.productId)
  if (!p) throw new Error(`Unknown product ${s.productId}`)
  return p
}

function isVague(goal: string) {
  const t = goal.trim().toLowerCase()
  return t.length < 12 || /^(sell more|more sales|sales|increase sales)\b/.test(t)
}

function recommend(p: ProductItem, goal: string): GameTemplate {
  const text = [p.productName, goal, ...p.productFeatures].join(' ').toLowerCase()
  if (/\d+\s?ml|capacity|volume|bottle|fill/.test(text)) return 'perfect-fill'
  if (/colou?r|style|variant|cap|hat/.test(text)) return 'cap-toss'
  if (/case|drop|fit|protect|compatib/.test(text)) return 'case-match'
  return 'perfect-fill'
}

function draftOf(sessionId: string, st: MockState) {
  return buildDraft({
    id: st.pkgId, product: product(sessionId), template: st.template, sellerGoal: st.goal,
    durationSeconds: st.durationSeconds, difficulty: st.difficulty, reward: st.reward,
    highlight: st.highlight, targetLabel: st.targetLabel,
  })
}

function pushDraft(sessionId: string, st: MockState, phase: StudioPhase) {
  updateDraft({ sessionId, draft: draftOf(sessionId, st), phase })
}

function buildPkg(sessionId: string, st: MockState): GamePackage {
  return buildGamePackage({
    id: st.pkgId, product: product(sessionId), template: st.template ?? 'perfect-fill', sellerGoal: st.goal,
    durationSeconds: st.durationSeconds, difficulty: st.difficulty, reward: st.reward,
    highlight: st.highlight, targetLabel: st.targetLabel, status: 'validated',
  })
}

// ---------- cards ----------

function surveyCard(p: ProductItem): ChatCard {
  return {
    cardId: newId('card'), kind: 'survey', title: 'What should shoppers notice?', body: 'Pick the one feature the game should show off.',
    required: true, field: 'productHighlight', mode: 'single', allowOther: true,
    options: p.productFeatures.map((f, i) => ({ value: f, label: f, recommended: i === 0 })),
  }
}

function templateCard(p: ProductItem, goal: string): TemplatePickerCard {
  const rec = recommend(p, goal)
  return {
    cardId: newId('card'), kind: 'template_picker', title: 'Pick a game', body: 'These fit your product. I recommend the first one.',
    required: true,
    options: [rec, ...TEMPLATE_IDS.filter((t) => t !== rec)].map((t) => ({
      value: t, label: TEMPLATE_META[t].title, hint: TEMPLATE_META[t].blurb, recommended: t === rec,
      previewBadge: t === rec ? 'Best fit' : TEMPLATE_META[t].bestFor, mechanic: TEMPLATE_META[t].mechanic,
    })),
  }
}

function customiseCard(st: MockState): CustomiseCard {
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

function decisionCard(action: 'generate' | 'publish', st: MockState): DecisionCard {
  const reward = st.reward.type === 'voucher' ? `RM${st.reward.value} voucher x${st.reward.quantity}` : 'no reward'
  const summary = `${TEMPLATE_META[st.template ?? 'perfect-fill'].title} · ${st.durationSeconds}s · ${st.difficulty} · ${reward}`
  return action === 'generate'
    ? {
        cardId: newId('card'), kind: 'decision', action, title: 'Ready to build?', body: summary, required: true,
        options: [
          { value: 'confirm', label: 'Build it', style: 'primary' },
          { value: 'edit', label: 'Change something', style: 'secondary' },
        ],
      }
    : {
        cardId: newId('card'), kind: 'decision', action, title: 'Publish to the feed?', body: summary, required: true,
        options: [
          { value: 'confirm', label: 'Publish', style: 'primary' },
          { value: 'edit', label: 'Tweak it', style: 'secondary' },
        ],
      }
}

// ---------- script ----------

async function turn(sessionId: string, action: SellerAction) {
  if (action.type === 'engine') return // game-layer events: not handled by this engine yet
  const s = store().sessions.get(sessionId)
  if (!s) return
  let st = states().get(sessionId)

  if (action.type === 'start' || !st) {
    const goal = action.type === 'start' ? action.sellerGoal : s.sellerGoal
    st = {
      goal, template: null, durationSeconds: 20, difficulty: 'easy',
      reward: { type: 'voucher', value: 5, quantity: 100, minScoreToWin: 70 }, stage: 'template', pkgId: newId('pkg'),
    }
    states().set(sessionId, st)
    const p = product(sessionId)
    if (isVague(goal)) {
      st.stage = 'survey'
      postMessage({ sessionId, text: `Hi! Let's turn your ${p.productName} into a playable game. One quick question first.` })
      pushDraft(sessionId, st, 'understand')
      showCard({ sessionId, card: surveyCard(p) })
    } else {
      st.highlight = p.productFeatures[0]
      postMessage({ sessionId, text: `Hi! Let's turn your ${p.productName} into a playable game. Your listing says ${p.productFeatures.join(', ')}, so here are games that fit:` })
      pushDraft(sessionId, st, 'choose_template')
      showCard({ sessionId, card: templateCard(p, goal) })
    }
    return void endTurn({ sessionId })
  }

  if (action.type === 'card') return cardTurn(sessionId, st, action.answer)
  return textTurn(sessionId, st, action.text)
}

async function cardTurn(sessionId: string, st: MockState, a: CardAnswer) {
  const p = product(sessionId)
  switch (a.kind) {
    case 'survey': {
      st.highlight = (a.other?.trim() || a.values[0] || p.productFeatures[0])
      st.goal = `${st.goal.trim()}: show off ${st.highlight}`
      const s = store().sessions.get(sessionId)!
      s.sellerGoal = st.goal
      st.stage = 'template'
      postMessage({ sessionId, text: `Great, let's make shoppers notice ${st.highlight}. Here are games from your library that fit:` })
      pushDraft(sessionId, st, 'choose_template')
      showCard({ sessionId, card: templateCard(p, st.goal + ' ' + st.highlight) })
      break
    }
    case 'template_picker': {
      st.template = a.value
      st.targetLabel = defaultTarget(a.value, p)
      st.stage = 'customise'
      postMessage({ sessionId, text: `${TEMPLATE_META[a.value].title} it is. Here's my plan. Tap a chip or just tell me what to change.` })
      pushDraft(sessionId, st, 'customise')
      showCard({ sessionId, card: customiseCard(st) })
      break
    }
    case 'customise': {
      applyCustomise(st, a.values)
      st.stage = 'generate'
      postMessage({ sessionId, text: 'Looks good. Shall I build it?' })
      pushDraft(sessionId, st, 'confirm')
      showCard({ sessionId, card: decisionCard('generate', st) })
      break
    }
    case 'decision': {
      if (a.value !== 'confirm') {
        st.stage = 'customise'
        postMessage({ sessionId, text: 'Sure, what would you like to change?' })
        pushDraft(sessionId, st, 'customise')
        showCard({ sessionId, card: customiseCard(st) })
        break
      }
      if (st.stage === 'generate') await generate(sessionId, st)
      else if (st.stage === 'publish' && st.pkg) {
        const r = publishGame({ sessionId, gamePackage: st.pkg })
        st.stage = 'done'
        postMessage({ sessionId, text: `${TEMPLATE_META[st.pkg.gameTemplate].title} is live at the top of the playable feed: ${r.feedUrl}` })
      } else {
        postMessage({ sessionId, text: 'Nothing to confirm right now.' })
        reemit(sessionId, st)
      }
      break
    }
  }
  endTurn({ sessionId })
}

function applyCustomise(st: MockState, values: Partial<Record<'durationSeconds' | 'difficulty' | 'reward', unknown>>) {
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

async function generate(sessionId: string, st: MockState) {
  pushDraft(sessionId, st, 'generating')
  postMessage({ sessionId, text: 'Building your game now.' })
  const template = st.template ?? 'perfect-fill'
  const cardId = newId('progress')
  for (let i = 1; i <= 3; i++) {
    await sleep(650)
    showCard({ sessionId, card: { cardId, kind: 'progress', title: 'Building your game', required: false, steps: generationSteps(template, i) } })
  }
  const pkg = buildPkg(sessionId, st)
  const v = validatePackage({ gamePackage: pkg })
  if (!v.ok) {
    st.stage = 'customise'
    postMessage({ sessionId, text: `I could not validate that setup: ${v.errors.join('; ')}. Let's adjust it.` })
    pushDraft(sessionId, st, 'customise')
    showCard({ sessionId, card: customiseCard(st) })
    return
  }
  st.pkg = pkg
  st.stage = 'publish'
  updateDraft({ sessionId, draft: { ...pkg, status: 'draft' }, phase: 'preview' })
  setPreview({ sessionId, gamePackage: pkg })
  postMessage({ sessionId, text: 'Built and tested: 12/12 checks passed. Try it:' })
  showCard({ sessionId, card: decisionCard('publish', st) })
}

function reemit(sessionId: string, st: MockState) {
  const p = product(sessionId)
  switch (st.stage) {
    case 'survey': return void showCard({ sessionId, card: surveyCard(p) })
    case 'template': return void showCard({ sessionId, card: templateCard(p, st.goal) })
    case 'customise': return void showCard({ sessionId, card: customiseCard(st) })
    case 'generate': return void showCard({ sessionId, card: decisionCard('generate', st) })
    case 'publish': return void showCard({ sessionId, card: decisionCard('publish', st) })
    case 'done': return
  }
}

async function textTurn(sessionId: string, st: MockState, text: string) {
  const t = text.toLowerCase()
  const changes: string[] = []
  if (/harder|\bhard\b|difficult|challeng/.test(t)) { st.difficulty = 'hard'; changes.push('difficulty hard') }
  else if (/easier|\beasy\b|simple/.test(t)) { st.difficulty = 'easy'; changes.push('difficulty easy') }
  else if (/medium|normal/.test(t)) { st.difficulty = 'medium'; changes.push('difficulty medium') }
  const dur = t.match(/\b(15|20|30)\s?(s|sec|secs|seconds)\b/)
  if (dur) { st.durationSeconds = Number(dur[1]) as StudioDuration; changes.push(`${dur[1]}s`) }
  const rm = t.match(/rm\s?(\d+)/)
  if (rm && st.reward.type === 'voucher') { st.reward = { ...st.reward, value: Number(rm[1]) }; changes.push(`RM${rm[1]} voucher`) }
  if (/no (reward|voucher)/.test(t)) { st.reward = { type: 'none' }; changes.push('no reward') }
  const ml = t.match(/(\d+)\s?ml/)
  if (ml && st.template === 'perfect-fill') { st.targetLabel = `${ml[1]}ml`; changes.push(`target ${ml[1]}ml`) }

  if (!changes.length) {
    postMessage({ sessionId, text: st.stage === 'done' ? 'Your game is live. Start a new session to make another one.' : 'Got it. Use the card below, or tell me what to change (for example "make it harder" or "30 seconds").' })
  } else {
    postMessage({ sessionId, text: `Done: ${changes.join(', ')}.` })
    if (st.stage === 'publish' || st.stage === 'done') {
      if (st.stage === 'done') st.pkgId = newId('pkg')
      st.pkg = buildPkg(sessionId, st)
      st.stage = 'publish'
      updateDraft({ sessionId, draft: { ...st.pkg, status: 'draft' }, phase: 'preview' })
      setPreview({ sessionId, gamePackage: st.pkg })
    } else if (st.template) {
      pushDraft(sessionId, st, store().sessions.get(sessionId)!.phase)
    }
  }
  reemit(sessionId, st)
  endTurn({ sessionId })
}
