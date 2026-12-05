import { Suspense } from "react"

import { GamesFeed } from "@/components/buyer/feed"
import { PhoneFrame } from "@/components/phone-frame"

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>

// /games?start=<packageId> opens the feed on that game.
export default function GamesPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <PhoneFrame>
      <Suspense fallback={<div className="h-full bg-sky-300" />}>
        <Feed searchParams={searchParams} />
      </Suspense>
    </PhoneFrame>
  )
}

async function Feed({ searchParams }: { searchParams: SearchParams }) {
  const { start } = await searchParams
  return <GamesFeed start={typeof start === "string" ? start : undefined} />
}
