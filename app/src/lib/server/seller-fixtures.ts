// Seed data for the seller side: seller profiles (store().sellers), enriched product context
// (store().productContext) and library variety (a draft plan, a generating job, a ready-to-publish job and an
// ended game). The live feed games (pkg-seed-bottle/cap/case) are seeded by fixtures.ts.
// Idempotent: only fills missing keys. Sample data only: no real sellers, prices or vouchers.
//
// No runtime import of ./fixtures (it imports this file): fixtures.ts passes its builders to installSellerFixtures.
import type { UIProduct } from '../contracts/api'
import type { GamePlan, GenerationJob } from '../contracts/game-plan'
import type { GamePackage, ProductItem } from '../contracts/harness-types'
import type { ProductContext, SellerProfile } from '../contracts/seller-context'
import { HERO_PRODUCT_STATS, MEI_SHOP_NAME, URBANNEST_SHOP_NAME, products as mockProducts } from '../mock-data'
import { registerSeed, type StudioSession, type Store } from './store'
import type { BuildOpts } from './fixtures'

export const DEMO_SHOP_ID = 'shop-demo'
export const MALL_SHOP_ID = 'shop-mall'

/** productId -> owning shop. */
export const PRODUCT_SHOP: Record<string, string> = Object.fromEntries(
  mockProducts.map((p) => [p.productId, p.shopId]),
)

// Profiles line up with the products each shop owns (mock-data Product.shopId): category, audience, voucher norms
// sized to the shop's price range, and past campaigns on its own products.
export const SELLERS: SellerProfile[] = [
  {
    // Matches seller-context DEFAULT_SELLER (same norms), with campaigns on its own products.
    // Products: bottle-001 (RM30, hero) and tumbler-001 (RM45.90). RM5 typical = 11-17% of price.
    shopId: DEMO_SHOP_ID,
    shopName: MEI_SHOP_NAME,
    ownerName: 'Mei',
    tier: 'Mall',
    mainCategory: 'Drinkware',
    region: 'MY',
    audience: 'students and office workers who carry their own drinks, 18-30',
    followers: 12_400,
    rating: 4.8,
    pastCampaigns: [
      { name: '9.9 RM5 off 750ml Water Bottle', kind: 'voucher', startedAt: '2026-09-09', voucherValue: 5, redemptions: 312, conversionLiftPct: 14 },
      { name: 'Weekend flash sale: 600ml Coffee Tumbler', kind: 'flash_sale', startedAt: '2026-10-18', ctrLiftPct: 9, conversionLiftPct: 6 },
      { name: 'Bottle + tumbler bundle', kind: 'bundle', startedAt: '2026-11-11', conversionLiftPct: 8 },
    ],
    voucherNorms: { typicalValue: 5, maxValue: 15, typicalQuantity: 100, monthlyBudget: 1_500, currency: 'MYR' },
  },
  {
    // Department-style Preferred seller. Products: cap RM25, case RM39, serum RM49.90, kerepek RM18.90,
    // earbuds RM129, sneakers RM159. RM8 typical = 5-20% on the mid-priced items; RM30 max for earbuds/sneakers.
    shopId: MALL_SHOP_ID,
    shopName: URBANNEST_SHOP_NAME,
    tier: 'Preferred',
    mainCategory: 'Lifestyle & Electronics',
    region: 'MY',
    audience: 'young working adults across Malaysia shopping gadgets, fashion, beauty and snacks, 20-35',
    followers: 386_200,
    rating: 4.9,
    pastCampaigns: [
      { name: '11.11 RM30 off Wireless Earbuds with ANC', kind: 'voucher', startedAt: '2026-11-11', voucherValue: 30, redemptions: 1_240, conversionLiftPct: 21 },
      { name: 'Raya flash sale: Kerepek Snack Box', kind: 'flash_sale', startedAt: '2026-03-20', ctrLiftPct: 35, conversionLiftPct: 19 },
      { name: 'Cap Toss: Everyday Canvas Sneakers colourways', kind: 'game', startedAt: '2026-11-01', voucherValue: 10, redemptions: 150, ctrLiftPct: 41, conversionLiftPct: 16 },
      { name: 'Serum + phone case gift bundle', kind: 'bundle', startedAt: '2026-08-08', conversionLiftPct: 7 },
    ],
    voucherNorms: { typicalValue: 8, maxValue: 30, typicalQuantity: 300, monthlyBudget: 15_000, currency: 'MYR' },
  },
]

