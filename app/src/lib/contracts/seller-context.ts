// Server-side context the chat layer gets about the session: the product the seller picked in the library and the
// logged-in seller's profile. Always sourced from the app store, never from client-sent data.

export interface ProductContext {
  productId: string
  title: string
  price: number
  originalPrice?: number
  currency: string
  category: string
  images: string[]
  features: string[]                      // short selling points (same as ProductItem.productFeatures)
  specs: Record<string, string>           // e.g. { Capacity: '500 ml', Material: 'Tritan' }
  variants: { id: string; label: string; stock: number }[]
  stock: number
  rating: number                          // 0-5
  ratingCount: number
  sold: number
  storefrontUrl: string
  shopId?: string                         // owning seller shop (SellerProfile.shopId)
  // Fields Guru's playables generator uses (origin/feat/playables products.json):
  shop?: string                           // shop display name
  color?: string                          // main product colour, hex
  accent?: string                         // accent colour, hex
  logoText?: string                       // short brand text drawn in-game
  colorVariants?: { name: string; color: string }[]
  photo?: string                          // primary product photo URL
  blurb?: string                          // one-line pitch
}

export interface SellerCampaign {
  name: string
  kind: 'voucher' | 'flash_sale' | 'game' | 'bundle'
  startedAt: string                       // ISO date
  voucherValue?: number
  redemptions?: number
  ctrLiftPct?: number
  conversionLiftPct?: number
}

export interface SellerProfile {
  shopId: string
  shopName: string
  ownerName?: string                      // seller's first name, for greetings (e.g. 'Mei')
  tier: 'Mall' | 'Preferred' | 'Standard'
  mainCategory: string
  region: string                          // e.g. 'MY'
  audience: string                        // e.g. 'students and office workers, 18-30'
  followers: number
  rating: number
  pastCampaigns: SellerCampaign[]
  voucherNorms: { typicalValue: number; maxValue: number; typicalQuantity: number; monthlyBudget: number; currency: string }
}

/** What get_seller_context returns and what session_start carries. */
export interface SellerSessionContext {
  sessionId: string
  product: ProductContext
  seller: SellerProfile
  sellerGoal: string
  priorAnswers: { cardId: string; kind: string; question?: string; answer: unknown; at: number }[]
}
