"use client"

import Link from "next/link"
import { ArrowRight } from "lucide-react"

import { Button } from "@/components/ui/button"

import { Ai } from "../chat-primitives"

export function PublishedCard({
  packageId,
  feedPosition,
  gameName,
}: {
  packageId: string
  feedPosition: number
  gameName?: string
}) {
  return (
    <Ai>
      <span className="block">
        🎉 <b>{gameName ?? "Your game"}</b> is live in the playable feed
        {feedPosition > 0 ? ` (slot #${feedPosition})` : ""}.
      </span>
      <span className="mt-2 flex flex-wrap gap-2">
        <Button asChild size="sm" className="rounded-full">
          <Link href={`/games?start=${encodeURIComponent(packageId)}`}>
            See it in the feed <ArrowRight />
          </Link>
        </Button>
        <Button asChild size="sm" variant="outline" className="rounded-full">
          <Link href="/seller/library">Back to library</Link>
        </Button>
      </span>
    </Ai>
  )
}