type Ctx = Omit<ProductContext, 'productId' | 'title' | 'price' | 'originalPrice' | 'currency' | 'images' | 'features' | 'storefrontUrl' | 'stock'>

const CONTEXT: Record<string, Ctx> = {
  'bottle-001': {
    category: 'Drinkware',
    specs: { Capacity: '750 ml', Material: 'Tritan (BPA free)', Lid: 'Leakproof flip lid', Weight: '180 g', Colour: 'Light blue' },
    variants: [
      { id: 'light-blue', label: 'Light Blue', stock: 160 }, { id: 'clear', label: 'Clear', stock: 80 },
    ],
    rating: HERO_PRODUCT_STATS.rating, ratingCount: 1_932, sold: HERO_PRODUCT_STATS.sold,
  },
  'cap-001': {
    category: 'Accessories',
    specs: { Material: '100% cotton twill', Fit: 'Adjustable strap, 56-60 cm', Brim: 'Curved' },
    variants: [
      { id: 'orange', label: 'Orange', stock: 30 }, { id: 'navy', label: 'Navy', stock: 25 }, { id: 'green', label: 'Forest Green', stock: 20 },
      { id: 'black', label: 'Black', stock: 30 }, { id: 'cream', label: 'Cream', stock: 15 },
    ],
    rating: 4.7, ratingCount: 864, sold: 2_980,
  },
  'case-001': {
    category: 'Mobile Accessories',
    specs: { Protection: 'Drop-tested to 2 m', Compatibility: 'iPhone 15 / 16 series', MagSafe: 'Yes', Thickness: '1.6 mm' },
    variants: [
      { id: 'purple', label: 'Purple', stock: 35 }, { id: 'pink', label: 'Rose', stock: 25 }, { id: 'slate', label: 'Slate', stock: 25 },
    ],
    rating: 4.6, ratingCount: 1_205, sold: 4_120,
  },
  'tumbler-001': {
    category: 'Drinkware',
    specs: { Capacity: '600 ml', Lid: 'Spill-proof slide lid', Material: 'Stainless steel, double wall', Height: '20 cm (fits cup holders)' },
    variants: [{ id: 'caramel', label: 'Caramel', stock: 90 }, { id: 'charcoal', label: 'Charcoal', stock: 70 }],
    rating: 4.8, ratingCount: 512, sold: 1_740,
  },
  'serum-001': {
    category: 'Beauty',
    specs: { Volume: '30 ml', 'Active ingredient': '15% L-ascorbic acid', 'Skin type': 'All skin types', Fragrance: 'None', 'KKM notified': 'Yes' },
    variants: [{ id: '30ml', label: '30 ml', stock: 240 }, { id: '2x30ml', label: 'Twin pack 2 x 30 ml', stock: 70 }],
    rating: 4.7, ratingCount: 3_318, sold: 12_650,
  },
  'kerepek-001': {
    category: 'Food & Snacks',
    specs: { Contents: '6 x 80 g packs', Flavours: 'Original, pedas, BBQ, ubi, pisang, keledek', Origin: 'Melaka', Halal: 'JAKIM certified', 'Shelf life': '6 months' },
    variants: [{ id: 'mixed', label: 'Mixed box', stock: 400 }, { id: 'spicy', label: 'All pedas', stock: 140 }],
    rating: 4.9, ratingCount: 6_027, sold: 21_300,
  },
  'earbuds-001': {
    category: 'Audio',
    specs: { 'Noise cancelling': 'Active, up to 35 dB', Battery: '8h buds, 30h with case', Bluetooth: '5.3', 'Water resistance': 'IPX4' },
    variants: [
      { id: 'black', label: 'Black', stock: 35 }, { id: 'white', label: 'White', stock: 30 }, { id: 'blue', label: 'Blue', stock: 20 }, { id: 'sage', label: 'Sage', stock: 10 },
    ],
    rating: 4.6, ratingCount: 2_144, sold: 7_890,
  },
  'sneakers-001': {
    category: 'Shoes',
    specs: { Upper: 'Breathable canvas', Insole: 'Memory foam', Sole: 'Vulcanised rubber', Sizes: 'EU 36-45' },
    variants: [{ id: 'teal', label: 'Teal', stock: 20 }, { id: 'white', label: 'White', stock: 25 }, { id: 'navy', label: 'Navy', stock: 15 }],
    rating: 4.5, ratingCount: 978, sold: 3_260,
  },
}

