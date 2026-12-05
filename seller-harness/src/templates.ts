import type { Creative, GameTemplate, ProductItem } from './types.js'

type Rule = { type: 'number' | 'integer'; minimum: number; maximum: number } | { type: 'string'; enum: string[] }
const integer = (minimum: number, maximum: number): Rule => ({ type: 'integer', minimum, maximum })
const number = (minimum: number, maximum: number): Rule => ({ type: 'number', minimum, maximum })
export const paramRules: Record<GameTemplate, Record<string, Rule>> = {
  'perfect-fill': { targetValue: number(0.01, 100000), targetUnit: { type: 'string', enum: ['ml', 'L', '%'] }, tolerancePct: number(1, 25) },
  'cap-toss': { targetSpeed: number(0.1, 10), rounds: integer(1, 10) },
  'case-match': { dropSpeed: number(0.1, 10), decoyCount: integer(1, 5) },
}
export function validParams(template: GameTemplate, params: unknown) {
  if (!params || typeof params !== 'object' || Array.isArray(params)) return false
  const rules = paramRules[template]
  return Object.keys(params).length === Object.keys(rules).length && Object.entries(rules).every(([key, rule]) => {
    const value: unknown = Reflect.get(params, key)
    if (rule.type === 'string') return typeof value === 'string' && rule.enum.includes(value)
    return typeof value === 'number' && value >= rule.minimum && value <= rule.maximum &&
      (rule.type !== 'integer' || Number.isInteger(value))
  })
}

export function preset(product: ProductItem, template: GameTemplate, seconds: number): Creative {
  const capacity = product.productFeatures.join(' ').match(/(\d+(?:\.\d+)?)\s*ml\b/i)
  const catalog: Record<GameTemplate, { cue: string; action: string; params: Creative["templateParams"] }> = {
    'perfect-fill': { cue: 'Tap at the fill line', action: 'Tap to stop the fill at ' + (capacity ? capacity[1] + 'ml.' : '75%.'),
      params: { targetValue: capacity ? Number(capacity[1]) : 75, targetUnit: capacity ? 'ml' : '%', tolerancePct: 5 } },
    'cap-toss': { cue: 'Tap to toss the cap', action: 'Tap to toss the item onto the matching character.', params: { targetSpeed: 1, rounds: 3 } },
    'case-match': { cue: 'Tap the matching item', action: 'Tap the compatible item before it drops.', params: { dropSpeed: 1, decoyCount: 2 } },
  }
  const mechanics = catalog[template]
  return { editablePrompt: 'Create a ' + seconds + '-second game. ' + mechanics.action, cueText: mechanics.cue,
    productHighlight: product.productFeatures[0], theme: { accentColor: '#247BA0', mood: 'playful' },
    templateParams: mechanics.params,
    rationale: 'The ' + template + ' interaction draws attention to ' + product.productFeatures[0] + '.',
    acceptanceChecks: ['Show the cue before the first tap.', mechanics.action, 'Emit one completion with a score from 0 to 100.'] }
}

