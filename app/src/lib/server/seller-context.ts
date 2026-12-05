// Server-side product + seller context for the chat layer. OWNER: chat worktree. Signatures are the contract
// used by the harness bridge and the mock chat engine: keep them.
// Context always comes from the app store (never from client-sent data).
import type { ProductContext, SellerProfile, SellerSessionContext } from '../contracts/seller-context'
import { sessionActions } from './bus'
import { store } from './store'
import { MEI_SHOP_NAME } from '../mock-data'

export const DEFAULT_SHOP_ID = 'shop-demo'

/** Built-in demo seller, used when store().sellers has no profile for the shop. */
export const DEFAULT_SELLER: SellerProfile = {
  shopId: DEFAULT_SHOP_ID,
  shopName: MEI_SHOP_NAME,
  ownerName: 'Mei',
  tier: 'Mall',
  mainCategory: 'Home & Living',
  region: 'MY',
  audience: 'students and office workers, 18-30',
  followers: 12_400,
  rating: 4.8,
  pastCampaigns: [
    { name: '9.9 Mega Sale voucher', kind: 'voucher', startedAt: '2026-09-09', voucherValue: 5, redemptions: 312, conversionLiftPct: 14 },
    { name: 'Weekend flash sale', kind: 'flash_sale', startedAt: '2026-10-18', ctrLiftPct: 9, conversionLiftPct: 6 },
  ],
  voucherNorms: { typicalValue: 5, maxValue: 15, typicalQuantity: 100, monthlyBudget: 1_500, currency: 'MYR' },
}

export function getProductContext(productId: string): ProductContext {
  const st = store()
  const enriched = st.productContext.get(productId)
  if (enriched) return enriched
  const p = st.products.get(productId)
  if (!p) throw new Error(`Unknown productId ${productId}`)
  return {
    productId: p.productId,
    title: p.productName,
    price: p.price,
    currency: p.currency,
    category: 'General',
    images: [p.imageUrl],
    features: [...p.productFeatures],
    specs: {},
    variants: [],
    stock: p.stock ?? 100,
    rating: 4.8,
    ratingCount: 120,
    sold: 500,
    storefrontUrl: p.storefrontUrl,
  }
}

export function getSellerProfile(shopId: string): SellerProfile {
  return store().sellers.get(shopId) ?? (shopId === DEFAULT_SHOP_ID ? DEFAULT_SELLER : { ...DEFAULT_SELLER, shopId })
}

/** Product (from the session's productId) + seller (session.shopId or DEFAULT_SHOP_ID) + prior card answers. */
export function getSellerSessionContext(sessionId: string): SellerSessionContext {
  const st = store()
  const s = st.sessions.get(sessionId)
  if (!s) throw new Error(`Unknown sessionId ${sessionId}`)

  const priorAnswers: SellerSessionContext['priorAnswers'] = []
  const seen = new Set<string>()
  for (const ask of st.asks.values()) {
    if (ask.sessionId !== sessionId || !ask.answer) continue
    seen.add(ask.requestId)
    priorAnswers.push({ cardId: ask.requestId, kind: ask.card.kind, question: ask.card.title, answer: ask.answer, at: ask.answeredAt ?? ask.createdAt })
  }
  for (const a of sessionActions(sessionId)) {
    if (a.action.type !== 'card' || seen.has(a.action.answer.cardId)) continue
    seen.add(a.action.answer.cardId)
    priorAnswers.push({ cardId: a.action.answer.cardId, kind: a.action.answer.kind, answer: a.action.answer, at: a.at })
  }
  priorAnswers.sort((x, y) => x.at - y.at)

  return {
    sessionId,
    product: getProductContext(s.productId),
    seller: getSellerProfile(s.shopId ?? DEFAULT_SHOP_ID),
    sellerGoal: s.sellerGoal,
    priorAnswers,
  }
}
