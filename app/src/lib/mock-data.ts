// Sample data only. Mirrors the proposed campaign schema in the root README.
// No real products, prices, vouchers or sellers.

export type TemplateId = "perfect-fill" | "cap-toss" | "case-match"
export type Difficulty = "easy" | "medium" | "hard"

export type Product = {
  productId: string
  productName: string
  emoji: string
  gradient: string
  productFeatures: string[]
  price: number
  currency: "MYR"
  seller: string
  stock: number
  /** Optional enrichment (seed data). Images are local SVGs under /public/products/<id>/. */
  originalPrice?: number
  images?: string[]
  category?: string
  shopId: ShopId
  /** Short display name where space is tight (feed cards, chat copy). Falls back to productName. */
  shortName?: string
}

export type GameTemplate = {
  id: TemplateId
  name: string
  mechanic: string
  bestFor: string
  blurb: string
}

export type Campaign = {
  campaignId: string
  product: Product
  sellerGoal: string
  gameTemplate: TemplateId
  gameConfig: { durationSeconds: number; difficulty: Difficulty }
  reward: { type: "voucher"; value: number; quantity: number; remaining: number } | null
  cue: string
  plays: number
}

const img = (id: string, count = 3) => Array.from({ length: count }, (_, i) => `/products/${id}/${i + 1}.svg`)

/** Display name of the signed-in demo buyer. */
export const DEMO_BUYER_NAME = "Aina"

/** Demo seller's shop (Shopee Mall, owner Mei). Single source of truth: rename the shop here only. */
export const MEI_SHOP_NAME = "HydroMei Official Store"
/** Second seed shop (Preferred seller). */
export const URBANNEST_SHOP_NAME = "UrbanNest Lifestyle"

/** Seller shops. Every product below belongs to exactly one (Product.shopId); profiles are seeded server-side. */
export const shops = [
  { shopId: "shop-demo", shopName: MEI_SHOP_NAME, tier: "Mall" },
  { shopId: "shop-mall", shopName: URBANNEST_SHOP_NAME, tier: "Preferred" },
] as const
export type ShopId = (typeof shops)[number]["shopId"]

export const products: Product[] = [
  {
    productId: "bottle-001",
    productName: "750ml Water Bottle (BPA Free)",
    shortName: "750ml Water Bottle",
    emoji: "💧",
    gradient: "from-sky-200 to-sky-400",
    productFeatures: ["750ml", "BPA free", "Leakproof", "Light blue"],
    price: 30,
    originalPrice: 49.9,
    currency: "MYR",
    seller: MEI_SHOP_NAME,
    stock: 240,
    images: img("bottle-001", 8),
    category: "Drinkware",
    shopId: "shop-demo",
  },
  {
    productId: "cap-001",
    productName: "Classic Baseball Cap (Orange)",
    shortName: "Orange Baseball Cap",
    emoji: "🧢",
    gradient: "from-orange-200 to-orange-500",
    productFeatures: ["Orange", "Adjustable", "Cotton twill", "5 colours"],
    price: 25,
    originalPrice: 39,
    currency: "MYR",
    seller: URBANNEST_SHOP_NAME,
    stock: 120,
    images: img("cap-001"),
    category: "Accessories",
    shopId: "shop-mall",
  },
  {
    productId: "case-001",
    productName: "Shockproof Phone Case (Purple)",
    shortName: "Purple Phone Case",
    emoji: "📱",
    gradient: "from-violet-300 to-purple-500",
    productFeatures: ["Purple", "Drop-tested 2m", "MagSafe ready", "Slim"],
    price: 39,
    originalPrice: 59,
    currency: "MYR",
    seller: URBANNEST_SHOP_NAME,
    stock: 85,
    images: img("case-001"),
    category: "Mobile Accessories",
    shopId: "shop-mall",
  },
  {
    productId: "tumbler-001",
    productName: "600ml Coffee Tumbler",
    emoji: "☕",
    gradient: "from-stone-300 to-amber-600",
    productFeatures: ["600ml", "Spill-proof lid", "Fits car cup holders"],
    price: 45.9,
    originalPrice: 65.9,
    currency: "MYR",
    seller: MEI_SHOP_NAME,
    stock: 160,
    images: img("tumbler-001"),
    category: "Drinkware",
    shopId: "shop-demo",
  },
  {
    productId: "serum-001",
    productName: "Vitamin C Brightening Serum 30ml",
    emoji: "🧴",
    gradient: "from-amber-100 to-orange-300",
    productFeatures: ["30ml", "15% Vitamin C", "Fragrance-free"],
    price: 49.9,
    originalPrice: 79.9,
    currency: "MYR",
    seller: URBANNEST_SHOP_NAME,
    stock: 310,
    images: img("serum-001"),
    category: "Beauty",
    shopId: "shop-mall",
  },
  {
    productId: "kerepek-001",
    productName: "Kerepek Snack Box (6 flavours)",
    emoji: "🍠",
    gradient: "from-yellow-200 to-red-400",
    productFeatures: ["6 x 80g packs", "Spicy & original", "Made in Melaka"],
    price: 18.9,
    originalPrice: 24.9,
    currency: "MYR",
    seller: URBANNEST_SHOP_NAME,
    stock: 540,
    images: img("kerepek-001"),
    category: "Food & Snacks",
    shopId: "shop-mall",
  },
  {
    productId: "earbuds-001",
    productName: "Wireless Earbuds with ANC",
    emoji: "🎧",
    gradient: "from-slate-300 to-slate-600",
    productFeatures: ["Active noise cancelling", "30h battery", "4 colours"],
    price: 129,
    originalPrice: 199,
    currency: "MYR",
    seller: URBANNEST_SHOP_NAME,
    stock: 95,
    images: img("earbuds-001"),
    category: "Audio",
    shopId: "shop-mall",
  },
  {
    productId: "sneakers-001",
    productName: "Everyday Canvas Sneakers",
    emoji: "👟",
    gradient: "from-emerald-200 to-teal-500",
    productFeatures: ["Breathable canvas", "Cushioned insole", "3 colourways"],
    price: 159,
    originalPrice: 229,
    currency: "MYR",
    seller: URBANNEST_SHOP_NAME,
    stock: 60,
    images: img("sneakers-001"),
    category: "Shoes",
    shopId: "shop-mall",
  },
]

