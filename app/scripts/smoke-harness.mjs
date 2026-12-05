#!/usr/bin/env node
// Smoke test for the harness bridge: run the seller harness (MOCK_OPENAI=true PORT=3001 npm start) and the app with
// CHAT_ENGINE=harness, then: node scripts/smoke-harness.mjs http://localhost:3000
// Works with harnesses that have POST /api/seller/discover (discovery mcq cards first) and with older ones (5006c19,
// suggest-first: survey card first).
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

  // ---- studio session (vague goal -> survey first) ----
  const sessionId = `smoke_${Date.now()}`
  const productId = products[0].productId
  let t = await chat(sessionId, { type: 'start', productId, sellerGoal: 'sell more' })
  const discovery = t.card('mcq')
  const flavour = discovery ? 'discover' : 'suggest-first'
  console.log(`      harness flavour: ${flavour}`)
  if (discovery) {
    check('chat start -> greeting + discovery mcq', t.finished && t.text.length > 0 && discovery.options?.length >= 2 && discovery.allowOther,
      `${t.text.slice(0, 60)} | ${discovery.title}`)
  } else {
    check('chat start -> survey (harness clarifyingQuestion)', t.finished && t.card('survey') && !/not reachable/.test(t.text), t.text.slice(0, 80))
  }

  // Answer discovery questions (first one by option, later ones via "Other") and any survey until the template picker.
  let mcqs = 0
  for (let i = 0; i < 6 && !t.card('template_picker'); i++) {
    const q = t.card('mcq')
    const sv = t.card('survey')
    if (q) {
      const answer = mcqs === 0 ? { values: [q.options[0].value] } : { values: [], other: 'Quick and playful' }
      t = await chat(sessionId, { type: 'card', answer: { cardId: q.cardId, kind: 'mcq', ...answer } })
      mcqs++
    } else if (sv) {
      t = await chat(sessionId, { type: 'card', answer: { cardId: sv.cardId, kind: 'survey', values: [sv.options[0].value] } })
    } else break
  }
  const picker = t.card('template_picker')
  const rec = picker?.options.find((o) => o.recommended)
  check(discovery ? `discovery (${mcqs} mcq) -> template_picker` : 'survey -> template_picker', picker && rec, rec?.value)
  if (discovery) {
    check('suggest uses harness assistantReply (not scripted intro)', t.text && !/^Here is a game idea for you:/.test(t.text), t.text.slice(0, 70))
    const quick = t.quick()
    check('Quick replies card (non-blocking mcq)', quick?.options?.length > 0, quick?.options.map((o) => o.label).join(' / '))
  }

  t = await chat(sessionId, { type: 'card', answer: { cardId: picker.cardId, kind: 'template_picker', value: rec.value } })
  const custom = t.card('customise')
  check('template -> customise + draft', custom && t.data('draft').length, `phase=${t.data('draft').at(-1)?.phase}`)

  t = await chat(sessionId, { type: 'text', text: 'make it harder' })
  check('free text -> refine + re-emit card + draft', t.card('customise') && t.data('draft').length, t.text.slice(0, 70))

  const quick = t.quick()
  if (quick) {
    t = await chat(sessionId, { type: 'card', answer: { cardId: quick.cardId, kind: 'mcq', values: [quick.options[0].value] } })
    check('tap Quick reply -> refine + customise', t.card('customise') && t.data('draft').length, `${quick.options[0].value} -> ${t.text.slice(0, 50)}`)
  } else if (discovery) check('Quick replies after refine', false)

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
  check('generate -> progress + preview + publish card',
    progress.length >= 1 && preview?.id && pub?.action === 'publish', `${progress.length} progress, ${Date.now() - started}ms`)

  t = await chat(sessionId, { type: 'card', answer: { cardId: pub.cardId, kind: 'decision', value: 'confirm' } })
  const published = t.data('published').at(-1)
  check('publish -> published', published?.packageId === preview?.id, t.text.slice(0, 70))

  const feed1 = await (await api('/api/feed')).json()
  const engine = (await (await api('/api/demo/status')).json()).chatEngine
  check('session ran on harness engine', engine === 'harness' && /^[0-9a-f-]{36}$/.test(published?.packageId ?? ''), published?.packageId)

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
