"use client"

import { useEffect, useState } from "react"
import { Check, X } from "lucide-react"

import type { ProgressCard as ProgressCardT } from "@/lib/contracts/chat-cards"
import { cn } from "@/lib/utils"

import { Ai } from "../chat-primitives"

/**
 * Build progress. The harness reports finished steps; we reveal them one by one so the seller sees the
 * build happen. If the server streams updated versions of the same card, new steps keep revealing.
 */
export function ProgressCard({ card }: { card: ProgressCardT }) {
  const [shown, setShown] = useState(0)
  const steps = card.steps
  useEffect(() => {
    if (shown >= steps.length) return
    const t = setTimeout(() => setShown((d) => d + 1), 900)
    return () => clearTimeout(t)
  }, [shown, steps.length])

  const finished = steps.length > 0 && shown >= steps.length
  const failed = steps.some((s) => s.status === "failed")

  return (
    <Ai>
      <span className="block w-56 space-y-2">
        <span className="block font-medium">
          {finished ? (failed ? "Build hit a problem" : card.title) : "Building your game..."}
        </span>
        {steps.map((s, i) => (
          <span key={s.id} className="flex items-start gap-2 text-xs">
            {i < shown ? (
              s.status === "passed" ? (
                <span className="flex size-4 shrink-0 items-center justify-center rounded-full bg-success text-white">
                  <Check className="size-3" />
                </span>
              ) : (
                <span className="flex size-4 shrink-0 items-center justify-center rounded-full bg-destructive text-white">
                  <X className="size-3" />
                </span>
              )
            ) : i === shown ? (
              <span className="size-4 shrink-0 animate-spin rounded-full border-2 border-sky-100 border-t-sky-500" />
            ) : (
              <span className="size-4 shrink-0 rounded-full border-2" />
            )}
            <span className={cn(i > shown && "text-muted-foreground")}>
              {s.title}
              {i < shown && s.status === "failed" && (
                <span className="block text-[11px] text-destructive">{s.detail}</span>
              )}
            </span>
          </span>
        ))}
        {finished && card.body && <span className="block text-xs text-muted-foreground">{card.body}</span>}
      </span>
    </Ai>
  )
}
