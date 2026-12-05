import { Suspense } from "react"

import { StudioThread } from "@/components/seller/studio-thread"
import { products } from "@/lib/mock-data"

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>

/** Chat-first seller studio: /seller/studio?productId=...&goal=...[&n=...] */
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
  const productId = one(sp.productId) || products[0].productId
  const goal = one(sp.goal)
  // key: a new product/goal (or a "Create another" nonce `n`) starts a fresh studio session.
  const nonce = one(sp.n) ?? ""
  return <StudioThread key={`${productId}:${goal ?? ""}:${nonce}`} productId={productId} goal={goal} />
}