/** Brand colours for Guru's playables generator (PG_PRODUCT color/accent/colorVariants). Keys are variant ids. */
const LOOK: Record<string, { color: string; accent: string; swatches: Record<string, string> }> = {
  'bottle-001': { color: '#8ecae6', accent: '#023e8a', swatches: { 'light-blue': '#8ecae6', clear: '#e8f4f8' } },
  'cap-001': { color: '#f77f00', accent: '#1b1b2f', swatches: { orange: '#f77f00', navy: '#1d3557', green: '#2d6a4f', black: '#111111', cream: '#f1e3c6' } },
  'case-001': { color: '#7b2cbf', accent: '#f0e6ff', swatches: { purple: '#7b2cbf', pink: '#e5989b', slate: '#5c677d' } },
  'tumbler-001': { color: '#b5835a', accent: '#2b2d42', swatches: { caramel: '#b5835a', charcoal: '#36454f' } },
  'serum-001': { color: '#ffb703', accent: '#7f5539', swatches: {} },
  'kerepek-001': { color: '#e85d04', accent: '#6a040f', swatches: {} },
  'earbuds-001': { color: '#222222', accent: '#ee4d2d', swatches: { black: '#222222', white: '#f5f5f5', blue: '#219ebc', sage: '#a3b18a' } },
  'sneakers-001': { color: '#2a9d8f', accent: '#f4f1de', swatches: { teal: '#2a9d8f', white: '#f8f9fa', navy: '#1d3557' } },
}

/** Initials for in-game logo text: capitals of the first word ("HydroMei" -> "HM"), else first letters of the words. */
function shopInitials(name: string): string {
  const words = name.split(/\s+/)
  return (words[0].match(/[A-Z]/g)?.join('') || words.map((w) => w[0]).join('')).slice(0, 2).toUpperCase()
}

export function productContextFor(p: (typeof mockProducts)[number]): ProductContext {
  const c = CONTEXT[p.productId]
  return {
    productId: p.productId,
    title: p.productName,
    price: p.price,
    originalPrice: p.originalPrice,
    currency: p.currency,
    images: p.images ?? [],
    features: [...p.productFeatures],
    storefrontUrl: `/buyer/product/${p.productId}`,
    shopId: p.shopId,
    category: c?.category ?? p.category ?? 'General',
    specs: { ...(c?.specs ?? {}) },
    variants: (c?.variants ?? []).map((v) => ({ ...v })),
    stock: c ? c.variants.reduce((n, v) => n + v.stock, 0) : p.stock,
    rating: c?.rating ?? 4.5,
    ratingCount: c?.ratingCount ?? 0,
    sold: c?.sold ?? 0,
    ...pgLook(p, c),
  }
}

function pgLook(p: (typeof mockProducts)[number], c: Ctx | undefined): Partial<ProductContext> {
  const shop = SELLERS.find((s) => s.shopId === p.shopId)?.shopName
  const look = LOOK[p.productId]
  return {
    ...(shop ? { shop, logoText: shopInitials(shop) } : {}),
    ...(look ? {
      color: look.color,
      accent: look.accent,
      colorVariants: (c?.variants ?? []).filter((v) => look.swatches[v.id]).map((v) => ({ name: v.label, color: look.swatches[v.id] })),
    } : {}),
    ...(p.images?.[0] ? { photo: p.images[0] } : {}),
  }
}

