import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { createHarnessServer } from '../src/server.js'
import { SellerHarness } from '../src/harness.js'
import { interpretAnswers } from '../src/decisionsClient.js'
import { callOpenAI, HttpError } from '../src/openai.js'
import { normalizeReward, validate } from '../src/validator.js'
import { sampleProducts } from '../src/sampleProducts.js'
import type { Answer, GameTemplate, Overrides } from '../src/types.js'

process.env.MOCK_OPENAI = 'true'
const bottle = { productId: 'bottle-001', sellerGoal: 'Show the bottle capacity' }
const reward = { type: 'voucher' as const, value: 5, quantity: 100, minScoreToWin: 75 }

test('HTTP seller journey validates three steps and publishes exactly one RM500 campaign', async t => {
  const server = createHarnessServer().listen(0, '127.0.0.1')
  t.after(() => new Promise<void>(resolve => server.close(() => resolve())))
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + (server.address() as AddressInfo).port
  async function post(action: string, payload: object, status = 200) {
    const res = await fetch(url + '/api/seller/' + action, { method: 'POST', body: JSON.stringify(payload) })
    const data = await res.json()
    assert.equal(res.status, status, JSON.stringify(data))
    return data
  }
  const products = await (await fetch(url + '/api/products')).json()
  assert.equal(products.length, 3)
  assert.deepEqual(products.map((p: { priceFormatted: string }) => p.priceFormatted), ['RM30.00', 'RM45.00', 'RM35.00'])
  assert.equal(products[0].shopBadge, 'In my shop')
  for (const goal of [' ', 'a'.repeat(201)]) {
    const invalid = await post('suggest', { ...bottle, sellerGoal: goal }, 400)
    assert.match(invalid.error, /sellerGoal/)
  }
  await post('suggest', { ...bottle, sellerGoal: 'Show the capacity'.padEnd(200, '.') })
  assert.equal((await fetch(url + '/health')).headers.get('access-control-allow-origin'), '*')
  const suggestion = await post('suggest', bottle)
  const { sessionId, draft } = suggestion
  assert.equal(suggestion.assistantIntro, 'Here is a game idea for you:')
  assert.equal(suggestion.editablePrompt, draft.editablePrompt)
  assert.deepEqual(suggestion.recommendedTemplate, { id: 'perfect-fill', title: 'Perfect Fill',
    description: 'A simple timing challenge to showcase capacity.', previewBadge: '750ml' })
  assert.equal(draft.gameTemplate, 'perfect-fill')
  const refined = await post('refine', { sessionId, message: 'Use a calm ocean theme.' })
  assert.equal(refined.draft.gameConfig.theme.mood, 'calm')
  const result = await post('generate', { sessionId, durationSeconds: 20, difficulty: 'medium', productId: 'bottle-001', reward })
  assert.equal(result.gamePackage.gameConfig.durationLabel, '20 seconds')
  assert.equal(result.gamePackage.gameConfig.cueText, 'Tap to stop!')
  assert.equal(result.gamePackage.gameConfig.templateParams.targetLabel, '750ml')
  assert.equal(result.gamePackage.reward.displayLabel, 'RM5 off voucher')
  assert.deepEqual(result.generationSteps.map((step: { id: string }) => step.id), ['configure_template', 'apply_product_assets', 'test_gameplay'])
  assert.deepEqual(result.generationSteps.map((s: { status: string }) => s.status), ['passed', 'passed', 'passed'])
  assert.equal(result.gamePackage.gameConfig.templateParams.targetValue, 750)
  assert.equal(result.gamePackage.status, 'validated')
  const approval = { sessionId, packageId: result.gamePackage.id }
  await post('publish', { ...approval, packageId: draft.id }, 409)
  const published = await post('publish', approval)
  await post('publish', approval)
  assert.equal(published.approvedBySeller, true)
  assert.equal(published.reward.maxSubsidy, 500)
  assert.deepEqual(await (await fetch(url + '/api/feed')).json(), [published])
  await post('refine', { sessionId, editedPrompt: 'Tap at the line.' })
  await post('publish', approval, 409)
  const target = await post('refine', { sessionId, message: 'Make it harder and aim for 500 ml in 15 seconds.' })
  assert.equal(target.sessionId, sessionId)
  assert.equal(target.recommendedTemplate.previewBadge, '500ml')
  assert.match(target.editablePrompt, /500ml/)
  assert.equal(target.draft.gameConfig.difficulty, 'hard')
  assert.equal(target.draft.gameConfig.durationLabel, '15 seconds')
  const switched = await post('refine', { sessionId, message: 'Switch to Case Match' })
  assert.equal(switched.recommendedTemplate.title, 'Case Match')
  const changed = await post('generate', { sessionId, productId: 'cap-001', reward: { type: 'none' } })
  for (const field of ['price', 'productName', 'currency', 'imageUrl', 'productFeatures', 'storefrontUrl'])
    assert.deepEqual(changed.gamePackage[field], products[1][field])
  assert.equal(changed.gamePackage.reward.displayLabel, 'No reward')
  assert.equal(changed.gamePackage.reward.maxSubsidy, 0)
  const edit = await post('refine', { sessionId, message: 'Use an ocean theme.' })
  assert.equal(edit.draft.productId, 'cap-001')
  assert.equal(edit.draft.reward.type, 'none')
  await post('generate', { sessionId, productId: 'missing' }, 400)
})

