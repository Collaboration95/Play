// Demo seed data for the store, plus GamePackage builders shared with the mock engines.
// Seeding is idempotent: it only fills entries that are missing.
import type {
  Difficulty, GamePackage, GameTemplate, GenerationStep, ProductItem, RewardRule, SellerDraft, StudioDuration,
} from '../contracts/harness-types'
import type { UIProduct } from '../contracts/api'
import type { TemplateInfo } from '../contracts/buyer'
import {
  DEFAULT_SELLER_GOAL, HERO_GAME, feed as mockFeed, products as mockProducts, templates as mockTemplates,
} from '../mock-data'
import { registerSeed, type Store } from './store'
import { installSellerFixtures } from './seller-fixtures'

export type RewardInput = { type: 'none' } | { type: 'voucher'; value: number; quantity: number; minScoreToWin: number }

export const TEMPLATE_META: Record<GameTemplate, {
  title: 'Perfect Fill' | 'Cap Toss' | 'Case Match'; mechanic: string; bestFor: string; blurb: string
}> = Object.fromEntries(mockTemplates.map((t) => [t.id, {
  title: t.name as 'Perfect Fill' | 'Cap Toss' | 'Case Match', mechanic: t.mechanic, bestFor: t.bestFor, blurb: t.blurb,
}])) as never

/** Default target for a template, derived from product features where possible. */
export function defaultTarget(template: GameTemplate, product: ProductItem): string {
  if (template === 'perfect-fill') {
    const f = [product.productName, ...product.productFeatures].join(' ').match(/(\d+)\s?ml/i)
    return f ? `${f[1]}ml` : '500ml'
  }
  if (template === 'cap-toss') {
    const colour = product.productFeatures.find((f) => /^(red|orange|blue|navy|green|black|white|teal|purple|pink|yellow)$/i.test(f))
    return colour ? colour[0].toUpperCase() + colour.slice(1).toLowerCase() : 'Red'
  }
  return '2m drop'
}

/** Default seller goal when the seller typed none: the hero line for capacity products, generic otherwise. */
export function defaultSellerGoal(product: Pick<ProductItem, 'productId' | 'productName' | 'productFeatures'>): string {
  if (product.productId === 'bottle-001') return DEFAULT_SELLER_GOAL
  const ml = [product.productName, ...product.productFeatures].join(' ').match(/(\d+)\s?ml/i)
  return ml ? `Help shoppers discover its ${ml[1]}ml capacity.` : `Help shoppers discover the ${product.productName}.`
}

/** Buyer-facing game title, e.g. "Perfect Fill Challenge". */
export function gameTitleFor(template: GameTemplate): string {
  return template === 'perfect-fill' ? HERO_GAME.title : `${TEMPLATE_META[template].title} Challenge`
}

/** Buyer-facing one-line subtitle, e.g. "Can you fill the bottle to 750ml?". */
export function gameSubtitleFor(template: GameTemplate, targetLabel: string): string {
  if (template === 'perfect-fill') return `Can you fill the bottle to ${targetLabel}?`
  if (template === 'cap-toss') return `Can you hit the ${targetLabel.toLowerCase()} match?`
  return 'Can you catch the phone before it drops?'
}

/** The AI's one-line game idea shown to the seller, e.g. "Create a 20-second timing game. Tap to stop the water at 750ml." */
export function ideaFor(template: GameTemplate, durationSeconds: number, targetLabel: string): string {
  if (template === 'perfect-fill') return `Create a ${durationSeconds}-second timing game. Tap to stop the water at ${targetLabel}.`
  if (template === 'cap-toss') return `Create a ${durationSeconds}-second aiming game. Tap to toss onto the ${targetLabel.toLowerCase()} match.`
  return `Create a ${durationSeconds}-second reflex game. Catch the phone in its case before it drops.`
}

export function cueFor(template: GameTemplate, targetLabel: string): string {
  if (template === 'perfect-fill') return `Stop at ${targetLabel}`
  if (template === 'cap-toss') return `Match the ${targetLabel.toLowerCase()} cap`
  return 'Catch it in time'
}

