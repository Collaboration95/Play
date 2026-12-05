// Presentation lookups for the buyer screens. Visual data (emoji, gradient, social numbers) is keyed by
// productId from the sample catalogue, with fallbacks for products sellers publish during the demo.
import type { FeedItem } from "@/lib/contracts/buyer"
import type { GamePackage, GameTemplate } from "@/lib/contracts/harness-types"
import { products, templates } from "@/lib/mock-data"

export type Tone = "sky" | "sunset" | "lilac"

export const TEMPLATE_TONE: Record<GameTemplate, Tone> = {
  "perfect-fill": "sky",
  "cap-toss": "sunset",
  "case-match": "lilac",
}

export const templateName = (id: string | null | undefined) =>
  templates.find((t) => t.id === id)?.name ?? "Mini game"

export function productLook(productId: string) {
  const p = products.find((x) => x.productId === productId)
  return {
    emoji: p?.emoji ?? "🛍️",
    gradient: p?.gradient ?? "from-orange-200 to-rose-400",
    pdpGradient: p?.productId === "bottle-001" ? "from-sky-100 to-sky-300" : (p?.gradient ?? "from-orange-100 to-rose-200"),
    seller: p?.seller ?? "Shopee Seller",
    stock: p?.stock,
  }
}

type Meta = {
  tag: string
  playingNow: string
  likes: string
  comments: string
  friends: string[]
  friendsLine: string
  topScore: string
  endsIn: string
  rating: string
  sold: string
}

// Sample social numbers for the seeded demo products (not real metrics).
const META: Record<string, Meta> = {
  "bottle-001": {
    tag: "Trending #1", playingNow: "214 playing now", likes: "1.2k", comments: "86",
    friends: ["AI", "WK", "NS"], friendsLine: "Aina + 12 friends won", topScore: "Top score 100%",
    endsIn: "Ends in 2d", rating: "4.9", sold: "2.3k sold",
  },
  "cap-001": {
    tag: "New this week", playingNow: "98 playing now", likes: "840", comments: "41",
    friends: ["JL", "MH"], friendsLine: "Jia Ling + 4 friends", topScore: "Top score 5 of 5",
    endsIn: "Ends in 5d", rating: "4.8", sold: "1.1k sold",
  },
  "case-001": {
    tag: "Just for fun", playingNow: "57 playing now", likes: "390", comments: "18",
    friends: ["RZ"], friendsLine: "Rizal played this", topScore: "Top score 3 of 3",
    endsIn: "Always on", rating: "4.7", sold: "860 sold",
  },
}

const compact = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k` : String(n))

export function feedMeta(item: FeedItem): Meta {
  const known = META[item.pkg.productId]
  if (known) return known
  return {
    tag: item.seed ? "Featured" : "Just launched",
    playingNow: `${Math.max(1, Math.round(item.plays / 6))} playing now`,
    likes: compact(Math.round(item.plays * 0.9)),
    comments: compact(Math.round(item.plays * 0.06)),
    friends: ["SH"],
    friendsLine: item.plays ? `${compact(item.plays)} plays so far` : "Be the first to play",
    topScore: "Top score 100%",
    endsIn: "Ends in 7d",
    rating: "4.8",
    sold: "New",
  }
}

export function productMeta(productId: string) {
  const m = META[productId]
  return { rating: m?.rating ?? "4.8", sold: m?.sold ?? "New" }
}

export const hasReward = (pkg: GamePackage, rewardRemaining: number | null) =>
  pkg.reward.type === "voucher" && rewardRemaining !== null

export const formatPrice = (n: number, currency = "MYR") =>
  currency === "MYR" ? `RM${n.toFixed(2)}` : `${currency} ${n.toFixed(2)}`

/** "RM5" style amount for voucher copy. */
export const money = (n: number, currency = "MYR") => (currency === "MYR" ? `RM${n}` : `${currency} ${n}`)
