#!/usr/bin/env node
// Smoke test for the harness bridge: run the seller harness (MOCK_OPENAI=true PORT=3001 npm start) and the app with
// CHAT_ENGINE=harness, then: node scripts/smoke-harness.mjs http://localhost:3000
// Flow: intent mcq -> harness discovery questionnaire -> template -> requirements form -> plan card -> submit_game_plan
// -> GenerationJob (game layer) -> preview -> publish -> buyer play -> server-issued voucher.
const BASE = (process.argv[2] ?? 'http://localhost:3000').replace(/\/$/, '')
const results = []
let cookie = ''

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

/** POST /api/seller/chat and collect the UI message stream chunks of one turn. */
async function chat(sessionId, action) {
  const res = await api('/api/seller/chat', { method: 'POST', body: JSON.stringify({ messages: [], sessionId, action }) })
  if (!res.ok) throw new Error(`chat ${res.status}: ${await res.text()}`)
  const raw = await res.text()
  const chunks = raw.split('\n')
    .filter((l) => l.startsWith('data: ') && l !== 'data: [DONE]')
    .map((l) => JSON.parse(l.slice(6)))
  const text = chunks.filter((c) => c.type === 'text-delta').map((c) => c.delta).join(' | ')
  const cards = chunks.filter((c) => c.type === 'data-card').map((c) => c.data)
  return {
    chunks, text, cards,
    card: (kind) => [...cards].reverse().find((c) => c.kind === kind && c.required !== false),
    quick: () => [...cards].reverse().find((c) => c.kind === 'mcq' && c.required === false && c.title === 'Quick replies'),
    data: (name) => chunks.filter((c) => c.type === `data-${name}`).map((c) => c.data),
    finished: chunks.some((c) => c.type === 'finish'),
  }
}

