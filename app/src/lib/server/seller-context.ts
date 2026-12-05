// Server-side product + seller context for the chat layer. OWNER: chat worktree. Signatures are the contract
// used by the harness bridge and the mock chat engine: keep them.
import type { ProductContext, SellerProfile, SellerSessionContext } from '../contracts/seller-context'

export const DEFAULT_SHOP_ID = 'shop-demo'

class NotImplemented extends Error { constructor(fn: string) { super(`seller-context.${fn} not implemented yet`) } }

export function getProductContext(productId: string): ProductContext { void productId; throw new NotImplemented('getProductContext') }
export function getSellerProfile(shopId: string): SellerProfile { void shopId; throw new NotImplemented('getSellerProfile') }
/** Product (from the session's productId) + seller (session.shopId or DEFAULT_SHOP_ID) + prior card answers. */
export function getSellerSessionContext(sessionId: string): SellerSessionContext { void sessionId; throw new NotImplemented('getSellerSessionContext') }
