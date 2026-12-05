#!/usr/bin/env node
// Smoke test for the server core against a running app: node scripts/smoke-api.mjs http://localhost:3000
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
    card: (kind) => [...cards].reverse().find((c) => c.kind === kind),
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
  check('GET /api/demo/status', status.chatEngine && typeof status.packages === 'number',
    `chat=${status.chatEngine} active=${status.activeChatEngine} fallback=${status.chatFallback} packages=${status.packages}`)
  // The mock engine streams 3 progress steps on generate; the harness streams at least 1.
  const minProgress = status.activeChatEngine === 'mock' ? 3 : 1

  // ---- studio session (vague goal -> survey first) ----
  const sessionId = `smoke_${Date.now()}`
  const productId = products[0].productId
  let t = await chat(sessionId, { type: 'start', productId, sellerGoal: 'sell more' })
  const survey = t.card('survey')
  check('chat start -> survey', t.finished && survey, t.text.slice(0, 60))

  t = await chat(sessionId, { type: 'card', answer: { cardId: survey.cardId, kind: 'survey', values: [survey.options[0].value] } })
  const picker = t.card('template_picker')
  const rec = picker?.options.find((o) => o.recommended)
  check('survey -> template_picker', picker && rec, rec?.value)

  t = await chat(sessionId, { type: 'card', answer: { cardId: picker.cardId, kind: 'template_picker', value: rec.value } })
  const custom = t.card('customise')
  check('template -> customise + draft', custom && t.data('draft').length, `phase=${t.data('draft').at(-1)?.phase}`)

  t = await chat(sessionId, { type: 'text', text: 'make it harder' })
  check('free text -> ack + re-emit card', /hard/.test(t.text) && t.card('customise'), t.text.slice(0, 50))

  t = await chat(sessionId, {
    type: 'card',
    answer: { cardId: custom.cardId, kind: 'customise', values: { durationSeconds: 20, difficulty: 'easy', reward: { type: 'voucher', value: 5, quantity: 50, minScoreToWin: 60 } } },
  })
  const gen = t.card('decision')
  check('customise -> decision generate', gen?.action === 'generate', gen?.options.map((o) => o.label).join('/'))

  const started = Date.now()
  t = await chat(sessionId, { type: 'card', answer: { cardId: gen.cardId, kind: 'decision', value: 'confirm' } })
  const progress = t.cards.filter((c) => c.kind === 'progress')
  const preview = t.data('preview').at(-1)
  const pub = t.card('decision')
  check(`generate -> progress (>=${minProgress}) + preview + publish card`,
    progress.length >= minProgress && preview?.id && pub?.action === 'publish', `${progress.length} progress, ${Date.now() - started}ms`)

  t = await chat(sessionId, { type: 'card', answer: { cardId: pub.cardId, kind: 'decision', value: 'confirm' } })
  const published = t.data('published').at(-1)
  check('publish -> published', published?.packageId === preview?.id, t.text.slice(0, 70))

  const feed1 = await (await api('/api/feed')).json()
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

  // ---- tries + consolation (fresh buyer, seeded package with a voucher reward) ----
  cookie = ''
  const triesPkg = feed1.items.find((it) => it.pkg.reward?.type === 'voucher' && it.pkg.id !== published.packageId)?.pkg ?? feed1.items[0].pkg
  const lose = { outcome: 'timeout', score: 0, metrics: {}, inputs: [], durationMs: 4000 }
  let last = null
  for (let n = 1; n <= 3; n++) {
    const p = await api('/api/play', { method: 'POST', body: JSON.stringify({ packageId: triesPkg.id }) })
    const s = await p.json()
    last = await (await api('/api/complete', { method: 'POST', body: JSON.stringify({ playId: s.playId, ended: lose }) })).json()
    if (n === 1) check('miss -> tries + consolation on verdict',
      last.verifiedOutcome === 'lose' && last.tries?.used === 1 && last.tries?.left === 2 && last.consolation?.available === true,
      JSON.stringify({ tries: last.tries, consolation: last.consolation }))
  }
  check('3 misses -> tries.left 0, consolation still offered', last.tries?.left === 0 && last.consolation?.available === true, JSON.stringify(last.tries))
  const fourth = await api('/api/play', { method: 'POST', body: JSON.stringify({ packageId: triesPkg.id }) })
  const fourthBody = await fourth.json()
  check('4th POST /api/play -> 409 no_tries_left', fourth.status === 409 && fourthBody.error === 'no_tries_left', `${fourth.status} ${fourthBody.error}`)

  // Second buyer: one miss, then take the consolation.
  cookie = ''
  const p2 = await (await api('/api/play', { method: 'POST', body: JSON.stringify({ packageId: triesPkg.id }) })).json()
  await api('/api/complete', { method: 'POST', body: JSON.stringify({ playId: p2.playId, ended: lose }) })
  const cons = await api('/api/consolation', { method: 'POST', body: JSON.stringify({ packageId: triesPkg.id }) })
  const consBody = await cons.json()
  check('POST /api/consolation -> RM1 voucher', cons.ok && consBody.voucher?.value === 1, `${consBody.voucher?.code} ${consBody.voucher?.label}`)
  const v2 = await (await api(`/api/vouchers?productId=${triesPkg.productId}`)).json()
  check('consolation voucher in /api/vouchers', v2.vouchers?.some((v) => v.code === consBody.voucher?.code))
  const cons2 = await api('/api/consolation', { method: 'POST', body: JSON.stringify({ packageId: triesPkg.id }) })
  check('second consolation -> 409', cons2.status === 409, String(cons2.status))
  const p3 = await api('/api/play', { method: 'POST', body: JSON.stringify({ packageId: triesPkg.id }) })
  check('play after consolation -> 409', p3.status === 409, String(p3.status))

  // Third buyer: start plays without completing any. Each start holds a try, so the 4th start is refused.
  cookie = ''
  const starts = []
  for (let n = 1; n <= 4; n++) starts.push(await api('/api/play', { method: 'POST', body: JSON.stringify({ packageId: triesPkg.id }) }))
  const fourthOpen = await starts[3].json()
  check('4 plays started before completing any -> 4th is 409 no_tries_left',
    starts.slice(0, 3).every((r) => r.ok) && starts[3].status === 409 && fourthOpen.error === 'no_tries_left',
    starts.map((r) => r.status).join(','))

  const failed = results.filter((r) => !r.ok)
  console.log(`\n${results.length - failed.length}/${results.length} passed${failed.length ? `; failed: ${failed.map((f) => f.name).join('; ')}` : ''}`)
  process.exit(failed.length ? 1 : 0)
}

main().catch((e) => {
  console.error('FAIL  smoke aborted:', e.message)
  process.exit(1)
})
