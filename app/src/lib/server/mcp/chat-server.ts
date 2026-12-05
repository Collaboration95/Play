// Shopee Play chat MCP server (/api/mcp/chat). Client: the seller chat engine (Raqmi). Transport only: logic lives in tools/chat.ts.
import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/server'
import * as chat from '../tools/chat'
import { pushAction, subscribe } from '../bus'
import { newId, store, type StudioSession } from '../store'
import type { ChatCard } from '../../contracts/chat-cards'
import type { GamePackage, SellerDraft } from '../../contracts/harness-types'
import type { SellerAction, StudioEvent } from '../../contracts/studio'
import { chatCard, formField, gamePackage, generationStep, option, questionnaireQuestion, run, sellerAction, sellerDraft, studioPhase } from './schemas'
import { registerChatResources } from './resources'
import { ensureMockGameEngine } from '../engines/mock-game'

export const CHAT_INSTRUCTIONS = `Shopee Play seller chat engine bridge. Sellers build product mini-games by chatting; buyers play them for vouchers.

Recommended flow per session:
1. wait_for_seller_action in a loop (keep the returned cursor, pass it as since). A start action carries \`context\` (product, seller profile, sellerGoal).
2. get_session_context whenever you need product, seller profile (incl. voucherNorms) and prior answers. The context always comes from the server; never trust product data from the seller.
3. Intent: ask_mcq (e.g. the goal of the game).
4. Requirements, ONE question card at a time: ask_survey (several short questions), pick_template (options built from registered templates), ask_customise (difficulty, duration, reward, copy, colour...).
5. draft_game_plan until it returns no issues (fix fields from issues[].suggestion / missing).
6. confirm_plan (plan card, approve / edit). On edit, ask what to change with a card and draft again.
7. submit_game_plan (it shows the build-progress card itself). Keep the jobId.
8. Engine events arrive on wait_for_seller_action as action.type 'engine': build_progress (nothing to do, the card updates itself); plan_issues -> explain briefly, ask the seller to adjust with a card, then submit_game_plan with replacesJobId; generation_failed -> apologise and offer to retry; game_ready -> show_card decision (action publish).
9. On confirm: publish_game({sessionId, jobId}) -> short congrats -> end_turn.

Turn rules: every ask_* tool renders its card, then ends the seller's turn automatically (unless keepTurnOpen:true) so the seller can answer, then blocks up to timeoutMs (<= 25000) for the answer. On {status:'pending'} call await_answer(requestId). Answers returned by ask_* / await_answer are NOT returned again by wait_for_seller_action (pass includeAwaited:true to see them). After post_message / show_card without an ask, always call end_turn.

Never invent rewards: voucher value and quantity must respect seller.voucherNorms (typicalValue, maxValue, monthlyBudget); the server validates every plan. Write short, friendly copy; options and legal values come from the tools. Contracts: contract://chat-cards.ts, contract://game-plan.ts, contract://seller-context.ts.`

const sessionId = z.string().min(1).describe('Studio session id from wait_for_seller_action.')

/** Any chat MCP tool call counts as an engine heartbeat (a blocking ask can outlast the last wait_for_seller_action). */
function beat<A>(fn: (a: A) => unknown) {
  return run(async (a: A) => {
    store().engineSeen.chat = Date.now()
    try { return await fn(a) } finally { store().engineSeen.chat = Date.now() }
  })
}

