import { Suspense } from "react"

import { BuyerFlow } from "@/components/buyer/flow"
import { isScreen } from "@/components/buyer/screens"

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>

// /buyer runs the whole journey. /buyer?screen=<id> opens one step directly,
// which is how the artboard frames are rendered.
export default function BuyerPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense>
      <Flow searchParams={searchParams} />
    </Suspense>
  )
}

async function Flow({ searchParams }: { searchParams: SearchParams }) {
  const { screen } = await searchParams
  const initial = typeof screen === "string" && isScreen(screen) ? screen : "home"
  return <BuyerFlow initial={initial} key={initial} />
}
