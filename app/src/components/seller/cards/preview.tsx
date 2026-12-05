"use client"

import { useState } from "react"
import { motion } from "motion/react"
import { Eye, Pencil, RotateCcw } from "lucide-react"

import { GameStage } from "@/components/game-visual"
import { GameHost } from "@/components/game/GameHost"
import type { GamePackage } from "@/lib/contracts/harness-types"
import { cn } from "@/lib/utils"

import { CardShell } from "../chat-primitives"
import { templateTone } from "./template-picker"

/** Edits the mock and real engines both understand as plain text, picked to differ from the current setup. */
function editChips(pkg: GamePackage): { label: string; text: string }[] {
  const d = pkg.gameConfig.difficulty
  const s = pkg.gameConfig.durationSeconds
  const chips = [
    d === "hard" ? { label: "Easier", text: "Make it easier" } : { label: "Harder", text: "Make it harder" },
    s === 30 ? { label: "15s", text: "Make it 15 seconds" } : { label: "30s", text: "Make it 30 seconds" },
  ]
  if (pkg.reward.type === "voucher") chips.push({ label: "No reward", text: "No reward" })
  if (pkg.gameTemplate === "perfect-fill") chips.push({ label: "Target 500ml", text: "Set the target to 500ml" })
  return chips
}

/**
 * Inline playable preview. Used for both `data-preview` parts and `preview` cards. Replay remounts the
 * host for a fresh local preview session; Edit chips send a text edit the engine applies and re-previews.
 */
export function PreviewCard({
  gamePackage,
  title,
  onEdit,
  editDisabled,
  stale,
}: {
  gamePackage: GamePackage
  title?: string
  onEdit?: (text: string) => void
  editDisabled?: boolean
  /** True when a newer preview replaced this one. */
  stale?: boolean
}) {
  const [run, setRun] = useState(0)
  const tone = templateTone[gamePackage.gameTemplate] ?? "sky"
  // A newer preview exists further down: keep this one as a compact, non-running row.
  if (stale)
    return (
      <CardShell>
        <p className="flex items-center gap-1.5 rounded-xl border border-dashed bg-background/60 px-3 py-2 text-xs text-muted-foreground">
          <Eye className="size-3.5 shrink-0" />
          <span className="truncate">
            Earlier preview · {gamePackage.gameConfig.durationSeconds}s · {gamePackage.gameConfig.difficulty}
          </span>
        </p>
      </CardShell>
    )
  return (
    <CardShell className="space-y-2">
      <div className="flex items-center justify-between px-0.5 text-xs">
        <span className="flex items-center gap-1.5 font-medium text-muted-foreground">
          <Eye className="size-3.5" /> {title ?? "Preview"}
        </span>
        <button
          type="button"
          onClick={() => setRun((r) => r + 1)}
          className="flex items-center gap-1 rounded-full px-2 py-1 font-semibold text-primary hover:bg-accent"
          aria-label="Replay preview"
        >
          <RotateCcw className="size-3.5" /> Replay
        </button>
      </div>
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ type: "spring", stiffness: 300, damping: 30 }}
      >
        <GameStage tone={tone} className="h-[340px] rounded-2xl shadow-sm ring-1 ring-black/5">
          <GameHost
            key={`${gamePackage.id}:${run}`}
            pkg={gamePackage}
            mode="preview"
                        autoStartMs={4000}
            className="aspect-auto h-full"
          />
          <span className="pointer-events-none absolute right-2 bottom-2 rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-semibold text-white">
            Preview · not live
          </span>
        </GameStage>
      </motion.div>
      {onEdit && (
        <div className="no-scrollbar -mr-3 flex items-center gap-1.5 overflow-x-auto pr-3">
          <span className="flex shrink-0 items-center gap-1 text-[11px] font-medium text-muted-foreground">
            <Pencil className="size-3" /> Edit
          </span>
          {editChips(gamePackage).map((c) => (
            <button
              key={c.label}
              type="button"
              disabled={editDisabled}
              onClick={() => onEdit(c.text)}
              className={cn(
                "h-7 shrink-0 rounded-full border bg-background px-3 text-xs font-medium transition-colors",
                "hover:border-primary hover:text-primary active:scale-95 disabled:pointer-events-none disabled:opacity-50"
              )}
            >
              {c.label}
            </button>
          ))}
        </div>
      )}
    </CardShell>
  )
}