async function main() {
  console.log(`Smoke test against ${BASE}\n`)
  await api('/api/demo/reset', { method: 'POST' })

  const products = await (await api('/api/products')).json()
  check('GET /api/products', Array.isArray(products) && products.length >= 3, `${products.length} products`)

  const feed0 = await (await api('/api/feed')).json()
  check('GET /api/feed (seeds)', feed0.items?.length >= 3, `${feed0.items?.length} items`)

  const templates = await (await api('/api/templates')).json()
  check('GET /api/templates', templates.length >= 3, templates.map((t) => t.id).join(','))

  const status = await (await api('/api/demo/status')).json()
  check('GET /api/demo/status reports harness', status.chatEngine === 'harness' && status.harnessReachable === true,
    `chat=${status.chatEngine} url=${status.harnessUrl} reachable=${status.harnessReachable}`)

  // ---- studio session: intent -> discovery -> template -> requirements -> plan -> submit_game_plan -> job -> publish ----
  const sessionId = `smoke_${Date.now()}`
  const productId = 'bottle-001'
  let t = await chat(sessionId, { type: 'start', productId, sellerGoal: 'sell more' })
  const intent = t.card('mcq')
  check('start -> greeting (seller context) + intent mcq', t.finished && /HydroMei|Mei/.test(t.text) && intent?.options?.length >= 2,
    `${t.text.slice(0, 70)} | ${intent?.title}`)

  t = await chat(sessionId, { type: 'card', answer: { cardId: intent.cardId, kind: 'mcq', values: [intent.options[0].value] } })
  const qn = t.card('questionnaire')
  if (qn) {
    check('intent -> harness discovery questionnaire', qn.questions?.length >= 1, qn.questions.map((q) => q.label).join(' / ').slice(0, 80))
    const answers = Object.fromEntries(qn.questions.map((q, i) => [q.id, i === 0 ? { values: [q.options[0].value] } : { other: 'Quick and playful' }]))
    t = await chat(sessionId, { type: 'card', answer: { cardId: qn.cardId, kind: 'questionnaire', answers } })
  } else check('intent -> harness discovery questionnaire (harness has no /discover)', true, 'skipped')
  const sv = t.card('survey')
  if (sv) t = await chat(sessionId, { type: 'card', answer: { cardId: sv.cardId, kind: 'survey', values: [sv.options[0].value] } })

  const picker = t.card('template_picker')
  const rec = picker?.options.find((o) => o.recommended) ?? picker?.options[0]
  check('harness suggest -> template_picker with recommendation', picker && rec, `${rec?.value} | ${t.text.slice(0, 60)}`)

  t = await chat(sessionId, { type: 'card', answer: { cardId: picker.cardId, kind: 'template_picker', value: rec.value } })
  let form = t.card('form')
  const vField = form?.fields?.find((f) => f.key === 'voucherValue')
  check('template -> requirements form bounded by voucherNorms', form && vField?.max === 15 && vField?.value === 5 && t.data('draft').length,
    `voucher ${vField?.value} max ${vField?.max}`)

  t = await chat(sessionId, { type: 'text', text: 'make it harder' })
  form = t.card('form') ?? form
  check('free text -> harness refine + form re-emitted', t.card('form') && t.data('draft').length, t.text.slice(0, 70))

  t = await chat(sessionId, { type: 'card', answer: { cardId: form.cardId, kind: 'form', values: { difficulty: 'medium', durationSeconds: '20', voucherValue: 99, quantity: 50, accentColor: '#ee4d2d' } } })
  const plan = t.card('plan')
  check('form -> draft_game_plan -> plan card (confirm)', plan?.plan?.planId && plan.chips?.length >= 5, plan?.chips?.map((c) => c.value).join(' | ').slice(0, 100))
  check('reward clamped to voucherNorms.maxValue', plan?.plan?.reward?.value === 15, `value=${plan?.plan?.reward?.value}`)

  const started = Date.now()
  t = await chat(sessionId, { type: 'card', answer: { cardId: plan.cardId, kind: 'plan', value: 'approve' } })
  const progress = t.cards.filter((c) => c.kind === 'progress')
  const preview = t.data('preview').at(-1)
  const pub = t.card('decision')
  check('approve -> submit_game_plan -> job progress + preview + publish card (same turn)',
    progress.length >= 1 && progress[0].cardId.startsWith('build_job') && preview?.id && pub?.action === 'publish',
    `${progress.length} progress, ${Date.now() - started}ms`)

  t = await chat(sessionId, { type: 'card', answer: { cardId: pub.cardId, kind: 'decision', value: 'confirm' } })
  const published = t.data('published').at(-1)
  check('publish -> published', published?.packageId === preview?.id, t.text.slice(0, 70))

  const feed1 = await (await api('/api/feed')).json()
  const engine = (await (await api('/api/demo/status')).json()).chatEngine
  check('session ran on harness engine', engine === 'harness' && Boolean(published?.packageId), published?.packageId)

  check('new package tops /api/feed', feed1.items[0]?.pkg.id === published?.packageId && !feed1.items[0]?.seed,
    `${feed1.items.length} items, remaining=${feed1.items[0]?.rewardRemaining}`)

  // ---- buyer play ----
  const play = await (await api('/api/play', { method: 'POST', body: JSON.stringify({ packageId: published.packageId }) })).json()
  check('POST /api/play', play.playId && typeof play.seed === 'number', play.playId)

  const ev = await (await api(`/api/play/${play.playId}/events`, { method: 'POST', body: JSON.stringify({ events: [{ type: 'started' }] }) })).json()
  check('POST /api/play/[playId]/events', Array.isArray(ev.hints))

  const ended = { outcome: 'completed', score: 88, metrics: { stopValue: 742, targetValue: 750, errorPct: 1 }, inputs: [{ t: 7900, kind: 'tap' }], durationMs: 8000 }
  const verdict = await (await api('/api/complete', { method: 'POST', body: JSON.stringify({ playId: play.playId, ended }) })).json()
  check('POST /api/complete -> win + voucher', verdict.verifiedOutcome === 'win' && verdict.reward?.status === 'issued',
    `${verdict.verifiedOutcome} ${verdict.reward?.voucherCode ?? ''}`)

  const again = await (await api('/api/complete', { method: 'POST', body: JSON.stringify({ playId: play.playId, ended }) })).json()
  check('replayed playId rejected', again.rejectReason === 'play_used')

  const vouchers = await (await api(`/api/vouchers?productId=${productId}`)).json()
  check('GET /api/vouchers shows voucher', vouchers.vouchers?.some((v) => v.code === verdict.reward?.voucherCode),
    vouchers.vouchers?.map((v) => `${v.code} ${v.label}`).join(', '))

  const failed = results.filter((r) => !r.ok)
  console.log(`\n${results.length - failed.length}/${results.length} passed${failed.length ? `; failed: ${failed.map((f) => f.name).join('; ')}` : ''}`)
  process.exit(failed.length ? 1 : 0)
}

main().catch((e) => {
  console.error('FAIL  smoke aborted:', e.message)
  process.exit(1)
})
