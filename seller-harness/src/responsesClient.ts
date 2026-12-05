import { callOpenAI, DEFAULT_RESPONSE_MODEL, HttpError } from './openai.js'
import { paramRules, preset, validParams } from './templates.js'
import type { Creative, Difficulty, GameTemplate, ProductItem } from './types.js'

const object = (properties: Record<string, unknown>) => ({
  type: 'object', properties, required: Object.keys(properties), additionalProperties: false,
})
const string = { type: 'string' }
export const nonempty = (x: unknown): x is string => typeof x === 'string' && !!x.trim()
export const validTheme = (t: Creative['theme']) => t && typeof t.accentColor === 'string' && /^#[\da-f]{6}$/i.test(t.accentColor) && nonempty(t.mood)
export function validCreative(c: Creative, product: ProductItem, template: GameTemplate) {
  return c && nonempty(c.editablePrompt) && nonempty(c.rationale) && nonempty(c.cueText) &&
    c.cueText.trim().split(/\s+/).length <= 6 && product.productFeatures.includes(c.productHighlight) &&
    validTheme(c.theme) && validParams(template, c.templateParams) && Array.isArray(c.acceptanceChecks) &&
    c.acceptanceChecks.length >= 3 && c.acceptanceChecks.length <= 5 && c.acceptanceChecks.every(nonempty)
}

export async function createCreative(product: ProductItem, sellerGoal: string, prompt: string,
  template: GameTemplate, difficulty: Difficulty, durationSeconds: number, question?: string, previous?: Creative & { durationSeconds: number }) {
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
    return c
  }
  const schema = object({ editablePrompt: string, rationale: string, cueText: string,
    productHighlight: { type: 'string', enum: product.productFeatures },
    theme: object({ accentColor: string, mood: string }), templateParams: object(paramRules[template]),
    acceptanceChecks: { type: 'array', items: string },
    ...(question ? { clarifyingQuestion: string } : {}) })
  const data = await callOpenAI('responses', { model: process.env.OPENAI_RESPONSE_MODEL || DEFAULT_RESPONSE_MODEL,
    instructions: 'Design a one-finger game within the locked template, difficulty and duration. Use only supplied product facts. Omit commercial terms, price, rewards and links from creative copy. Write a 1–2 sentence editable prompt, a cue of at most six words, one rationale sentence, a six-digit hex accentColor, and 3–5 concrete engine acceptance checks. Apply the latest seller edit. Preserve the previous prompt and creative settings wherever compatible with that edit and the locked configuration.',
    input: JSON.stringify({ product, sellerGoal, prompt, template, difficulty, durationSeconds, previous, question }),
    text: { format: { type: 'json_schema', name: 'game_creative', strict: true, schema } } })
  const part = data.output?.flatMap((item: { content?: unknown[] }) => item.content ?? [])
    .find((item: { type: string }) => item.type === 'output_text')
  if (data.status !== 'completed' || !part) throw new HttpError(502, 'Creative generation was refused or incomplete.')
  let creative: Creative
  try { creative = JSON.parse(part.text) } catch { throw new HttpError(502, 'Invalid creative JSON.') }
  if (!validCreative(creative, product, template)) throw new HttpError(502, 'Generated content failed creative validation.')
  return creative
}
