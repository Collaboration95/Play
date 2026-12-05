"use client"

import { GameHost } from "@/components/game/GameHost"
import type { GamePackage } from "@/lib/contracts/harness-types"

import { CardShell } from "../chat-primitives"

/** Inline playable preview. Used for both `data-preview` parts and `preview` cards. */
export function PreviewCard({ gamePackage, title }: { gamePackage: GamePackage; title?: string }) {
  return (
    <CardShell className="space-y-1.5">
      {title && <p className="text-xs font-medium text-muted-foreground">{title}</p>}
      <GameHost pkg={gamePackage} mode="preview" className="h-[300px] rounded-2xl" />
    </CardShell>
  )
}
