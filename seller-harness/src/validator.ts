import { templates, isStudioDuration, type GamePackage, type GenerationStep, type ProductItem, type RewardRule, type SellerDraft } from './types.js'
import { targetLabel } from './templates.js'
import { validCreative, nonempty } from './responsesClient.js'

const httpUrl = (value: unknown) => {
  try { return typeof value === 'string' && ['https:', 'http:'].includes(new URL(value).protocol) }
  catch { return false }
}
export function validProduct(p: ProductItem) {
  return p && nonempty(p.productId) && nonempty(p.productName) && httpUrl(p.imageUrl) && httpUrl(p.storefrontUrl) &&
    nonempty(p.currency) && Number.isFinite(p.price) && p.price >= 0 && Array.isArray(p.productFeatures) &&
    p.productFeatures.length > 0 && p.productFeatures.every(nonempty)
}
export const noReward: RewardRule = { type: 'none', displayLabel: 'No reward', value: 0, quantity: 0, maxSubsidy: 0, minScoreToWin: 0, isSimulated: true }

// Multiply decimal coefficients before converting back to the shared JSON number.
function subsidy(value: number, quantity: number) {
  const [mantissa, exponent = '0'] = String(value).split('e')
  const decimals = mantissa.split('.')[1]?.length ?? 0
  const coefficient = BigInt(mantissa.replace('.', '')) * BigInt(quantity)
  return Number(coefficient.toString() + 'e' + (Number(exponent) - decimals))
}
export function normalizeReward(r: RewardRule, currency = 'MYR'): RewardRule | null {
  if (!r || !Number.isInteger(r.minScoreToWin) || r.minScoreToWin < 0 || r.minScoreToWin > 100) return null
  if (r.type === 'none') return r.value === 0 && r.quantity === 0 ? { ...noReward } : null
  if (r.type !== 'voucher' || !Number.isFinite(r.value) || r.value <= 0 || !Number.isSafeInteger(r.quantity) || r.quantity <= 0) return null
  const maxSubsidy = subsidy(r.value, r.quantity)
  if (!Number.isFinite(maxSubsidy) || maxSubsidy > Number.MAX_SAFE_INTEGER) return null
  const amount = currency === 'MYR' ? 'RM' + r.value : currency + ' ' + r.value
  return { type: 'voucher', displayLabel: amount + ' off voucher', value: r.value, quantity: r.quantity, minScoreToWin: r.minScoreToWin, maxSubsidy, isSimulated: true }
}

export function simulateGameplay(pkg: GamePackage) {
  const rounds = Number(pkg.gameConfig.templateParams.rounds ?? 1)
  const completed = new Set<string>()
  let stock = pkg.reward.quantity
  function finish(playId: string, hits: number) {
    const score = Math.round(100 * hits / rounds)
    const first = !completed.has(playId)
    completed.add(playId)
    const earned = first && pkg.reward.type === 'voucher' && score >= pkg.reward.minScoreToWin && stock > 0
    if (earned) stock--
    return { first, score, earned }
  }
  const perfect = finish('preview', rounds)
  const replay = finish('preview', rounds)
  const miss = finish('miss', 0)
  return perfect.first && perfect.score === 100 && perfect.earned === (pkg.reward.type === 'voucher') &&
    !replay.first && !replay.earned && miss.score === 0 && (!miss.earned || pkg.reward.minScoreToWin === 0)
}

export function validate(draft: SellerDraft, product: ProductItem, sellerReward: RewardRule, gateErrors: string[] = []) {
  const configErrors = [...gateErrors]
  const steps: GenerationStep[] = []
  const cfg = draft.gameConfig && structuredClone(draft.gameConfig)
  const template = draft.gameTemplate
  if (!template || !templates.includes(template) || !cfg) configErrors.push('Choose a supported one-finger template.')
  else {
    if (!isStudioDuration(cfg.durationSeconds)) configErrors.push('Choose 15, 20 or 30 seconds.')
    if (!['easy', 'medium', 'hard'].includes(cfg.difficulty)) configErrors.push('Unknown difficulty.')
    const { targetLabel: displayOnly, ...templateParams } = cfg.templateParams
    if (validProduct(product) && !validCreative({ ...draft, ...cfg, templateParams }, product, template)) configErrors.push('Invalid creative content, product highlight, theme or template parameters.')
  }
  steps.push({ id: 'configure_template', title: 'Configure template', subtitle: 'Set duration, difficulty and rules', status: configErrors.length ? 'failed' : 'passed', detail: configErrors.join(' ') || 'Configured single-tap controls.' })
  const assets: string[] = []
  if (!validProduct(product)) assets.push('Missing or invalid seller product fields.')
  const reward = normalizeReward(sellerReward, product.currency)
  if (!reward) assets.push('Invalid simulated reward value, quantity or score threshold.')
  steps.push({ id: 'apply_product_assets', title: 'Apply product assets', subtitle: 'Use your product image and branding', status: assets.length ? 'failed' : 'passed', detail: assets.join(' ') || 'Applied seller listing and calculated reward budget.' })
  const errors = [...configErrors, ...assets]
  let gamePackage: GamePackage | null = null
  if (!errors.length && cfg && template && reward) {
    cfg.templateParams.targetLabel = targetLabel(template, cfg.templateParams)
    const candidate: GamePackage = { ...draft, ...structuredClone(product), gameConfig: cfg, gameTemplate: template,
      reward, status: 'validated', approvedBySeller: false, generationSteps: steps }
    if (simulateGameplay(candidate)) gamePackage = candidate
    else errors.push('Completion, scoring or duplicate reward check failed.')
  }
  steps.push({ id: 'test_gameplay', title: 'Test gameplay', subtitle: 'Ensure it is fun and ready to publish', status: gamePackage ? 'passed' : 'failed', detail: gamePackage ?
    'Simulated a perfect score, a miss and a repeated completion. Reward eligibility and duplicate guard passed.' :
    errors.at(-1) === 'Completion, scoring or duplicate reward check failed.' ? errors.at(-1)! : 'Blocked by failed configuration or asset checks.' })
  return { valid: !!gamePackage, errors, generationSteps: steps, gamePackage }
}
