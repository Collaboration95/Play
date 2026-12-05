"use client"

import Link from "next/link"
import { ChevronRight, Gamepad2 } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { useLiveGames } from "./use-live-games"

// Prominent Game Studio entry on the Seller Centre home, with a live games line from /api/feed.
export function StudioEntryCard() {
  const { state } = useLiveGames()
  const live =
    state.status === "ready"
      ? state.liveCount > 0
        ? `${state.liveCount} live ${state.liveCount === 1 ? "game" : "games"} · ${state.totalPlays.toLocaleString()} plays`
        : "No live games yet. Create your first one."
      : state.status === "loading"
        ? "Checking live games..."
        : null

  return (
    <Link href="/seller/library" className="block" data-testid="game-studio-entry">
      <Card className="gap-0 overflow-hidden rounded-2xl border-primary/30 bg-gradient-to-r from-orange-50 to-amber-50 py-0">
        <CardContent className="flex items-center gap-3 p-4">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Gamepad2 className="size-6" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 font-bold">
              Game Studio <Badge className="h-4 px-1.5 text-[9px]">NEW</Badge>
            </p>
            <p className="text-sm text-muted-foreground">Turn your products into playable shopping games with AI.</p>
            {live && (
              <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-primary">
                {state.status === "ready" && state.liveCount > 0 && (
                  <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" />
                )}
                {live}
              </p>
            )}
          </div>
          <ChevronRight className="size-5 shrink-0 text-primary" />
        </CardContent>
      </Card>
    </Link>
  )
}
