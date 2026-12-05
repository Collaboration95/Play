#!/usr/bin/env node
// Smoke test for GAME_ENGINE=playables against a running app + Guru's playables server (docs/playables.md).
//   node scripts/smoke-playables.mjs http://localhost:3260
// App: GAME_ENGINE=playables CHAT_ENGINE=mock. Playables server on PLAYABLES_URL (default http://localhost:5130).
// When the playables server is reachable: mock chat plan -> bridge generates via /api/generate -> progress -> preview
// (pg package) -> publish -> buyer: too-fast completion rejected, over-cap score rejected, score >= target after 15 s
// wins a voucher. When it is NOT reachable: a submitted plan fails with "Game engine unreachable at ...".
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'

const BASE = (process.argv[2] ?? 'http://localhost:3260').replace(/\/$/, '')
const BUILD_TIMEOUT_MS = Number(process.env.SMOKE_BUILD_TIMEOUT_MS) || 180_000
const results = []
let cookie = ''
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function check(name, ok, detail = '') {
  results.push({ name, ok: Boolean(ok), detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`)
  return Boolean(ok)
}

async function api(path, init = {}) {
  const res = await fetch(BASE + path, {
    ...init,
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}), ...(init.headers ?? {}) },
  })
  const set = res.headers.get('set-cookie')
  if (set) cookie = set.split(';')[0]
  return res
}
const post = async (path, body) => (await api(path, { method: 'POST', body: JSON.stringify(body) })).json()

async function chat(sessionId, action) {
  const res = await api('/api/seller/chat', { method: 'POST', body: JSON.stringify({ messages: [], sessionId, action }) })
  if (!res.ok) throw new Error(`chat ${res.status}: ${await res.text()}`)
  const chunks = (await res.text()).split('\n')
    .filter((l) => l.startsWith('data: ') && l !== 'data: [DONE]')
    .map((l) => JSON.parse(l.slice(6)))
  const cards = chunks.filter((c) => c.type === 'data-card').map((c) => c.data)
  return {
    text: chunks.filter((c) => c.type === 'text-delta').map((c) => c.delta).join(' | '),
    cards,
    card: (kind) => [...cards].reverse().find((c) => c.kind === kind),
    data: (name) => chunks.filter((c) => c.type === `data-${name}`).map((c) => c.data),
    finished: chunks.some((c) => c.type === 'finish'),
  }
}

const formValues = (card, over = {}) => ({ ...Object.fromEntries(card.fields.filter((f) => f.value !== undefined).map((f) => [f.key, f.value])), ...over })

/** Mock chat: start -> intent -> template -> form -> plan approve. Returns the turns so far. */
async function approvePlan(sessionId, productId) {
  let t = await chat(sessionId, { type: 'start', productId, sellerGoal: 'a quick game that shows it keeps drinks cold' })
  const intent = t.card('mcq')
  t = await chat(sessionId, { type: 'card', answer: { cardId: intent.cardId, kind: 'mcq', values: [intent.options[0].value] } })
  const picker = t.card('template_picker')
  const rec = picker.options.find((o) => o.recommended) ?? picker.options[0]
  t = await chat(sessionId, { type: 'card', answer: { cardId: picker.cardId, kind: 'template_picker', value: rec.value } })
  const form = t.card('form')
  t = await chat(sessionId, { type: 'card', answer: { cardId: form.cardId, kind: 'form', values: formValues(form, { durationSeconds: '20', quantity: 50 }) } })
  const plan = t.card('plan')
  if (!plan) throw new Error(`no plan card: ${t.text.slice(0, 120)}`)
  t = await chat(sessionId, { type: 'card', answer: { cardId: plan.cardId, kind: 'plan', value: 'approve' } })
  return [t]
}

/** Poke the session until `done(seen)` or timeout; returns all turns. */
async function pollUntil(sessionId, seen, done, timeoutMs) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline && !done(seen)) {
    await sleep(1500)
    seen.push(await chat(sessionId, { type: 'text', text: 'status?' }))
  }
  return seen
}

async function main() {
  console.log(`Playables smoke test against ${BASE}\n`)
  await api('/api/demo/reset', { method: 'POST' })
  const status = await (await api('/api/demo/status')).json()
  check('demo status gameEngine=playables (start the app with GAME_ENGINE=playables CHAT_ENGINE=mock)',
    status.gameEngine === 'playables' && status.chatEngine === 'mock', `game=${status.gameEngine} chat=${status.chatEngine} url=${status.playablesUrl} reachable=${status.playablesReachable}`)
  const products = await (await api('/api/products')).json()

  const templates = await (await api('/api/templates')).json()
  const pgT = templates.filter((t) => t.source === 'playables')
  check('GET /api/templates lists hand-made pg games', pgT.length >= 10 && pgT.every((t) => t.id.startsWith('pg:') && t.pg?.target > 0),
    `${templates.length - pgT.length} templates + ${pgT.length} pg (${pgT.slice(0, 3).map((t) => t.id).join(', ')}...)`)
  const host = await api('/playables/host.html')
  const sdk = await api('/playables/sdk/pg.js')
  check('vendored host page + pg.js served', host.ok && sdk.ok && (await sdk.text()).includes('ad2a683'), `${host.status} ${sdk.status}`)

  if (!status.playablesReachable) {
    const sessionId = `smoke_pg_down_${Date.now()}`
    const seen = await approvePlan(sessionId, products[0].productId)
    await pollUntil(sessionId, seen, (s) => s.flatMap((r) => r.cards).some((c) => c.kind === 'progress' && c.status === 'failed'), 15_000)
    const failed = seen.flatMap((r) => r.cards).find((c) => c.kind === 'progress' && c.status === 'failed')
    check('engine down -> job failed "Game engine unreachable at <PLAYABLES_URL>" (no mock fallback)',
      failed && /Game engine unreachable at http/.test(failed.message ?? ''), failed?.message ?? 'no failed card')
    return finish()
  }

  // ---- seller: plan -> playables build -> preview -> publish ----
  const sessionId = `smoke_pg_${Date.now()}`
  const product = products.find((p) => /bottle/i.test(p.productName)) ?? products[0]
  const t0 = Date.now()
  const seen = await approvePlan(sessionId, product.productId)
  check('plan approve -> "Building"', seen[0].finished && /building/i.test(seen[0].text), seen[0].text.slice(0, 60))
  const ready = (s) => s.flatMap((r) => r.data('preview')).at(-1)?.id && s.flatMap((r) => r.cards).some((c) => c.kind === 'decision' && c.action === 'publish')
  const failedCard = (s) => s.flatMap((r) => r.cards).find((c) => c.kind === 'progress' && c.status === 'failed')
  await pollUntil(sessionId, seen, (s) => ready(s) || failedCard(s), BUILD_TIMEOUT_MS)
  const progress = seen.flatMap((r) => r.cards).filter((c) => c.kind === 'progress')
  const msgs = [...new Set(progress.map((c) => c.message))]
  check('build progress streamed from the playables job', progress.length >= 3 && msgs.some((m) => /design|test|writ/i.test(m ?? '')),
    `${progress.length} updates; ${msgs.slice(0, 4).join(' / ')}`)
  const fail = failedCard(seen)
  if (!check('preview + publish card', ready(seen), fail ? `failed: ${fail.message}` : `${Math.round((Date.now() - t0) / 1000)}s`)) return finish()
  const preview = seen.flatMap((r) => r.data('preview')).at(-1)
  const tp = preview.gameConfig.templateParams
  check('preview is a pg package', tp.runtime === 'pg' && tp.pgTarget > 0 && tp.pgMaxScore > tp.pgTarget && /^\/api\/play\/pg\/.+\.js$/.test(tp.pgScriptUrl),
    `slug=${tp.pgSlug} target=${tp.pgTarget} max=${tp.pgMaxScore} script=${tp.pgScriptUrl}`)
  const script = await api(tp.pgScriptUrl)
  const code = script.ok ? await script.text() : ''
  check('generated script served same-origin', script.ok && code.includes('PG.start') && /javascript/.test(script.headers.get('content-type') ?? ''), `${script.status} ${code.length}B`)
  const pgProduct = JSON.parse(tp.pgProduct)
  check('PG_PRODUCT built from our product', pgProduct.id === product.productId && /^#[0-9a-f]{6}$/i.test(pgProduct.color), `${pgProduct.title} ${pgProduct.color}/${pgProduct.accent} logo=${pgProduct.logoText}`)

  const pub = seen.flatMap((r) => r.cards).filter((c) => c.kind === 'decision' && c.action === 'publish').at(-1)
  const tp2 = await chat(sessionId, { type: 'card', answer: { cardId: pub.cardId, kind: 'decision', value: 'confirm' } })
  const published = tp2.data('published').at(-1)
  check('publish -> published', published?.packageId === preview.id, tp2.text.slice(-60))
  const feed = await (await api('/api/feed')).json()
  const live = feed.items.filter((it) => it.pkg.productId === product.productId)
  check('feed: new pg game on top, one live game per product', feed.items[0]?.pkg.id === published.packageId && live.length === 1,
    `${feed.items.length} items, ${live.length} live for ${product.productId}`)

  // ---- buyer ----
  cookie = ''
  const pkgId = published.packageId
  const target = tp.pgTarget
  const win = (score) => ({ outcome: 'completed', score, metrics: { rawScore: score, target }, inputs: [], durationMs: 20_000 })

  const fast = await post('/api/play', { packageId: pkgId })
  const vFast = await post('/api/complete', { playId: fast.playId, ended: win(target + 50) })
  check('completion right after issue -> rejected too_fast (try refunded)', vFast.verifiedOutcome === 'rejected' && vFast.rejectReason === 'too_fast' && vFast.tries?.used === 0,
    `${vFast.verifiedOutcome} ${vFast.rejectReason} tries=${JSON.stringify(vFast.tries)}`)

  const a = await post('/api/play', { packageId: pkgId })
  const b = await post('/api/play', { packageId: pkgId })
  for (const p of [a, b]) await post(`/api/play/${p.playId}/events`, { events: [{ type: 'ready' }, { type: 'started' }] })
  console.log('      (waiting 16 s: a pg round cannot finish sooner)')
  await sleep(16_000)
  const vCap = await post('/api/complete', { playId: a.playId, ended: win(tp.pgMaxScore + 1) })
  check('score above maxScore -> rejected', vCap.verifiedOutcome === 'rejected' && vCap.rejectReason === 'replay_mismatch', `${vCap.verifiedOutcome} ${vCap.rejectReason}`)
  const vWin = await post('/api/complete', { playId: b.playId, ended: win(target + 10) })
  check('score >= target after 16 s -> win + voucher', vWin.verifiedOutcome === 'win' && vWin.reward?.status === 'issued' && vWin.verifiedScore >= preview.reward.minScoreToWin,
    `${vWin.verifiedOutcome} verified=${vWin.verifiedScore}/100 (raw ${target + 10} vs target ${target}) ${vWin.reward?.voucherCode ?? ''}`)
  const vouchers = await (await api(`/api/vouchers?productId=${product.productId}`)).json()
  check('voucher listed for the buyer', vouchers.vouchers?.some((v) => v.code === vWin.reward?.voucherCode))

  // ---- hand-made game via the chat MCP: submit_game_plan with mechanicParams.pgSlug (no generation) ----
  const mcp = new Client({ name: 'smoke-playables', version: '0.1.0' })
  await mcp.connect(new StreamableHTTPClientTransport(new URL(`${BASE}/api/mcp/chat`)))
  const callTool = async (name, args) => {
    const r = await mcp.callTool({ name, arguments: args })
    const txt = (r.content ?? []).map((c) => c.text ?? '').join('')
    if (r.isError) throw new Error(`${name}: ${txt.slice(0, 200)}`)
    return r.structuredContent ?? JSON.parse(txt)
  }
  const hm = pgT.find((t) => t.pg.slug === 'ice-catch') ?? pgT[0]
  const hmProduct = products.find((p) => p.productId !== product.productId) ?? product
  const hmSession = `smoke_pg_hm_${Date.now()}`
  await chat(hmSession, { type: 'start', productId: hmProduct.productId, sellerGoal: 'use a ready-made game' })
  const sub = await callTool('submit_game_plan', { sessionId: hmSession, plan: {
    v: 1, sessionId: hmSession, productIds: [hmProduct.productId], intent: { goal: 'use a ready-made game' }, templateId: 'cap-toss',
    mechanicParams: { targetLabel: 'Red', pgSlug: hm.pg.slug }, difficulty: 'easy', durationSeconds: 20,
    reward: { type: 'voucher', value: 3, quantity: 20, minScoreToWin: 60, perBuyerCap: 1, consolation: true },
    copy: { title: `Hand-made ${hm.pg.title}`, cueText: hm.pg.howTo ?? 'Play!' },
  } })
  let st
  for (let i = 0; i < 20; i++) {
    st = await callTool('get_plan_status', { jobId: sub.jobId })
    if (st.status !== 'queued' && st.status !== 'building') break
    await sleep(500)
  }
  check(`mechanicParams.pgSlug=${hm.pg.slug} -> ready with the vendored script (no generation)`,
    st?.status === 'ready' && st.game?.slug === hm.pg.slug && st.game?.moduleUrl === hm.pg.scriptUrl && Number(st.game?.target) === hm.pg.target,
    `${st?.status} ${st?.game?.slug} ${st?.game?.moduleUrl} target=${st?.game?.target}`)
  const bad = await callTool('submit_game_plan', { sessionId: hmSession, plan: {
    v: 1, sessionId: hmSession, productIds: [hmProduct.productId], intent: { goal: 'x' }, templateId: 'cap-toss',
    mechanicParams: { targetLabel: 'Red', pgSlug: 'no-such-game' }, difficulty: 'easy', durationSeconds: 20,
    reward: { type: 'voucher', value: 3, quantity: 20, minScoreToWin: 60, perBuyerCap: 1, consolation: true },
    copy: { title: 'Bad slug', cueText: 'Play!' },
  } })
  for (let i = 0; i < 20; i++) {
    st = await callTool('get_plan_status', { jobId: bad.jobId })
    if (st.status !== 'queued' && st.status !== 'building') break
    await sleep(500)
  }
  check('unknown pgSlug -> needs_changes (report_plan_issues)', st?.status === 'needs_changes' && st.issues?.[0]?.field === 'mechanicParams.pgSlug', `${st?.status} ${st?.issues?.[0]?.message ?? ''}`)
  await mcp.close()

  // A second buyer below target loses, with a 0-100 score under minScoreToWin.
  cookie = ''
  const c = await post('/api/play', { packageId: pkgId })
  await post(`/api/play/${c.playId}/events`, { events: [{ type: 'started' }] })
  console.log('      (waiting 16 s)')
  await sleep(16_000)
  const vLose = await post('/api/complete', { playId: c.playId, ended: win(target - 1) })
  check('score below target -> lose, verifiedScore < minScoreToWin', vLose.verifiedOutcome === 'lose' && vLose.verifiedScore < preview.reward.minScoreToWin,
    `${vLose.verifiedOutcome} ${vLose.verifiedScore} < ${preview.reward.minScoreToWin}`)
  return finish()
}

function finish() {
  const failed = results.filter((r) => !r.ok)
  console.log(`\n${results.length - failed.length}/${results.length} passed${failed.length ? `; failed: ${failed.map((f) => f.name).join('; ')}` : ''}`)
  process.exit(failed.length ? 1 : 0)
}

main().catch((e) => {
  console.error('FAIL  smoke aborted:', e.message)
  process.exit(1)
})
