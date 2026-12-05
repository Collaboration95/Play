import { Suspense } from "react"

import { StudioThread } from "@/components/seller/studio-thread"
import { products } from "@/lib/mock-data"

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>

/** Demo mode (?demo=1): hero product + preset goal, session auto-starts with no product pick. */
const DEMO_PRODUCT_ID = "bottle-001"
const DEMO_GOAL = "Help shoppers understand our 500ml size"

/** Chat-first seller studio: /seller/studio?productId=...&goal=...[&n=...] or /seller/studio?demo=1 */
export default function SellerStudioPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense>
      <Studio searchParams={searchParams} />
    </Suspense>
  )
}

async function Studio({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)
  const demo = one(sp.demo) === "1"
  const productId = demo ? DEMO_PRODUCT_ID : one(sp.productId) || products[0].productId
  const goal = demo ? DEMO_GOAL : one(sp.goal)
  // key: a new product/goal (or a "Create another" nonce `n`) starts a fresh studio session.
  const nonce = one(sp.n) ?? ""
  return <StudioThread key={`${demo ? "demo:" : ""}${productId}:${goal ?? ""}:${nonce}`} productId={productId} goal={goal} />
}
