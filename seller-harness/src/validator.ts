import { templates, isStudioDuration, type GamePackage, type GenerationStep, type ProductItem, type RewardRule, type SellerCampaign, type SellerDraft, type SellerProfile } from './types.js'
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
// Lenient: keep only well-typed fields, drop the rest; a non-object profile is ignored rather than rejected.
export function sellerProfile(input: unknown): SellerProfile | undefined {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return undefined
  const text = (v: unknown) => nonempty(v) ? v.trim().slice(0, 160) : undefined
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined
  const pick = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T
  const p = input as Record<string, unknown>
  const norms = p.voucherNorms && typeof p.voucherNorms === 'object' && !Array.isArray(p.voucherNorms) ? p.voucherNorms as Record<string, unknown> : undefined
  const campaigns = Array.isArray(p.pastCampaigns) ? p.pastCampaigns
    .filter((c): c is Record<string, unknown> => !!c && typeof c === 'object' && !Array.isArray(c))
    .map(c => pick<SellerCampaign>({ name: text(c.name), kind: ['voucher', 'flash_sale', 'game', 'bundle'].includes(c.kind as string) ? c.kind as SellerCampaign['kind'] : undefined,
      startedAt: text(c.startedAt), voucherValue: num(c.voucherValue), redemptions: num(c.redemptions), ctrLiftPct: num(c.ctrLiftPct), conversionLiftPct: num(c.conversionLiftPct) }))
    .filter(c => Object.keys(c).length).slice(0, 5) : undefined
  return pick<SellerProfile>({ shopId: text(p.shopId), shopName: text(p.shopName), ownerName: text(p.ownerName),
    tier: ['Mall', 'Preferred', 'Standard'].includes(p.tier as string) ? p.tier as SellerProfile['tier'] : undefined,
    mainCategory: text(p.mainCategory), region: text(p.region), audience: text(p.audience), followers: num(p.followers), rating: num(p.rating),
    pastCampaigns: campaigns?.length ? campaigns : undefined,
    voucherNorms: norms && pick({ typicalValue: num(norms.typicalValue), maxValue: num(norms.maxValue), typicalQuantity: num(norms.typicalQuantity),
      monthlyBudget: num(norms.monthlyBudget), currency: text(norms.currency) }) })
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

// Default draft voucher from the seller's norms: typical value capped at maxValue, typical quantity. No usable norms => no reward.
export function defaultReward(profile: SellerProfile | undefined, currency: string): RewardRule {
  const n = profile?.voucherNorms
  if (!n || (n.currency && n.currency !== currency) || !n.typicalValue || !n.typicalQuantity) return { ...noReward }
  const value = n.maxValue !== undefined ? Math.min(n.typicalValue, n.maxValue) : n.typicalValue
  return normalizeReward({ ...noReward, type: 'voucher', value, quantity: Math.floor(n.typicalQuantity), minScoreToWin: 80 }, currency) ?? { ...noReward }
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