// ---------- library states ----------

const at = (iso: string) => Date.parse(iso)

function session(id: string, productId: string, sellerGoal: string, phase: StudioSession['phase'], createdAt: number,
  draft: StudioSession['draft'] = null): StudioSession {
  return {
    sessionId: id, productId, sellerGoal, draft, phase, engine: 'mock', createdAt, shopId: PRODUCT_SHOP[productId],
    transcript: [{ role: 'seller', text: sellerGoal, at: createdAt }],
  }
}

function plan(o: {
  planId: string; sessionId: string; productId: string; goal: string; objective: GamePlan['intent']['objective']
  highlight: string; templateId: string; target: string; params?: GamePlan['mechanicParams']
  difficulty: GamePlan['difficulty']; duration: GamePlan['durationSeconds']; voucher: { value: number; quantity: number } | null
  title: string; cue: string
}): GamePlan & { planId: string } {
  return {
    v: 1, planId: o.planId, sessionId: o.sessionId, productIds: [o.productId],
    intent: { goal: o.goal, objective: o.objective, productHighlight: o.highlight },
    templateId: o.templateId,
    mechanicParams: { targetLabel: o.target, ...(o.params ?? {}) },
    difficulty: o.difficulty, durationSeconds: o.duration,
    reward: o.voucher
      ? { type: 'voucher', value: o.voucher.value, quantity: o.voucher.quantity, minScoreToWin: 70, perBuyerCap: 1, consolation: true }
      : { type: 'none' },
    copy: { title: o.title, cueText: o.cue },
    brand: { accentColor: '#ee4d2d', mood: 'playful' },
    constraints: [],
  }
}

export interface SellerFixtureDeps {
  buildGamePackage: (o: BuildOpts) => GamePackage
  products: UIProduct[]
}

