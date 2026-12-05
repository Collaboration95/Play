"use client"

// PLACEHOLDER so the seller studio compiles. Replaced by the real GameHost at merge.
import { GameStage, GameVisual } from "@/components/game-visual"
import type { CompleteResponse } from "@/lib/contracts/game-context"
import type { GamePackage } from "@/lib/contracts/harness-types"
import { cn } from "@/lib/utils"

export function GameHost({
  pkg,
  className,
}: {
  pkg: GamePackage
  mode: "preview" | "play"
  autoStartMs?: number
  onResult?: (r: CompleteResponse) => void
  className?: string
}) {
  return (
    <GameStage className={cn("rounded-2xl", className)}>
      <div className="flex h-full items-center justify-center">
        <GameVisual template={pkg.gameTemplate} />
      </div>
    </GameStage>
  )
}