test('impossible requests stay blocked even with a manual template override', async () => {
  const h = new SellerHarness()
  const s = await h.suggest({ ...bottle, userPrompt: 'multiplayer 3D battle royale' })
  assert.ok(s.requiresManualTemplatePick && s.clarifyingQuestion)
  const r = await h.generate({ sessionId: s.sessionId, overrides: { gameTemplate: 'perfect-fill' } })
  assert.equal(r.valid, false)
  assert.throws(() => h.publish({ sessionId: s.sessionId, packageId: s.draft.id }))
  assert.deepEqual(h.feed(), [])
})

test('validator rejects unsupported durations and bad inputs and restores authoritative terms', async () => {
  const h = new SellerHarness()
  const { sessionId, draft } = await h.suggest(bottle)
  for (const overrides of [
    { gameTemplate: 'multiplayer' as GameTemplate }, { reward: { ...reward, value: -1 } },
    { reward: { ...reward, value: 0 } }, { templateParams: { fingers: 2 } },
  ] satisfies Overrides[]) assert.equal((await h.generate({ sessionId, overrides })).valid, false)
  await assert.rejects(h.generate({ sessionId, overrides: { price: 1 } as Overrides }))
  assert.equal((await h.generate({ sessionId, overrides: { durationSeconds: 300 } })).valid, false)
  const ok = await h.generate({ sessionId, overrides: { durationSeconds: 30, reward } })
  assert.equal(ok.gamePackage?.gameConfig.durationSeconds, 30)
  const sellerReward = ok.gamePackage!.reward
  const altered = { ...draft, price: 1, currency: 'USD', storefrontUrl: 'https://example.net', productFeatures: ['invented'],
    reward: { ...sellerReward, value: 1000 } }
  const checked = validate(altered, sampleProducts[0], sellerReward)
  assert.equal(checked.gamePackage?.price, 30)
  assert.equal(checked.gamePackage.currency, 'MYR')
  assert.equal(checked.gamePackage.storefrontUrl, sampleProducts[0].storefrontUrl)
  assert.deepEqual(checked.gamePackage.productFeatures, sampleProducts[0].productFeatures)
  assert.deepEqual(checked.gamePackage.reward, sellerReward)
  assert.equal(normalizeReward({ ...sellerReward, value: 0.1, quantity: 3 })?.maxSubsidy, 0.3)
  assert.equal(validate(draft, { ...sampleProducts[0], productName: '' }, sellerReward).valid, false)
})

