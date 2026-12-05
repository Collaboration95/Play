// Smoke test for the chat and game MCP servers, plus the full seller -> chat engine -> game engine loop over MCP.
// Usage: node scripts/mcp-smoke.mjs [baseUrl]   (default http://localhost:3000; MCP_TOKEN env sent as bearer)
// The app must run with CHAT_ENGINE=mcp. This script acts as the external chat engine (/api/mcp/chat), the external
// game engine (/api/mcp/game) and the seller (POST /api/seller/chat, answering cards).
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'

const base = (process.argv[2] ?? 'http://localhost:3000').replace(/\/$/, '')
const token = process.env.MCP_TOKEN
const requestInit = token ? { headers: { Authorization: `Bearer ${token}` } } : undefined
let passed = 0
let failed = 0

const EXPECTED_TOOLS = {
  chat: [
    'wait_for_seller_action', 'get_session_context', 'get_seller_context', 'ask_mcq', 'ask_survey', 'pick_template',
    'ask_customise', 'confirm_plan', 'await_answer', 'draft_game_plan', 'submit_game_plan', 'get_plan_status',
    'post_message', 'say', 'show_card', 'update_draft', 'show_progress', 'set_preview', 'publish_game', 'end_turn',
    'simulate_seller',
  ],
  game: [
    'register_template', 'list_templates', 'get_game_context', 'set_preview', 'wait_for_game_events', 'send_hint',
    'validate_package', 'simulate_play', 'get_play_stats', 'wait_for_game_plan', 'get_game_plan', 'update_build_progress',
    'register_game', 'report_plan_issues', 'fail_generation', 'register_replay', 'get_play_events', 'get_results',
  ],
}
const toolLists = {}

async function connect(name) {
  const client = new Client({ name: 'mcp-smoke', version: '0.2.0' })
  await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/api/mcp/${name}`), { requestInit }))
  return client
}

function text(r) { return (r.content ?? []).map((c) => c.text ?? '').join('\n') }
function check(label, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${label}${detail ? ` :: ${detail}` : ''}`)
  if (cond) passed++
  else failed++
  return Boolean(cond)
}
/** Fatal check: stop the loop, later steps depend on it. */
function must(label, cond, detail = '') {
  if (!check(label, cond, detail)) throw new Error(`aborted after: ${label}`)
}

/** Call a tool and parse its JSON result (structuredContent if present, else the text content). */
async function call(c, name, args = {}) {
  const r = await c.callTool({ name, arguments: args })
  if (r.isError) throw new Error(`${name} -> tool error: ${text(r).slice(0, 300)}`)
  if (r.structuredContent) return r.structuredContent
  const t = text(r)
  try { return JSON.parse(t) } catch { return t }
}

// ---------- seller side: POST /api/seller/chat, collect the UI message stream of one turn ----------

