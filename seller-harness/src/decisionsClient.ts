import { callOpenAI, DEFAULT_DECISION_MODEL, HttpError } from './openai.js'
import { templates, type Answer, type DecisionTrace, type ProductItem, type SellerDraft } from './types.js'

const choices = (options: Record<string, string>) =>
  Object.entries(options).map(([value, description]) => ({ value, description }))
const questions = [
  { name: 'policy_safe', type: 'predicate', instructions: 'Is the current request free of misleading claims, unsafe mechanics, cash gambling, multiplayer and 3D open-world gameplay?' },
  { name: 'fits_template', type: 'predicate', instructions: 'Can this goal and product support a 15–30 second one-finger mini-game?' },
  { name: 'needs_clarification', type: 'predicate', instructions: 'Is the current seller goal too vague to configure without one follow-up?' },
  { name: 'game_template', type: 'choice', instructions: 'For edits retain the current template unless the seller requests a different mechanic. For new games choose the mechanic that demonstrates the product.',
    choices: choices({ 'perfect-fill': 'Tap to stop at a fill line for bottles, containers or drinks.', 'cap-toss': 'Tap to throw caps, hats or wearables onto a moving character.', 'case-match': 'Tap the compatible phone case or fitted accessory before it drops.', other: 'None fits.' }) },
  { name: 'difficulty', type: 'choice', instructions: 'Keep the current difficulty unless the seller changes it. Select a suitable difficulty for new games.', choices: choices({ easy: 'Forgiving', medium: 'Moderate', hard: 'Challenging' }) },
  { name: 'duration_seconds', type: 'choice', instructions: 'Keep the current length unless the seller requests another. Select a suitable length for new games.', choices: choices({ '15': '15 seconds', '20': '20 seconds', '30': '30 seconds' }) },
]

export function interpretAnswers(answers: Answer[]): DecisionTrace {
  if (!Array.isArray(answers) || answers.some(a => !a || typeof a !== 'object'))
    throw new HttpError(502, 'Invalid Decisions answer list.')
  const byName = new Map(answers.map(a => [a.name, a]))
  function predicate(name: string) {
    const a = byName.get(name)
    if (a?.type !== 'predicate' || typeof a.probability !== 'number' || !(a.probability >= 0 && a.probability <= 1)) return null
    return a.probability >= 0.5
  }
  function choice<T extends string>(name: string, allowed: readonly T[], minConfidence = 0.65) {
    const a = byName.get(name)
    return a?.type === 'choice' && typeof a.confidence === 'number' && a.confidence >= minConfidence &&
      a.confidence <= 1 && allowed.includes(a.choice as T) ? a.choice as T : null
  }
  const gameTemplate = choice('game_template', templates, 0.65)
  // Difficulty and duration are seller-editable defaults on Screen 3, so accept calibrated top choices.
  const difficulty = choice('difficulty', ['easy', 'medium', 'hard'] as const, 0) ?? 'easy'
  const length = choice('duration_seconds', ['15', '20', '30'], 0) ?? '20'
  const safe = predicate('policy_safe'), fits = predicate('fits_template'), clarify = predicate('needs_clarification')
  const templateAnswer = byName.get('game_template')
  const manual = !gameTemplate || [safe, fits, clarify].includes(null) ||
    answers.some(a => a.type === 'refusal') || templateAnswer?.choice === 'other' ||
    (templateAnswer?.confidence !== undefined && templateAnswer.confidence < 0.65)
  return { answers, gameTemplate, difficulty, durationSeconds: Number(length),
    policySafe: safe === true, fitsTemplate: fits === true, needsClarification: clarify !== false, requiresManualTemplatePick: manual }
}

export async function decide(product: ProductItem, sellerGoal: string, prompt: string, draft?: SellerDraft) {
  const previous = draft && {
    editablePrompt: draft.editablePrompt, gameTemplate: draft.gameTemplate,
    difficulty: draft.gameConfig?.difficulty, durationSeconds: draft.gameConfig?.durationSeconds,
  }
  if (process.env.MOCK_OPENAI !== 'true') {
    const response = await callOpenAI('decisions', { model: process.env.OPENAI_DECISION_MODEL || DEFAULT_DECISION_MODEL,
      input: JSON.stringify({ product, sellerGoal, previous, currentRequest: prompt }), questions })
    return interpretAnswers(response.answers)
  }
  const request = sellerGoal + ' ' + prompt
  const safe = !/multiplayer|3d open.world|battle royale|cash gambling|two.finger|multi.touch/i.test(request)
  const facts = [product.productName, ...product.productFeatures].join(' ')
  const template = /bottle|drink|container/i.test(facts) ? 'perfect-fill' :
    /\bcap\b|wearable|hat\b/i.test(facts) ? 'cap-toss' : /phone case|fitted|accessory/i.test(facts) ? 'case-match' : 'other'
  const edit = previous ? prompt : request
  const selectedTemplate = templates.find(t => edit.toLowerCase().replace(/[- ]+/g, ' ').includes(t.replace('-', ' '))) ?? previous?.gameTemplate ?? template
  const difficultyEdit = edit.replace(/\b(?:harder|more difficult)\b/gi, 'hard').replace(/\beasier\b/gi, 'easy')
  const difficulty = difficultyEdit.match(/\b(easy|medium|hard)\b/gi)?.at(-1)?.toLowerCase() || previous?.difficulty || 'easy'
  const duration = edit.match(/\b(15|20|30)(?=[ -]?(?:s|seconds?))/gi)?.at(-1) || String(previous?.durationSeconds ?? 20)
  return interpretAnswers([
    ...Object.entries({ policy_safe: safe, fits_template: safe, needs_clarification: request.trim().split(/\s+/).length < 3 })
      .map(([name, yes]): Answer => ({ type: 'predicate', name, probability: yes ? 1 : 0 })),
    ...Object.entries({ game_template: safe ? selectedTemplate : 'other', difficulty, duration_seconds: duration })
      .map(([name, choice]): Answer => ({ type: 'choice', name, choice, confidence: 1 })),
  ])
}