test('wire clients send six questions, lock creative schema and fail closed on uncertain answers', async t => {
  const mock = new SellerHarness()
  const { decisionTrace } = await mock.suggest(bottle)
  t.mock.method(globalThis, 'fetch', async (url: string, init: { body: string }) => {
    const body = JSON.parse(init.body)
    if (String(url).endsWith('/decisions')) {
      assert.equal(body.questions.length, 6)
      assert.equal(body.model, 'gpt-6-luna')
      return Response.json({ answers })
    }
    assert.equal(body.text.format.strict, true)
    if (body.text.format.name === 'seller_guidance') {
      return Response.json({ status: 'completed', output: [{ content: [{ type: 'output_text', text: JSON.stringify({ assistantReply: 'Please pick one of the supported one-finger templates for your bottle.', suggestedReplies: ['Try Perfect Fill'] }) }] }] })
    }
    assert.deepEqual(Object.keys(body.text.format.schema.properties.templateParams.properties), ['targetValue', 'targetUnit', 'tolerancePct'])
    return Response.json({ status: 'completed', output: [{ content: [{ type: 'output_text', text: JSON.stringify(creative) }] }] })
  })
  const { draft } = await mock.suggest(bottle)
  const { targetLabel, ...templateParams } = draft.gameConfig!.templateParams
  const creative = { ...draft.gameConfig, templateParams, editablePrompt: draft.editablePrompt, rationale: draft.rationale, acceptanceChecks: draft.acceptanceChecks,
    price: 1, reward: reward, currency: 'USD' }
  let answers = decisionTrace.answers
  const oldKey = process.env.OPENAI_API_KEY
  process.env.OPENAI_API_KEY = 'local-test'
  process.env.MOCK_OPENAI = 'false'
  t.after(() => {
    process.env.MOCK_OPENAI = 'true'
    if (oldKey === undefined) delete process.env.OPENAI_API_KEY
    else process.env.OPENAI_API_KEY = oldKey
  })
  const h = new SellerHarness()
  const ok = await h.suggest(bottle)
  assert.equal(ok.draft.price, 30)
  assert.equal(ok.draft.reward.type, 'none')
  for (const answer of [
    { type: 'refusal' }, { type: 'choice', confidence: 0.64, choice: 'perfect-fill' }, { type: 'choice', confidence: 1, choice: 'other' },
  ] satisfies Partial<Answer>[]) {
    answers = decisionTrace.answers.map(a => a.name === 'game_template' ? { name: a.name, ...answer } : a)
    const s = await h.suggest(bottle)
    assert.ok(s.requiresManualTemplatePick && s.clarifyingQuestion)
    assert.equal(s.draft.gameTemplate, null)
    assert.equal((await h.generate({ sessionId: s.sessionId })).valid, false)
    assert.equal((await h.generate({ sessionId: s.sessionId, overrides: { gameTemplate: 'perfect-fill' } })).valid, true)
  }
  assert.equal(interpretAnswers([]).policySafe, false)
})

test('all three templates validate and incompatible parameter overrides fail', async () => {
  const h = new SellerHarness()
  for (const product of sampleProducts) {
    const { sessionId } = await h.suggest({ product, sellerGoal: 'Highlight the first feature' })
    assert.equal((await h.generate({ sessionId })).valid, true)
    assert.equal((await h.generate({ sessionId, overrides: { templateParams: { unknown: true } } })).valid, false)
  }
})

test('a theme refinement preserves the chosen preview mechanic, settings, prompt and voucher', async () => {
  const h = new SellerHarness()
  const { sessionId } = await h.suggest(bottle)
  const prompt = 'Tap to toss when the target lines up.'
  const result = await h.generate({ sessionId, overrides: {
    gameTemplate: 'cap-toss', durationSeconds: 30, difficulty: 'hard', templateParams: { rounds: 7 },
    editablePrompt: prompt, reward,
  } })
  assert.ok(result.valid)
  const { draft } = await h.refine({ sessionId, message: 'Use a calm ocean theme.' })
  assert.equal(draft.gameTemplate, 'cap-toss')
  assert.equal(draft.gameConfig?.durationSeconds, 30)
  assert.equal(draft.gameConfig.difficulty, 'hard')
  assert.equal(draft.gameConfig.templateParams.rounds, 7)
  assert.equal(draft.gameConfig.theme.mood, 'calm')
  assert.equal(draft.editablePrompt, prompt)
  assert.deepEqual(draft.reward, result.gamePackage?.reward)
  const changed = await h.refine({ sessionId, message: 'Make it easy and 15 seconds.' })
  assert.equal(changed.draft.gameConfig?.durationSeconds, 15)
  assert.equal(changed.draft.gameConfig.difficulty, 'easy')
})

