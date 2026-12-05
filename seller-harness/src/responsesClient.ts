import { callOpenAI, DEFAULT_RESPONSE_MODEL, HttpError } from './openai.js'
import { paramRules, preset, validParams } from './templates.js'
import type { Creative, DecisionTrace, Difficulty, DiscoveryPlan, GameTemplate, ProductItem, SellerProfile } from './types.js'

const object = (properties: Record<string, unknown>) => ({
  type: 'object', properties, required: Object.keys(properties), additionalProperties: false,
})
const string = { type: 'string' }
export const nonempty = (x: unknown): x is string => typeof x === 'string' && !!x.trim()
export const validTheme = (t: Creative['theme']) => t && typeof t.accentColor === 'string' && /^[#][\da-f]{6}$/i.test(t.accentColor) && nonempty(t.mood)
export function validCreative(c: Creative, product: ProductItem, template: GameTemplate) {
  return c && nonempty(c.editablePrompt) && nonempty(c.rationale) && nonempty(c.cueText) &&
    c.cueText.trim().split(/\s+/).length <= 6 && product.productFeatures.includes(c.productHighlight) &&
    validTheme(c.theme) && validParams(template, c.templateParams) && Array.isArray(c.acceptanceChecks) &&
    c.acceptanceChecks.length >= 3 && c.acceptanceChecks.length <= 5 && c.acceptanceChecks.every(nonempty)
}

async function callResponsesJson<T>(name: string, instructions: string, input: object, schema: object): Promise<T> {
  const data = await callOpenAI('responses', {
    model: process.env.OPENAI_RESPONSE_MODEL || DEFAULT_RESPONSE_MODEL,
    instructions,
    input: JSON.stringify(input),
    text: { format: { type: 'json_schema', name, strict: true, schema } },
  })
  const part = data.output?.flatMap((item: { content?: unknown[] }) => item.content ?? [])
    .find((item: { type: string }) => item.type === 'output_text')
  if (data.status !== 'completed' || !part) throw new HttpError(502, 'AI response was refused or incomplete.')
  try { return JSON.parse(part.text) as T } catch { throw new HttpError(502, 'Invalid structured AI JSON.') }
}

function cleanStringList(items: unknown, max: number): string[] {
  if (!Array.isArray(items)) return []
  return items.filter(nonempty).map(s => s.trim()).slice(0, max)
}

// Seller context for live prompts: tone and audience only. Product facts come solely from the server-side product record.
function sellerContext(profile?: SellerProfile) {
  if (!profile) return undefined
  const { shopName, ownerName, audience, pastCampaigns } = profile
  return shopName || audience || pastCampaigns ? { shopName, ownerName, audience, pastCampaigns } : undefined
}
const SELLER_RULE = ' If seller context is supplied, greet the seller by ownerName (else the shop by shopName) and tailor tone to its audience and past campaigns; it is never a source of product facts.'

export async function discoverProduct(product: ProductItem, profile?: SellerProfile): Promise<DiscoveryPlan> {
  if (process.env.MOCK_OPENAI === 'true') {
    const lead = product.productFeatures[0] ?? product.productName
    const second = product.productFeatures[1] ?? 'daily use'
    return {
      greeting: `${profile?.ownerName || profile?.shopName ? `Hi ${profile.ownerName || profile.shopName}! ` : ''}Let's design a quick playable game for ${product.productName} highlighting ${lead}.`,
      questions: [
        { id: 'angle', question: `Which ${product.productName} highlight should shoppers feel first?`, options: [lead, second, 'Speed & value'] },
        { id: 'vibe', question: `What energy fits your ${product.productName} shoppers best?`, options: ['Playful & bright', 'Calm & minimal', 'Fast 15s challenge'] },
      ],
      quickPrompts: [`Highlight ${lead} in 15s`, `Calm theme for ${product.productName}`, 'Make it harder with 30s timer'],
    }
  }
  const schema = object({
    greeting: string,
    questions: { type: 'array', items: object({ id: string, question: string, options: { type: 'array', items: string } }) },
    quickPrompts: { type: 'array', items: string },
  })
  const plan = await callResponsesJson<DiscoveryPlan>(
    'product_discovery',
    'You are Seller Game Studio AI helping a merchant design a 15-30s one-finger tap playable mini-game. Given the product facts, write: (1) a warm 1-sentence greeting naming the product and one real feature (never mention price, vouchers or links), (2) exactly 2 short product-specific discovery questions tailored to this product: Q1 asks which real feature or shopper moment to spotlight, Q2 asks the target shopper vibe or pace (do NOT invent multi-finger or drawing gestures; keep options aligned with quick one-finger tap play), each with 3-4 concise tappable option labels (max 5 words per option), and (3) 3 short chat refinement prompt ideas tailored to this product (max 7 words each).' + SELLER_RULE,
    { product: { productName: product.productName, productFeatures: product.productFeatures }, seller: sellerContext(profile) },
    schema,
  )
  const validQuestions = (plan.questions ?? [])
    .filter(q => q && nonempty(q.id) && nonempty(q.question) && Array.isArray(q.options))
    .map(q => ({ id: q.id.trim(), question: q.question.trim(), options: cleanStringList(q.options, 4) }))
    .filter(q => q.options.length >= 2)
    .slice(0, 2)
  if (!nonempty(plan.greeting) || validQuestions.length === 0) throw new HttpError(502, 'Invalid discovery plan.')
  return { greeting: plan.greeting.trim(), questions: validQuestions, quickPrompts: cleanStringList(plan.quickPrompts, 4) }
}

export async function createGuidance(product: ProductItem, sellerGoal: string, prompt: string, trace: DecisionTrace, problems: string[], profile?: SellerProfile) {
  const fallback = problems.join(' ')
  if (process.env.MOCK_OPENAI === 'true') {
    return {
      assistantReply: fallback,
      suggestedReplies: [`15s one-finger game for ${product.productName}`, 'Try Perfect Fill', 'Try Cap Toss'],
    }
  }
  const schema = object({ assistantReply: string, suggestedReplies: { type: 'array', items: string } })
  const guidance = await callResponsesJson<{ assistantReply: string; suggestedReplies: string[] }>(
    'seller_guidance',
    'You are Seller Game Studio AI. The safety/routing gate flagged the seller request (policy block, unsupported mechanic, ambiguity, or low template confidence). Write a concise, helpful 1-2 sentence reply addressing what the seller asked for this specific product, explaining why it cannot run as-is, and proposing a safe 15-30s one-finger alternative using only supplied product facts (no price/vouchers/links). Also provide 2-3 short tappable recovery prompts (max 7 words each).' + SELLER_RULE,
    { product: { productName: product.productName, productFeatures: product.productFeatures }, seller: sellerContext(profile), sellerGoal, prompt, gateReasons: problems, decision: { policySafe: trace.policySafe, fitsTemplate: trace.fitsTemplate, needsClarification: trace.needsClarification, requiresManualTemplatePick: trace.requiresManualTemplatePick } },
    schema,
  )
  return {
    assistantReply: nonempty(guidance.assistantReply) ? guidance.assistantReply.trim() : fallback,
    suggestedReplies: cleanStringList(guidance.suggestedReplies, 3),
  }
}

export async function createCreative(product: ProductItem, sellerGoal: string, prompt: string,
  template: GameTemplate, difficulty: Difficulty, durationSeconds: number, question?: string, previous?: Creative & { durationSeconds: number }, profile?: SellerProfile) {
  if (process.env.MOCK_OPENAI === 'true') {
    const c = preset(product, template, durationSeconds)
    if (previous) {
      c.theme = { ...previous.theme }
      c.templateParams = { ...previous.templateParams }
      c.productHighlight = previous.productHighlight
      c.acceptanceChecks = [...previous.acceptanceChecks]
      if (previous.durationSeconds === durationSeconds) c.editablePrompt = previous.editablePrompt
    }
    delete c.templateParams.targetLabel
    const target = prompt.match(/(\d+(?:\.\d+)?)\s*(ml|litres?|liters?|l\b|%)/i)
    if (template === 'perfect-fill' && target) {
      const unit = target[2].toLowerCase()
      c.templateParams.targetValue = Number(target[1])
      c.templateParams.targetUnit = unit === 'ml' || unit === '%' ? unit : 'L'
    }
    if (template === 'perfect-fill' && (target || (previous && previous.durationSeconds !== durationSeconds))) {
      const action = 'Tap to stop the water at ' + c.templateParams.targetValue + c.templateParams.targetUnit + '.'
      c.editablePrompt = 'Create a ' + durationSeconds + '-second timing game. ' + action
      c.acceptanceChecks[1] = action
    }
    if (/calm|ocean/i.test(prompt)) c.theme = { accentColor: '#227788', mood: 'calm' }
    c.suggestedReplies = ['Make it 15s and easy', 'Give it a calm ocean theme', 'Try harder difficulty']
    return c
  }
  const schema = object({ editablePrompt: string, rationale: string, cueText: string,
    productHighlight: { type: 'string', enum: product.productFeatures },
    theme: object({ accentColor: string, mood: string }), templateParams: object(paramRules[template]),
    acceptanceChecks: { type: 'array', items: string },
    suggestedReplies: { type: 'array', items: string },
    ...(question ? { clarifyingQuestion: string } : {}) })
  const creative = await callResponsesJson<Creative>(
    'game_creative',
    'Design a one-finger game within the locked template, difficulty and duration. Use only supplied product facts. Omit commercial terms, price, rewards and links from creative copy. Write a 1–2 sentence editable prompt, a cue of at most six words, one rationale sentence, a six-digit hex accentColor, 3–5 concrete engine acceptance checks, and 2–3 short tappable next-step refinement suggestions tailored to this product (max 7 words each). Apply the latest seller edit. Preserve the previous prompt and creative settings wherever compatible with that edit and the locked configuration.' + SELLER_RULE,
    { product, seller: sellerContext(profile), sellerGoal, prompt, template, difficulty, durationSeconds, previous, question },
    schema,
  )
  creative.suggestedReplies = cleanStringList(creative.suggestedReplies, 3)
  if (!validCreative(creative, product, template)) throw new HttpError(502, 'Generated content failed creative validation.')
  return creative
}