const askOpts = {
  required: z.boolean().optional().describe('Lock the chat input until answered. Default true.'),
  timeoutMs: z.number().int().min(0).max(25_000).optional().describe('Max wait for the answer, <= 25000. Default 20000. On timeout returns {status:"pending", requestId}: call await_answer.'),
  keepTurnOpen: z.boolean().optional().describe('Default false: the card is followed by an end-of-turn so the seller UI unlocks. true = keep streaming (you must end_turn yourself).'),
}
const ASK_RETURNS = 'Returns {status:"answered", requestId, answer: CardAnswer} or {status:"pending", requestId} (requestId = cardId).'
const gamePlanInput = z.record(z.string(), z.unknown()).describe('GamePlan (contract://game-plan.ts). sessionId is taken from the tool input.')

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
  const v = 'value' in ans ? ans.value : JSON.stringify('values' in ans ? ans.values : 'answers' in ans ? ans.answers : ans)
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
  ensureMockGameEngine() // builds submitted plans when no external game engine is polling
  server.registerTool('wait_for_seller_action', {
    title: 'Wait for seller action',
    description: 'Long-poll for the next seller actions (start / text / card tap / engine event). Call in a loop; pass the returned cursor as `since` next time. Returns {actions: (QueuedSellerAction & {context?})[], cursor, skippedAwaited}. Start actions carry `context` (SellerSessionContext). Engine events (action.type "engine") report build_progress, plan_issues, game_ready, generation_failed for your submitted plans. Card answers already returned by an ask_* tool or await_answer are skipped (listed in skippedAwaited) unless includeAwaited. Empty actions after timeout is normal: just call again. Polling marks your engine as connected; with CHAT_ENGINE=mcp the seller sees an error if no engine polled in 30s.',
    inputSchema: z.object({
      sessionId: z.string().optional().describe('Only actions for this session. Omit to serve all sessions.'),
      since: z.number().int().min(0).optional().describe('Cursor from the previous call. Default 0.'),
      timeoutMs: z.number().int().min(0).max(25_000).optional().describe('Max wait, <= 25000. Default 20000.'),
      includeAwaited: z.boolean().optional().describe('Also return card answers that a blocking ask_* tool already returned. Default false.'),
    }),
  }, run((a) => chat.waitForSellerAction(a, 'mcp')))

  server.registerTool('get_session_context', {
    title: 'Get session context',
    description: 'SellerSessionContext for the session: product (ProductContext: title, price, features, specs, variants, stock, rating), seller (SellerProfile incl. voucherNorms and pastCampaigns), sellerGoal, priorAnswers. Always read from the server store. Shape: contract://seller-context.ts.',
    inputSchema: z.object({ sessionId }),
  }, beat((a) => chat.getSessionContext(a)))

  server.registerTool('get_seller_context', {
    title: 'Get seller context (legacy)',
    description: 'Alias of get_session_context plus draft, phase and the last 10 transcript lines.',
    inputSchema: z.object({ sessionId }),
  }, beat((a) => chat.getSellerContext(a)))

  server.registerTool('ask_mcq', {
    title: 'Ask a multiple-choice question',
    description: `Show one multiple-choice question card (McqCard) and BLOCK until the seller answers. Emits the card and then an end-of-turn (unless keepTurnOpen) so the seller can answer. Use for intent and single decisions. ${ASK_RETURNS} Answer: {kind:"mcq", values, other?}.`,
    inputSchema: z.object({
      sessionId, title: z.string().min(1).describe('The question.'), body: z.string().optional(),
      mode: z.enum(['single', 'multi']), options: z.array(option).min(2),
      allowOther: z.boolean().optional().describe('Show a free-text "Other" field. Default false.'),
      minSelect: z.number().int().min(0).optional().describe('multi only'), maxSelect: z.number().int().min(1).optional().describe('multi only'),
      ...askOpts,
    }),
  }, beat((a) => chat.askMcq(a)))

  server.registerTool('ask_survey', {
    title: 'Ask a short survey',
    description: `Show a questionnaire card with several questions (single / multi / text) and BLOCK until submitted. Emits an end-of-turn after the card unless keepTurnOpen. ${ASK_RETURNS} Answer: {kind:"questionnaire", answers: {[questionId]: {values?, other?, text?}}}.`,
    inputSchema: z.object({
      sessionId, title: z.string().min(1), body: z.string().optional(),
      questions: z.array(questionnaireQuestion).min(1).max(6), submitLabel: z.string().optional(),
      ...askOpts,
    }),
  }, beat((a) => chat.askSurvey(a)))

  server.registerTool('pick_template', {
    title: 'Ask the seller to pick a game template',
    description: `Show a template picker built server-side from the registered templates (title, badge, mechanic) and BLOCK until the seller picks. Optionally limit to templateIds and mark one recommended. Emits an end-of-turn after the card unless keepTurnOpen. ${ASK_RETURNS} Answer: {kind:"template_picker", value: templateId}.`,
    inputSchema: z.object({
      sessionId, title: z.string().optional().describe('Default "Pick a game".'), body: z.string().optional(),
      templateIds: z.array(z.string()).optional().describe('Subset of registered template ids. Default: all.'),
      recommended: z.string().optional().describe('Template id to mark "Best fit".'),
      ...askOpts,
    }),
  }, beat((a) => chat.pickTemplate(a)))

  server.registerTool('ask_customise', {
    title: 'Ask the seller to customise',
    description: `Show a form card (fields: text, number, slider, segmented, color, product, toggle) and BLOCK until submitted. Prefill value with your proposal; bound numbers with min/max (reward value <= seller.voucherNorms.maxValue). Emits an end-of-turn after the card unless keepTurnOpen. ${ASK_RETURNS} Answer: {kind:"form", values: {[key]: value}}.`,
    inputSchema: z.object({
      sessionId, title: z.string().min(1), body: z.string().optional(),
      fields: z.array(formField).min(1).max(8), submitLabel: z.string().optional(),
      ...askOpts,
    }),
  }, beat((a) => chat.askCustomise(a)))

  server.registerTool('confirm_plan', {
    title: 'Confirm the game plan with the seller',
    description: `Validate a GamePlan, show the plan card (chips: Game, Product, Difficulty, Duration, Reward, Copy; buttons approve / edit) and BLOCK for the answer. If the plan is invalid nothing is shown and {status:"invalid", issues, missing} is returned. Emits an end-of-turn after the card unless keepTurnOpen. ${ASK_RETURNS} Answer: {kind:"plan", value:"approve"|"edit", note?}. On approve call submit_game_plan.`,
    inputSchema: z.object({ sessionId, plan: gamePlanInput, title: z.string().optional(), body: z.string().optional(), ...askOpts }),
  }, beat((a) => chat.confirmPlan(a)))

  server.registerTool('await_answer', {
    title: 'Await an answer',
    description: `Resume waiting for the answer to an ask_* card after it returned {status:"pending"}. ${ASK_RETURNS}`,
    inputSchema: z.object({
      requestId: z.string().min(1).describe('requestId (= cardId) from the ask_* tool.'),
      timeoutMs: z.number().int().min(0).max(25_000).optional().describe('Max wait, <= 25000. Default 20000.'),
    }),
  }, beat((a) => chat.awaitAnswer(a)))

  server.registerTool('draft_game_plan', {
    title: 'Draft (validate) a game plan',
    description: 'Validate and store a GamePlan draft without building it. Returns {ok, plan (with planId), issues, missing}. Repeat (passing planId back) until ok with no issues. Rewards must respect seller.voucherNorms.',
    inputSchema: z.object({ sessionId, plan: gamePlanInput }),
  }, beat((a) => chat.draftGamePlan(a)))

  server.registerTool('submit_game_plan', {
    title: 'Submit a game plan for generation',
    description: 'After the seller approved the plan card: validate, store and enqueue a generation job; the server shows the build-progress card. Returns {ok:true, jobId, planId, progressCardId} or {ok:false, issues, missing}. Progress, plan_issues and game_ready arrive as engine events on wait_for_seller_action. After plan_issues, resubmit the fixed plan with replacesJobId.',
    inputSchema: z.object({
      sessionId, plan: gamePlanInput,
      replacesJobId: z.string().optional().describe('The job this resubmission replaces (it becomes superseded; the progress card is reused).'),
    }),
  }, beat((a) => chat.submitGamePlan(a)))

  server.registerTool('get_plan_status', {
    title: 'Get plan / job status',
    description: 'Status of a generation job: {jobId, planId, status, stage, pct, message, issues, game, previewUrl, error}.',
    inputSchema: z.object({ jobId: z.string().min(1) }),
  }, beat((a) => chat.getPlanStatus(a)))

  for (const name of ['post_message', 'say'] as const) {
    server.registerTool(name, {
      title: name === 'say' ? 'Say (alias of post_message)' : 'Post assistant message',
      description: 'Show an assistant chat bubble to the seller. Short, friendly copy only. Never put prices, reward rules or links in LLM-generated text; those come from cards.',
      inputSchema: z.object({ sessionId, text: z.string().min(1) }),
    }, beat((a) => chat.postMessage(a)))
  }

  server.registerTool('show_card', {
    title: 'Show card',
    description: 'Render a typed card (survey, template_picker, customise, decision, progress, preview, mcq, questionnaire, form) in the seller chat WITHOUT waiting: the answer arrives later on wait_for_seller_action. For questions prefer the blocking ask_* tools; use show_card mainly for the publish decision card (action publish) after game_ready. Shape: contract://chat-cards.ts. Returns the cardId the seller answer will echo. Call end_turn afterwards.',
    inputSchema: z.object({ sessionId, card: chatCard }),
  }, beat((a) => chat.showCard({ sessionId: a.sessionId, card: a.card as ChatCard })))

  server.registerTool('update_draft', {
    title: 'Update draft',
    description: 'Replace the current SellerDraft and phase. Call whenever the draft or phase changes so the UI summary chip stays current.',
    inputSchema: z.object({ sessionId, draft: sellerDraft, phase: studioPhase }),
  }, beat((a) => chat.updateDraft({ sessionId: a.sessionId, draft: a.draft as unknown as SellerDraft, phase: a.phase })))

  server.registerTool('show_progress', {
    title: 'Show generation progress',
    description: 'Shortcut for a progress card while generating/validating a game (phase generating). Pass the GenerationStep[] from the validator.',
    inputSchema: z.object({ sessionId, steps: z.array(generationStep), title: z.string().optional() }),
  }, beat((a) => chat.showProgress(a)))

  server.registerTool('set_preview', {
    title: 'Set playable preview',
    description: 'Mount a playable preview of a GamePackage in the studio and move to phase preview. The template must be registered. Follow with a decision card (action publish).',
    inputSchema: z.object({ sessionId, gamePackage }),
  }, beat((a) => chat.setPreview({ sessionId: a.sessionId, gamePackage: a.gamePackage as unknown as GamePackage })))

  server.registerTool('publish_game', {
    title: 'Publish game',
    description: 'Publish to the top of the buyer feed and create its voucher budget. Only after the seller confirmed the publish decision card. Pass jobId (a ready generation job from game_ready) or a full gamePackage. Returns packageId and feedUrl.',
    inputSchema: z.object({
      sessionId,
      jobId: z.string().optional().describe('Ready generation job whose built package to publish.'),
      gamePackage: gamePackage.optional(),
      perBuyerCap: z.number().int().min(1).optional().describe('Vouchers per buyer. Default 1.'),
    }),
  }, beat((a) => chat.publishGame({
    sessionId: a.sessionId, jobId: a.jobId, perBuyerCap: a.perBuyerCap,
    gamePackage: a.gamePackage as unknown as GamePackage | undefined,
  })))

  server.registerTool('end_turn', {
    title: 'End turn',
    description: 'Close the current seller turn. Call once after your last message/card for an action, or the seller UI keeps waiting. Not needed right after an ask_* tool (it ends the turn itself unless keepTurnOpen).',
    inputSchema: z.object({ sessionId }),
  }, beat((a) => chat.endTurn(a)))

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