test('callOpenAI surfaces concise API error details without leaking the key', async t => {
  const oldKey = process.env.OPENAI_API_KEY
  process.env.OPENAI_API_KEY = 'sk-secret-do-not-leak'
  t.after(() => {
    if (oldKey === undefined) delete process.env.OPENAI_API_KEY
    else process.env.OPENAI_API_KEY = oldKey
  })
  t.mock.method(globalThis, 'fetch', async () =>
    new Response(JSON.stringify({ error: { message: 'Model gpt-6.1-terra not enabled for key sk-secret-do-not-leak' } }), { status: 403 }))
  await assert.rejects(
    () => callOpenAI('responses', { model: 'gpt-6.1-terra' }),
    (err: unknown) => err instanceof HttpError && err.status === 502 && /Model gpt-6\.1-terra not enabled/.test(err.message) && !err.message.includes('sk-secret-do-not-leak'),
  )
})

test('health endpoint exposes runtime mode and configured model names', async t => {
  const server = createHarnessServer().listen(0, '127.0.0.1')
  t.after(() => new Promise<void>(resolve => server.close(() => resolve())))
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + (server.address() as AddressInfo).port
  const health = await (await fetch(url + '/health')).json()
  assert.equal(health.ok, true)
  assert.equal(health.mode, 'mock')
  assert.equal(health.decisionModel, 'gpt-6-luna')
  assert.equal(health.responseModel, 'gpt-6.1-terra')
  assert.equal(typeof health.hasApiKey, 'boolean')
})

async function startTestServer(t: { after: (fn: () => unknown) => void }) {
  const server = createHarnessServer().listen(0, '127.0.0.1')
  t.after(() => new Promise<void>(resolve => server.close(() => resolve())))
  await once(server, 'listening')
  return 'http://127.0.0.1:' + (server.address() as AddressInfo).port
}

test('studio testing UI routes serve HTML, CSS, and JS assets', async t => {
  const url = await startTestServer(t)
  for (const [path, mime, marker] of [
    ['/', 'text/html', 'Seller Game Studio'],
    ['/studio', 'text/html', 'Seller Game Studio'],
    ['/studio.css', 'text/css', '.phone-shell'],
    ['/studio.js', 'text/javascript', '/api/seller/suggest'],
  ] as const) {
    const res = await fetch(url + path)
    assert.equal(res.status, 200, path)
    assert.match(res.headers.get('content-type') ?? '', new RegExp(mime))
    assert.match(await res.text(), new RegExp(marker))
  }
})

test('interpretAnswers accepts calibrated low-confidence defaults while keeping game_template fail-closed', () => {
  const predicates: Answer[] = [
    { type: 'predicate', name: 'policy_safe', probability: 1 },
    { type: 'predicate', name: 'fits_template', probability: 0.91 },
    { type: 'predicate', name: 'needs_clarification', probability: 0.06 },
  ]
  const trace = interpretAnswers([
    ...predicates,
    { type: 'choice', name: 'game_template', choice: 'perfect-fill', confidence: 0.77 },
    { type: 'choice', name: 'difficulty', choice: 'easy', confidence: 0.58 },
    { type: 'choice', name: 'duration_seconds', choice: '30', confidence: 0.53 },
  ])
  assert.equal(trace.gameTemplate, 'perfect-fill')
  assert.equal(trace.difficulty, 'easy')
  assert.equal(trace.durationSeconds, 30)
  assert.equal(trace.requiresManualTemplatePick, false)

  const lowTemplate = interpretAnswers([
    ...predicates,
    { type: 'choice', name: 'game_template', choice: 'perfect-fill', confidence: 0.64 },
    { type: 'choice', name: 'difficulty', choice: 'easy', confidence: 0.9 },
    { type: 'choice', name: 'duration_seconds', choice: '20', confidence: 0.9 },
  ])
  assert.equal(lowTemplate.gameTemplate, null)
  assert.equal(lowTemplate.requiresManualTemplatePick, true)
})