export function templateParamsFor(template: GameTemplate, targetLabel: string): GamePackage['gameConfig']['templateParams'] {
  if (template === 'perfect-fill') {
    const n = parseInt(targetLabel, 10)
    return { targetLabel, targetValue: Number.isFinite(n) ? n : 500, unit: 'ml', tolerancePct: 5,
      title: gameTitleFor(template), subtitle: gameSubtitleFor(template, targetLabel) }
  }
  if (template === 'cap-toss') return { targetLabel, colours: 5, title: gameTitleFor(template), subtitle: gameSubtitleFor(template, targetLabel) }
  return { targetLabel, dropHeightM: 2, title: gameTitleFor(template), subtitle: gameSubtitleFor(template, targetLabel) }
}

export function rewardRule(r: RewardInput, currency = 'MYR'): RewardRule {
  const sym = currency === 'MYR' ? 'RM' : `${currency} `
  if (r.type === 'none') {
    return { type: 'none', value: 0, quantity: 0, maxSubsidy: 0, minScoreToWin: 0, displayLabel: 'No reward', isSimulated: true }
  }
  return {
    type: 'voucher', value: r.value, quantity: r.quantity, maxSubsidy: r.value * r.quantity,
    minScoreToWin: r.minScoreToWin, displayLabel: `${sym}${r.value} off voucher`, isSimulated: true,
  }
}

export function generationSteps(template: GameTemplate, upTo = 3): GenerationStep[] {
  const all: GenerationStep[] = [
    { id: 'configure_template', title: 'Configure template', subtitle: TEMPLATE_META[template].title, status: 'passed', detail: 'Template params validated' },
    { id: 'apply_product_assets', title: 'Apply product assets', subtitle: 'Name, features, theme', status: 'passed', detail: 'Product copy and colours applied' },
    { id: 'test_gameplay', title: 'Test gameplay', subtitle: 'Simulated plays', status: 'passed', detail: '12/12 checks passed' },
  ]
  return all.slice(0, upTo)
}

export interface BuildOpts {
  id?: string
  product: ProductItem
  template: GameTemplate
  sellerGoal: string
  durationSeconds: StudioDuration
  difficulty: Difficulty
  reward: RewardInput
  highlight?: string
  targetLabel?: string
  status?: GamePackage['status']
  createdAt?: string
}

/** A complete, valid GamePackage. */
export function buildGamePackage(o: BuildOpts): GamePackage {
  const target = o.targetLabel ?? defaultTarget(o.template, o.product)
  const meta = TEMPLATE_META[o.template]
  const highlight = o.highlight ?? o.product.productFeatures[0] ?? o.product.productName
  const reward = rewardRule(o.reward, o.product.currency)
  const cueText = cueFor(o.template, target)
  const product: ProductItem = {
    productId: o.product.productId, productName: o.product.productName, imageUrl: o.product.imageUrl,
    productFeatures: [...o.product.productFeatures], price: o.product.price, currency: o.product.currency,
    storefrontUrl: o.product.storefrontUrl,
  }
  return {
    ...product,
    id: o.id ?? `pkg_${Math.random().toString(36).slice(2, 10)}`,
    status: o.status ?? 'validated',
    sellerGoal: o.sellerGoal,
    editablePrompt: ideaFor(o.template, o.durationSeconds, target),
    gameTemplate: o.template,
    gameConfig: {
      durationLabel: `${o.durationSeconds}s`,
      durationSeconds: o.durationSeconds,
      difficulty: o.difficulty,
      cueText,
      productHighlight: highlight,
      theme: { accentColor: '#ee4d2d', mood: 'playful' },
      templateParams: templateParamsFor(o.template, target),
    },
    reward,
    acceptanceChecks: [
      `Game lasts ${o.durationSeconds}s`,
      `Cue shows "${cueText}"`,
      reward.type === 'voucher' ? `Score >= ${reward.minScoreToWin} wins ${reward.displayLabel}` : 'No reward attached',
    ],
    approvedBySeller: false,
    decisionTrace: {
      answers: [], policySafe: true, fitsTemplate: true, needsClarification: false, requiresManualTemplatePick: false,
      gameTemplate: o.template, difficulty: o.difficulty, durationSeconds: o.durationSeconds,
    },
    generationSteps: generationSteps(o.template),
    createdAt: o.createdAt ?? new Date().toISOString(),
    rationale: `${meta.title} fits because it is best for ${meta.bestFor.toLowerCase()}, and shoppers notice "${highlight}".`,
  }
}

