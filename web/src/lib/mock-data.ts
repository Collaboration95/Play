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

export const products: Product[] = [
  {
    productId: "bottle-001",
    productName: "750ml Water Bottle",
    emoji: "💧",
    gradient: "from-sky-300 to-sky-500",
    productFeatures: ["750ml", "Leakproof", "BPA-free"],
    price: 30,
    currency: "MYR",
    seller: "HydroHaus",
    stock: 240,
  },
  {
    productId: "cap-001",
    productName: "Classic Baseball Cap",
    emoji: "🧢",
    gradient: "from-amber-200 to-orange-400",
    productFeatures: ["Adjustable", "Cotton twill", "5 colours"],
    price: 25,
    currency: "MYR",
    seller: "KL Streetwear",
    stock: 120,
  },
  {
    productId: "case-001",
    productName: "Shockproof Phone Case",
    emoji: "📱",
    gradient: "from-violet-300 to-fuchsia-400",
    productFeatures: ["Drop-tested 2m", "MagSafe ready", "Slim"],
    price: 39,
    currency: "MYR",
    seller: "CaseCraft",
    stock: 85,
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
    sellerGoal: "Help shoppers discover its 750ml capacity",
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
    cue: "Match the colour",
    plays: 907,
  },
  {
    campaignId: "cmp-case",
    product: products[2],
    sellerGoal: "Prove the 2m drop protection",
    gameTemplate: "case-match",
    gameConfig: { durationSeconds: 20, difficulty: "easy" },
    reward: null,
    cue: "Catch it in time",
    plays: 512,
  },
]

export const templateById = (id: TemplateId) => templates.find((t) => t.id === id)!

export const formatPrice = (n: number) => `RM${n.toFixed(2)}`