async function sellerPost(sessionId, action, extra = {}) {
  const res = await fetch(`${base}/api/seller/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ messages: [], sessionId, action, ...extra }),
  })
  if (!res.ok) return { status: res.status, error: await res.text(), cards: [], chunks: [] }
  const raw = await res.text()
  const chunks = raw.split('\n')
    .filter((l) => l.startsWith('data: ') && l !== 'data: [DONE]')
    .map((l) => JSON.parse(l.slice(6)))
  const cards = chunks.filter((c) => c.type === 'data-card').map((c) => c.data)
  return {
    status: res.status, chunks, cards,
    text: chunks.filter((c) => c.type === 'text-delta').map((c) => c.delta).join(' | '),
    card: (kind) => [...cards].reverse().find((c) => c.kind === kind),
    data: (name) => chunks.filter((c) => c.type === `data-${name}`).map((c) => c.data),
    finished: chunks.some((c) => c.type === 'finish'),
  }
}

/**
 * One blocking ask round: the engine's ask_* call ends the seller turn that is currently open (`openTurn`), the seller
 * reads the card from that turn and answers it with a new POST (which stays open until the engine's next end).
 * Returns the ask result and the seller's new open turn.
 */
async function askRound(label, askPromise, openTurn, sessionId, kind, answerFor) {
  const turn = await openTurn
  const card = turn.card(kind)
  must(`${label}: seller turn ends with a ${kind} card`, turn.finished && card?.cardId, card ? `cardId=${card.cardId}` : JSON.stringify(turn).slice(0, 200))
  const next = sellerPost(sessionId, { type: 'card', answer: { cardId: card.cardId, kind, ...answerFor(card) } })
  const res = await askPromise
  must(`${label}: ask returns answered`, res.status === 'answered' && res.requestId === card.cardId, JSON.stringify(res.answer ?? res))
  return { res, card, next }
}

// ---------- surface checks ----------

async function smoke(name, calls) {
  console.log(`\n== ${name} (${base}/api/mcp/${name})`)
  const c = await connect(name)
  const tools = (await c.listTools()).tools.map((t) => t.name)
  toolLists[name] = tools
  const missing = EXPECTED_TOOLS[name].filter((t) => !tools.includes(t))
  const extra = tools.filter((t) => !EXPECTED_TOOLS[name].includes(t))
  check(`tools/list: ${tools.length} tools (expected ${EXPECTED_TOOLS[name].length})`, tools.length === EXPECTED_TOOLS[name].length && !missing.length,
    `missing=[${missing.join(', ')}] extra=[${extra.join(', ')}]`)
  const res = (await c.listResources()).resources.map((r) => r.uri)
  check('listResources', res.length > 0, res.join(', '))
  const tpl = await c.listResourceTemplates().catch(() => ({ resourceTemplates: [] }))
  if (tpl.resourceTemplates.length) console.log(`     templates: ${tpl.resourceTemplates.map((t) => t.uriTemplate).join(', ')}`)
  const prompts = (await c.listPrompts()).prompts.map((p) => p.name)
  check('listPrompts', prompts.length > 0, prompts.join(', '))
  for (const step of calls) await step(c)
  await c.close()
}

await smoke('chat', [
  async (c) => {
    const r = await c.readResource({ uri: 'contract://chat-cards.ts' })
    const t = r.contents[0]?.text ?? ''
    check('read contract://chat-cards.ts', t.includes('ChatCard'), `${t.length} chars`)
  },
  async (c) => {
    const r = await c.callTool({ name: 'post_message', arguments: { sessionId: 'bogus', text: 'hi' } })
    check('post_message on bogus session -> tool error', r.isError === true, text(r))
  },
  async (c) => {
    const r = await c.callTool({ name: 'show_card', arguments: { sessionId: 'bogus', card: { kind: 'survey', title: 'x' } } })
    check('show_card with bad card -> rejected', r.isError === true, text(r).slice(0, 120).replace(/\s+/g, ' '))
  },
  async (c) => {
    const r = await c.callTool({ name: 'wait_for_seller_action', arguments: { timeoutMs: 500 } })
    check('wait_for_seller_action (500ms)', !r.isError, text(r).slice(0, 160).replace(/\s+/g, ' '))
  },
  async (c) => {
    const r = await c.getPrompt({ name: 'integrate-chat-engine' })
    check('prompt integrate-chat-engine', (r.messages[0]?.content?.text ?? '').includes('submit_game_plan'))
  },
])

await smoke('game', [
  async (c) => {
    const r = await c.readResource({ uri: 'contract://game-module.md' })
    check('read contract://game-module.md', (r.contents[0]?.text ?? '').includes('GameModule'))
  },
  async (c) => {
    const r = await c.callTool({ name: 'list_templates', arguments: {} })
    console.log(`     list_templates -> ${r.isError ? 'tool error' : 'ok'}: ${text(r).slice(0, 160).replace(/\s+/g, ' ')}`)
    check('list_templates returns a result (not a 500)', Array.isArray(r.content))
  },
  async (c) => {
    const r = await c.callTool({ name: 'get_play_stats', arguments: { packageId: 'bogus' } })
    console.log(`     get_play_stats(bogus) -> ${r.isError ? 'tool error' : 'ok'}: ${text(r).slice(0, 160).replace(/\s+/g, ' ')}`)
    check('get_play_stats returns a result (not a 500)', Array.isArray(r.content))
  },
])

// ---------- full loop ----------

async function fullLoop() {
  console.log(`\n== full loop: seller (POST /api/seller/chat) <-> chat engine (MCP) <-> game engine (MCP)`)
  const status = await (await fetch(`${base}/api/demo/status`)).json()
  must('/api/demo/status chatEngine === "mcp" (start the app with CHAT_ENGINE=mcp)', status.chatEngine === 'mcp', `chatEngine=${status.chatEngine}`)

  const products = await (await fetch(`${base}/api/products`)).json()
  const serverProduct = products.find((p) => p.productId === 'bottle-001')
  must('GET /api/products has bottle-001', serverProduct, serverProduct && `${serverProduct.productName ?? serverProduct.title} price=${serverProduct.price}`)

  const chat = await connect('chat')
  const game = await connect('game')
  try {
    // Heartbeat first: with CHAT_ENGINE=mcp the route answers 503 unless an engine polled in the last 30s.
    const hb = await call(chat, 'wait_for_seller_action', { timeoutMs: 0 })
    let cursor = hb.cursor
    check('engine heartbeat (wait_for_seller_action timeoutMs 0)', typeof cursor === 'number', `cursor=${cursor}`)

    const sessionId = `mcpsmoke_${Date.now()}`
    const sellerGoal = 'push the 500ml size'
    const tampered = { productName: 'HACKED', title: 'HACKED', price: 0 }
    // The start turn stays open until the engine ends it, so run it concurrently with the engine calls.
    let turn = sellerPost(sessionId, { type: 'start', productId: 'bottle-001', sellerGoal, product: tampered }, { product: tampered })

    // ---- chat engine: receive start ----
    let start
    for (let i = 0; i < 3 && !start; i++) {
      const w = await call(chat, 'wait_for_seller_action', { sessionId, since: cursor, timeoutMs: 10_000 })
      cursor = w.cursor
      start = w.actions.find((a) => a.action.type === 'start')
    }
    must('engine receives start action', start, start && `seq=${start.seq}`)
    const sctx = start.context
    check('start carries context: product bottle-001 + seller', sctx?.product?.productId === 'bottle-001' && sctx?.seller?.shopId && sctx?.seller?.voucherNorms,
      sctx ? `product=${sctx.product.title} seller=${sctx.seller.shopName}` : start.contextError)
    check('queued start action does not forward the tampered product', start.action.product === undefined,
      `action keys=${Object.keys(start.action).join(',')}`)

    const ctx = await call(chat, 'get_session_context', { sessionId })
    const serverTitle = serverProduct.productName ?? serverProduct.title
    check('get_session_context ignores the tampered product (title + price from server)',
      ctx.product.productId === 'bottle-001' && ctx.product.title !== 'HACKED' && ctx.product.title === serverTitle
        && ctx.product.price === serverProduct.price && ctx.product.price > 0,
      `title=${ctx.product.title} price=${ctx.product.price} (server ${serverTitle} / ${serverProduct.price})`)
    check('get_session_context: seller + sellerGoal', ctx.seller?.voucherNorms && ctx.sellerGoal === sellerGoal, `goal=${ctx.sellerGoal}`)

    // ---- intent mcq ----
    let r = await askRound('ask_mcq', call(chat, 'ask_mcq', {
      sessionId, title: 'What should the game do for you?', mode: 'single', timeoutMs: 20_000,
      options: [{ value: 'conversion', label: 'Drive sales' }, { value: 'awareness', label: 'Show off the product' }],
    }), turn, sessionId, 'mcq', () => ({ values: ['conversion'] }))
    check('ask_mcq answer = conversion', r.res.answer.values?.[0] === 'conversion')
    turn = r.next

    // ---- template ----
    r = await askRound('pick_template', call(chat, 'pick_template', { sessionId, recommended: 'perfect-fill', timeoutMs: 20_000 }),
      turn, sessionId, 'template_picker', (card) => {
        check('template picker offers perfect-fill (recommended)', card.options.some((o) => o.value === 'perfect-fill' && o.recommended),
          card.options.map((o) => o.value).join(', '))
        return { value: 'perfect-fill' }
      })
    const templateId = r.res.answer.value
    turn = r.next

    // ---- customise ----
    const norms = ctx.seller.voucherNorms
    r = await askRound('ask_customise', call(chat, 'ask_customise', {
      sessionId, title: 'Tune your game', timeoutMs: 20_000,
      fields: [
        { key: 'difficulty', label: 'Difficulty', type: 'segmented', value: 'medium', options: [{ value: 'easy', label: 'Easy' }, { value: 'medium', label: 'Medium' }, { value: 'hard', label: 'Hard' }] },
        { key: 'voucherValue', label: 'Voucher', type: 'slider', value: norms.typicalValue, min: 1, max: norms.maxValue },
        { key: 'quantity', label: 'Vouchers', type: 'number', value: norms.typicalQuantity, min: 1 },
      ],
    }), turn, sessionId, 'form', (card) => ({ values: { ...Object.fromEntries(card.fields.map((f) => [f.key, f.value])), difficulty: 'easy' } }))
    const form = r.res.answer.values
    check('ask_customise answer carries seller values', form.difficulty === 'easy' && form.voucherValue === norms.typicalValue, JSON.stringify(form))
    turn = r.next

    // ---- plan: draft -> confirm ----
    const plan = {
      v: 1, sessionId, productIds: [ctx.product.productId],
      intent: { goal: ctx.sellerGoal, objective: 'conversion', productHighlight: ctx.product.features?.[0] },
      templateId, mechanicParams: { targetLabel: 'HACK ME' },
      difficulty: form.difficulty, durationSeconds: 20,
      reward: { type: 'voucher', value: form.voucherValue, quantity: form.quantity, minScoreToWin: 70, perBuyerCap: 1, consolation: true },
      copy: { title: 'Fill it right', cueText: 'Tap to stop at the line' },
    }
    const draft = await call(chat, 'draft_game_plan', { sessionId, plan })
    must('draft_game_plan ok, no issues', draft.ok && draft.plan?.planId && !draft.issues.length && !draft.missing.length,
      draft.ok ? `planId=${draft.plan.planId}` : JSON.stringify({ issues: draft.issues, missing: draft.missing }))
    const planWithId = { ...plan, planId: draft.plan.planId }

    r = await askRound('confirm_plan', call(chat, 'confirm_plan', { sessionId, plan: planWithId, timeoutMs: 20_000 }),
      turn, sessionId, 'plan', (card) => {
        check('plan card has chips + approve', card.chips?.length >= 5 && card.options.some((o) => o.value === 'approve'),
          card.chips?.map((c) => `${c.label}=${c.value}`).join('; '))
        return { value: 'approve' }
      })
    check('seller approved the plan', r.res.answer.value === 'approve')
    turn = r.next

    // ---- submit: the game engine is already long-polling so the built-in mock leaves the job to us ----
    await call(game, 'wait_for_game_plan', { timeoutMs: 0 })
    let gamePoll = call(game, 'wait_for_game_plan', { timeoutMs: 15_000 })
    const sub1 = await call(chat, 'submit_game_plan', { sessionId, plan: planWithId })
    must('submit_game_plan -> jobId', sub1.ok && sub1.jobId, JSON.stringify(sub1))
    await call(chat, 'post_message', { sessionId, text: 'Building your game now.' })
    await call(chat, 'end_turn', { sessionId })
    const approveTurn = await turn
    check('approve turn streams the build-progress card (jobId) and ends',
      approveTurn.finished && approveTurn.cards.some((c) => c.kind === 'progress' && c.jobId === sub1.jobId), approveTurn.text)

    // ---- game engine: claim job 1, report issues ----
    let claimed = await gamePoll
    let job1 = claimed.jobs.find((j) => j.jobId === sub1.jobId)
    must('game engine: wait_for_game_plan claims job 1 (not the mock)', job1?.status === 'building' && job1.claimedBy === 'mcp',
      job1 ? `${job1.jobId} ${job1.status} by ${job1.claimedBy}` : JSON.stringify(claimed).slice(0, 200))
    const gp = await call(game, 'get_game_plan', { jobId: job1.jobId })
    check('get_game_plan returns plan + product + template', gp.plan?.templateId === templateId && gp.products?.[0]?.productId === 'bottle-001' && gp.template?.id === templateId)
    await call(game, 'report_plan_issues', {
      jobId: job1.jobId,
      issues: [{ field: 'mechanicParams.targetLabel', message: 'Target must be a real bottle size', suggestion: '500 ml' }],
    })

    // ---- chat engine: plan_issues event ----
    let issuesEvt
    for (let i = 0; i < 3 && !issuesEvt; i++) {
      const w = await call(chat, 'wait_for_seller_action', { sessionId, since: cursor, timeoutMs: 10_000 })
      cursor = w.cursor
      issuesEvt = w.actions.find((a) => a.action.type === 'engine' && a.action.event.kind === 'plan_issues')?.action.event
    }
    must('chat engine receives engine event plan_issues', issuesEvt?.jobId === job1.jobId, JSON.stringify(issuesEvt?.issues))
    const st1 = await call(chat, 'get_plan_status', { jobId: job1.jobId })
    check('job 1 status needs_changes', st1.status === 'needs_changes', st1.status)

    // ---- resubmit with the suggestion ----
    gamePoll = call(game, 'wait_for_game_plan', { timeoutMs: 15_000 })
    const fixed = { ...planWithId, mechanicParams: { ...planWithId.mechanicParams, targetLabel: issuesEvt.issues[0].suggestion } }
    const sub2 = await call(chat, 'submit_game_plan', { sessionId, plan: fixed, replacesJobId: job1.jobId })
    must('resubmit with replacesJobId -> new job, same progress card', sub2.ok && sub2.jobId !== job1.jobId && sub2.progressCardId === sub1.progressCardId,
      `job2=${sub2.jobId} card=${sub2.progressCardId}`)
    const st1b = await call(chat, 'get_plan_status', { jobId: job1.jobId })
    check('job 1 superseded', st1b.status === 'superseded', st1b.status)

    claimed = await gamePoll
    const job2 = claimed.jobs.find((j) => j.jobId === sub2.jobId)
    must('game engine claims job 2', job2?.claimedBy === 'mcp' && job2.plan.mechanicParams.targetLabel === '500 ml',
      job2 ? `target=${job2.plan.mechanicParams.targetLabel}` : JSON.stringify(claimed).slice(0, 200))

    // ---- build ----
    for (const [stage, pct] of [['planning', 15], ['generating', 50], ['testing', 85]]) {
      await call(game, 'update_build_progress', { jobId: job2.jobId, stage, pct, message: `${stage}...` })
    }
    const reg = await call(game, 'register_game', {
      jobId: job2.jobId, moduleUrl: '/games/perfect-fill@0.2.0.js', meta: { slug: 'perfect-fill', version: '0.2.0' },
    })
    must('register_game -> packageId', reg.ok && reg.packageId, `packageId=${reg.packageId} replay=${reg.replay}`)
    check('registered package uses the fixed target', reg.gamePackage?.gameConfig?.templateParams?.targetLabel === '500 ml',
      String(reg.gamePackage?.gameConfig?.templateParams?.targetLabel))
    const prev = await call(game, 'set_preview', { jobId: job2.jobId })
    check('game set_preview(jobId) ok', prev.ok && prev.packageId === reg.packageId)

    // ---- chat engine: progress events + game_ready ----
    let ready
    const progress = []
    for (let i = 0; i < 4 && !ready; i++) {
      const w = await call(chat, 'wait_for_seller_action', { sessionId, since: cursor, timeoutMs: 10_000 })
      cursor = w.cursor
      for (const a of w.actions) {
        if (a.action.type !== 'engine') continue
        if (a.action.event.kind === 'build_progress' && a.action.event.jobId === job2.jobId) progress.push(a.action.event)
        if (a.action.event.kind === 'game_ready') ready = a.action.event
      }
    }
    check('chat engine receives 3 build_progress events', progress.length === 3, progress.map((p) => `${p.stage}@${p.pct}`).join(', '))
    must('chat engine receives game_ready', ready?.jobId === job2.jobId && ready.packageId === reg.packageId, JSON.stringify(ready))

    // ---- publish decision: card shown while no seller stream is open (backlogged), seller confirms ----
    const dec = await call(chat, 'show_card', {
      sessionId,
      card: { kind: 'decision', action: 'publish', title: 'Publish to the feed?', required: true,
        options: [{ value: 'confirm', label: 'Publish', style: 'primary' }, { value: 'edit', label: 'Change', style: 'secondary' }] },
    })
    await call(chat, 'end_turn', { sessionId })
    const pubTurn = sellerPost(sessionId, { type: 'card', answer: { cardId: dec.cardId, kind: 'decision', value: 'confirm' } })
    let confirm
    for (let i = 0; i < 3 && !confirm; i++) {
      const w = await call(chat, 'wait_for_seller_action', { sessionId, since: cursor, timeoutMs: 10_000 })
      cursor = w.cursor
      confirm = w.actions.find((a) => a.action.type === 'card' && a.action.answer.cardId === dec.cardId)
    }
    must('chat engine receives the publish confirmation', confirm?.action.answer.value === 'confirm')
    const pub = await call(chat, 'publish_game', { sessionId, jobId: job2.jobId })
    must('publish_game(jobId) -> packageId', pub.ok && pub.packageId === reg.packageId, `${pub.packageId} ${pub.feedUrl}`)
    await call(chat, 'post_message', { sessionId, text: 'Your game is live!' })
    await call(chat, 'end_turn', { sessionId })
    const pt = await pubTurn
    check('seller stream: backlog flushed (preview + decision) and published part', pt.finished
      && pt.data('preview').some((p) => p.id === reg.packageId) && pt.cards.some((c) => c.cardId === dec.cardId)
      && pt.data('published').some((p) => p.packageId === pub.packageId),
      `cards=${pt.cards.map((c) => c.kind).join(',')} text=${pt.text}`)

    const feed = await (await fetch(`${base}/api/feed`)).json()
    check('feed top is the published package', feed.items?.[0]?.pkg?.id === pub.packageId, `top=${feed.items?.[0]?.pkg?.id}`)

    // ---- buyer play + analytics ----
    const sim = await call(game, 'simulate_play', { packageId: pub.packageId, inputs: [{ t: 2400, kind: 'tap' }], claimedScore: 0 })
    check('simulate_play -> verdict', sim.verifiedOutcome, `${sim.verifiedOutcome} score=${sim.verifiedScore} ${sim.rejectReason ?? ''}`)
    const results = await call(game, 'get_results', { packageId: pub.packageId })
    check('get_results shows the play', results.plays === 1 && results.wins + results.losses + results.rejected === 1,
      `plays=${results.plays} wins=${results.wins} losses=${results.losses} rejected=${results.rejected} avg=${results.avgScore}`)
  } finally {
    await chat.close().catch(() => {})
    await game.close().catch(() => {})
  }
}

try {
  await fullLoop()
} catch (e) {
  failed++
  console.log(`FAIL full loop aborted: ${e.message}`)
}

console.log('\n== final tool lists')
for (const [name, tools] of Object.entries(toolLists)) console.log(`${name} (${tools.length}): ${tools.join(', ')}`)
console.log(failed ? `\n${passed} passed, ${failed} failed` : `\nall ${passed} checks passed`)
process.exit(failed ? 1 : 0)