/** A SellerDraft: same as a package, but template/config may still be pending. */
export function buildDraft(o: Omit<BuildOpts, 'template'> & { template: GameTemplate | null }): SellerDraft {
  const pkg = buildGamePackage({ ...o, template: o.template ?? 'perfect-fill', status: 'draft' })
  if (o.template) return { ...pkg, status: 'draft' }
  return {
    ...pkg, gameTemplate: null, gameConfig: null, editablePrompt: '', acceptanceChecks: [], generationSteps: [],
    rationale: '', decisionTrace: { ...pkg.decisionTrace, gameTemplate: null, difficulty: null, durationSeconds: null },
  }
}

export const SEED_PRODUCTS: UIProduct[] = mockProducts.map((p) => ({
  productId: p.productId, productName: p.productName, imageUrl: p.images?.[0] ?? '', productFeatures: [...p.productFeatures],
  price: p.price, currency: p.currency, storefrontUrl: `/buyer/product/${p.productId}`,
  emoji: p.emoji, gradient: p.gradient, seller: p.seller, stock: p.stock,
}))

export const SEED_TEMPLATES: TemplateInfo[] = mockTemplates.map((t) => ({
  id: t.id, version: '0.1.0-mock', mechanic: t.mechanic, moduleUrl: null, deterministic: false, source: 'mock',
}))

const SEED_TARGETS: Record<string, string> = { 'cmp-bottle': '750ml', 'cmp-cap': 'Orange', 'cmp-case': '2m drop' }

function seed(s: Store) {
  for (const p of SEED_PRODUCTS) if (!s.products.has(p.productId)) s.products.set(p.productId, { ...p })
  for (const t of SEED_TEMPLATES) if (!s.templates.has(t.id)) s.templates.set(t.id, { ...t })
  mockFeed.forEach((c, i) => {
    const id = `pkg-seed-${c.campaignId.replace(/^cmp-/, '')}`
    if (s.packages.has(id)) return
    const product = SEED_PRODUCTS.find((p) => p.productId === c.product.productId)!
    const pkg = buildGamePackage({
      id, product, template: c.gameTemplate, sellerGoal: c.sellerGoal,
      durationSeconds: c.gameConfig.durationSeconds as StudioDuration, difficulty: c.gameConfig.difficulty,
      reward: c.reward ? { type: 'voucher', value: c.reward.value, quantity: c.reward.quantity, minScoreToWin: 70 } : { type: 'none' },
      targetLabel: SEED_TARGETS[c.campaignId], status: 'published',
      createdAt: new Date(Date.UTC(2026, 11, 1, 12 - i)).toISOString(),
    })
    pkg.gameConfig.cueText = c.cue
    pkg.approvedBySeller = true
    // Older publishedAt for later feed items so seeds keep mock-data order.
    s.packages.set(id, { pkg, plays: c.plays, publishedAt: Date.UTC(2026, 11, 1, 12 - i), seed: true })
    s.budgets.set(id, { packageId: id, remaining: c.reward ? c.reward.remaining : 0, perBuyerCap: 1 })
  })
}

// Seed is idempotent, so registering again after a hot reload is harmless.
registerSeed(seed)
// Seller profiles, product context and library states (draft plan, generating job, ready job, ended game).
installSellerFixtures({ buildGamePackage, products: SEED_PRODUCTS })

export { seed as seedStore }