test('POST /api/feed/:id/complete is retired with 410 and leaves feed stock untouched', async t => {
  const server = createHarnessServer().listen(0, '127.0.0.1')
  t.after(() => new Promise<void>(resolve => server.close(() => resolve())))
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + (server.address() as AddressInfo).port
  const post = (p: string, b: unknown) => fetch(url + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) })
  const { sessionId } = await (await post('/api/seller/suggest', { productId: 'bottle-001', sellerGoal: 'Show the 750ml bottle.' })).json()
  const { gamePackage } = await (await post('/api/seller/generate', { sessionId, reward: { type: 'voucher', value: 5, quantity: 100, minScoreToWin: 80 } })).json()
  await post('/api/seller/publish', { sessionId, packageId: gamePackage.id })

  const res = await post('/api/feed/' + gamePackage.id + '/complete', { playerId: 'buyer-1', score: 92 })
  assert.equal(res.status, 410)
  assert.deepEqual(await res.json(), { error: 'Vouchers are issued by app /api/complete' })

  const unknown = await post('/api/feed/does-not-exist/complete', { playerId: 'buyer-1', score: 92 })
  assert.equal(unknown.status, 410)

  const feed = await (await fetch(url + '/api/feed')).json()
  assert.equal(feed[0].remainingQuantity, 100)
})

test('POST /api/seller/discover generates product-specific questions for custom listings', async t => {
  const url = await startTestServer(t)
  const customProduct = {
    productId: 'matcha-001',
    productName: 'Ceremonial Matcha Whisk Set',
    imageUrl: 'https://example.com/images/matcha.jpg',
    productFeatures: ['80-prong bamboo whisk', 'Stone-ground Uji matcha'],
    price: 68,
    currency: 'MYR',
    storefrontUrl: 'https://example.com/products/matcha-001',
  }
  const res = await fetch(url + '/api/seller/discover', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ product: customProduct }),
  })
  assert.equal(res.status, 200)
  const plan = await res.json()
  assert.match(plan.greeting, /Matcha Whisk Set/)
  assert.equal(plan.questions.length, 2)
  assert.ok(plan.questions.every((q: { options: string[] }) => q.options.length >= 2))
  assert.ok(plan.quickPrompts.length >= 2)
})

test('sellerProfile personalises copy, sizes the default voucher within norms, and is ignored when malformed', async () => {
  const h = new SellerHarness()
  const sellerProfile = { shopName: 'HydroMei Official Store', audience: 'students', unknown: true,
    voucherNorms: { typicalValue: 20, maxValue: 15, typicalQuantity: 100, currency: 'MYR' } }
  const plan = await h.discover({ productId: 'bottle-001', sellerProfile })
  assert.match(plan.greeting, /^Hi HydroMei Official Store!/)
  const s = await h.suggest({ ...bottle, sellerProfile })
  assert.equal(s.assistantIntro, 'Here is a game idea for HydroMei Official Store:')
  assert.equal(s.draft.reward.type, 'voucher')
  assert.equal(s.draft.reward.value, 15)
  assert.equal(s.draft.reward.quantity, 100)
  const refined = await h.refine({ sessionId: s.sessionId, message: 'Make it 15s and easy' })
  assert.equal(refined.assistantIntro, 'Here is a game idea for HydroMei Official Store:')
  const bad = await h.suggest({ ...bottle, sellerProfile: 'nope' as never })
  assert.equal(bad.assistantIntro, 'Here is a game idea for you:')
  assert.equal(bad.draft.reward.type, 'none')
})