function seedSellers(s: Store, deps: SellerFixtureDeps) {
  for (const seller of SELLERS) if (!s.sellers.has(seller.shopId)) s.sellers.set(seller.shopId, structuredClone(seller))
  for (const p of mockProducts) if (!s.productContext.has(p.productId)) s.productContext.set(p.productId, productContextFor(p))
  // Products are seeded by fixtures.ts from mock-data; make sure all 8 exist even if that seed changes.
  for (const p of deps.products) if (!s.products.has(p.productId)) s.products.set(p.productId, { ...p })

  const product = (id: string): ProductItem => deps.products.find((p) => p.productId === id)!

  // 1. Draft plan (seller confirmed nothing yet): Vitamin C serum, Perfect Fill to 30ml.
  if (!s.plans.has('plan-seed-serum')) {
    const created = at('2026-12-04T09:30:00Z')
    s.sessions.set('sess-seed-serum', session('sess-seed-serum', 'serum-001', 'Teach shoppers the 30ml size', 'confirm', created))
    s.plans.set('plan-seed-serum', plan({
      planId: 'plan-seed-serum', sessionId: 'sess-seed-serum', productId: 'serum-001', goal: 'Teach shoppers the 30ml size',
      objective: 'awareness', highlight: '15% Vitamin C', templateId: 'perfect-fill', target: '30ml',
      params: { targetValue: 30, unit: 'ml', tolerancePct: 5 }, difficulty: 'easy', duration: 20,
      voucher: { value: 8, quantity: 300 }, title: 'Fill the Glow', cue: 'Stop at 30ml',
    }))
  }

  // 2. Generating job: wireless earbuds, Cap Toss on colours, 45% through generation.
  if (!s.jobs.has('job-seed-earbuds')) {
    const created = at('2026-12-05T08:10:00Z')
    s.sessions.set('sess-seed-earbuds', session('sess-seed-earbuds', 'earbuds-001', 'Show off all 4 colours', 'generating', created))
    const p = plan({
      planId: 'plan-seed-earbuds', sessionId: 'sess-seed-earbuds', productId: 'earbuds-001', goal: 'Show off all 4 colours',
      objective: 'engagement', highlight: '4 colours', templateId: 'cap-toss', target: 'Blue', params: { colours: 4 },
      difficulty: 'medium', duration: 15, voucher: { value: 10, quantity: 200 }, title: 'Colour Catch', cue: 'Match the blue buds',
    })
    s.plans.set(p.planId, p)
    const job: GenerationJob = {
      jobId: 'job-seed-earbuds', planId: p.planId, sessionId: p.sessionId, plan: p, status: 'building', stage: 'generating',
      pct: 45, message: 'Generating game assets', claimedBy: 'mock', progressCardId: 'card-seed-earbuds-progress', issues: [],
      createdAt: created, updatedAt: created + 90_000,
    }
    s.jobs.set(job.jobId, job)
  }

  // 3. Ready-to-publish job: coffee tumbler, Perfect Fill to 600ml; package validated but not published.
  if (!s.jobs.has('job-seed-tumbler')) {
    const created = at('2026-12-05T07:00:00Z')
    const p = plan({
      planId: 'plan-seed-tumbler', sessionId: 'sess-seed-tumbler', productId: 'tumbler-001', goal: 'Push the 600ml size for commuters',
      objective: 'conversion', highlight: '600ml', templateId: 'perfect-fill', target: '600ml',
      params: { targetValue: 600, unit: 'ml', tolerancePct: 5 }, difficulty: 'easy', duration: 20,
      voucher: { value: 5, quantity: 50 }, title: 'Morning Pour', cue: 'Stop at 600ml',
    })
    const pkg = deps.buildGamePackage({
      id: 'pkg-seed-tumbler', product: product('tumbler-001'), template: 'perfect-fill', sellerGoal: p.intent.goal,
      durationSeconds: 20, difficulty: 'easy', reward: { type: 'voucher', value: 5, quantity: 50, minScoreToWin: 70 },
      targetLabel: '600ml', status: 'validated', highlight: '600ml', createdAt: new Date(created + 240_000).toISOString(),
    })
    pkg.gameConfig.cueText = p.copy.cueText
    s.sessions.set('sess-seed-tumbler', session('sess-seed-tumbler', 'tumbler-001', p.intent.goal, 'preview', created, pkg))
    s.plans.set(p.planId, p)
    if (!s.packages.has(pkg.id)) s.packages.set(pkg.id, { pkg, plays: 0, publishedAt: 0, seed: true })
    const job: GenerationJob = {
      jobId: 'job-seed-tumbler', planId: p.planId, sessionId: p.sessionId, plan: p, status: 'ready', stage: 'ready', pct: 100,
      message: 'Ready to publish', claimedBy: 'mock', progressCardId: 'card-seed-tumbler-progress', issues: [],
      game: { slug: 'perfect-fill', version: '0.2.0', target: '600ml', packageId: pkg.id },
      createdAt: created, updatedAt: created + 240_000,
    }
    s.jobs.set(job.jobId, job)
  }

  // 4. Ended game: sneakers Cap Toss, published, voucher budget used up (remaining 0).
  if (!s.packages.has('pkg-seed-sneakers')) {
    const published = at('2026-11-01T04:00:00Z')
    const pkg = deps.buildGamePackage({
      id: 'pkg-seed-sneakers', product: product('sneakers-001'), template: 'cap-toss', sellerGoal: 'Show all 3 colourways',
      durationSeconds: 15, difficulty: 'medium', reward: { type: 'voucher', value: 10, quantity: 150, minScoreToWin: 70 },
      targetLabel: 'Teal', status: 'published', highlight: '3 colourways', createdAt: new Date(published).toISOString(),
    })
    pkg.gameConfig.cueText = 'Match the teal pair'
    pkg.approvedBySeller = true
    s.packages.set(pkg.id, { pkg, plays: 2_140, publishedAt: published, seed: true })
    s.budgets.set(pkg.id, { packageId: pkg.id, remaining: 0, perBuyerCap: 1 })
  }
}

/** Called once by fixtures.ts with its builders (avoids an import cycle). */
export function installSellerFixtures(deps: SellerFixtureDeps) {
  registerSeed((s) => seedSellers(s, deps))
}
