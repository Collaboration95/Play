import { Suspense } from "react"

import { ProductScreen } from "@/components/buyer/product"
import { PhoneFrame } from "@/components/phone-frame"

type Params = Promise<{ productId: string }>
type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>

// /product/[productId]?game=<template>&consolation=1
export default function ProductPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <PhoneFrame>
      <Suspense fallback={<div className="h-full bg-muted/40" />}>
        <Product params={params} searchParams={searchParams} />
      </Suspense>
    </PhoneFrame>
  )
}

async function Product({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const [{ productId }, sp] = await Promise.all([params, searchParams])
  const game = typeof sp.game === "string" ? sp.game : undefined
  return (
    <ProductScreen
      key={productId}
      productId={decodeURIComponent(productId)}
      game={game}
      consolation={sp.consolation === "1"}
    />
  )
}