export const templates: GameTemplate[] = [
  {
    id: "perfect-fill",
    name: "Perfect Fill",
    mechanic: "Tap to stop the water at the target line",
    bestFor: "Capacity, size, volume",
    blurb: "A simple timing challenge to showcase capacity.",
  },
  {
    id: "cap-toss",
    name: "Cap Toss",
    mechanic: "Tap to throw onto a matching moving character",
    bestFor: "Colours, styles, variants",
    blurb: "A quick aiming game that shows off every colourway.",
  },
  {
    id: "case-match",
    name: "Case Match",
    mechanic: "Pick the compatible case before the phone drops",
    bestFor: "Compatibility, fit, protection",
    blurb: "A reflex game that proves the fit and protection.",
  },
]

/** Default seller goal for the hero product (seller story). */
export const DEFAULT_SELLER_GOAL = "Help shoppers discover its 750ml capacity."

/** Pitch copy for the hero Perfect Fill game (buyer story). Data-driven where the seed can carry it. */
export const HERO_GAME = {
  title: "Perfect Fill Challenge",
  subtitle: "Can you fill the bottle to 750ml?",
  idea: "Create a 20-second timing game. Tap to stop the water at 750ml.",
  bullets: ["Play a 20-second game", "Win RM5 off voucher", "Use it on this product"],
  win: { title: "Challenge Completed!", voucher: "RM5 OFF Voucher", detail: "You filled 750ml!", claim: "Claim Voucher", shop: "Shop the Product" },
  pdpApplied: "RM5 OFF voucher applied",
} as const

/** Social proof for the hero product (sample numbers). */
export const HERO_PRODUCT_STATS = { rating: 4.9, sold: 2300, soldLabel: "2.3k", badge: "Mall", imageCount: 8 } as const

export const goalPresets = [
  "Increase product awareness",
  "Drive sales this week",
  "Clear remaining stock",
  "Launch a new variant",
]

export const feed: Campaign[] = [
  {
    campaignId: "cmp-bottle",
    product: products[0],
    sellerGoal: DEFAULT_SELLER_GOAL,
    gameTemplate: "perfect-fill",
    gameConfig: { durationSeconds: 20, difficulty: "easy" },
    reward: { type: "voucher", value: 5, quantity: 100, remaining: 63 },
    cue: "Stop at 750ml",
    plays: 1284,
  },
  {
    campaignId: "cmp-cap",
    product: products[1],
    sellerGoal: "Show off all 5 colourways",
    gameTemplate: "cap-toss",
    gameConfig: { durationSeconds: 15, difficulty: "medium" },
    reward: { type: "voucher", value: 3, quantity: 200, remaining: 151 },
    cue: "Match the orange cap",
    plays: 907,
  },
  {
    campaignId: "cmp-case",
    product: products[2],
    sellerGoal: "Prove the 2m drop protection",
    gameTemplate: "case-match",
    gameConfig: { durationSeconds: 20, difficulty: "easy" },
    reward: { type: "voucher", value: 5, quantity: 100, remaining: 72 },
    cue: "Catch it in time",
    plays: 512,
  },
]

export const templateById = (id: TemplateId) => templates.find((t) => t.id === id)!

export const formatPrice = (n: number) => `RM${n.toFixed(2)}`
