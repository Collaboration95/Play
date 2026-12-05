"use client"

import { useEffect, useState } from "react"
import { AnimatePresence, motion } from "motion/react"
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
  const failed = steps.slice(0, shown).some((s) => s.status === "failed")
  const pct = steps.length ? Math.round((Math.min(shown, steps.length) / steps.length) * 100) : 0

  return (
    <Ai>
      <span className="block w-60 space-y-2.5" aria-live="polite">
        <span className="flex items-center justify-between gap-2 font-medium">
          <span>{finished ? (failed ? "Build hit a problem" : card.title) : "Building your game..."}</span>
          <span className={cn("text-xs tabular-nums", failed ? "text-destructive" : "text-muted-foreground")}>
            {Math.min(shown, steps.length)}/{steps.length}
          </span>
        </span>
        <span className="block h-1 overflow-hidden rounded-full bg-muted">
          <motion.span
            className={cn("block h-full rounded-full", failed ? "bg-destructive" : finished ? "bg-success" : "bg-primary")}
            initial={{ width: 0 }}
            animate={{ width: `${pct}%` }}
            transition={{ duration: 0.5, ease: "easeOut" }}
          />
        </span>
        {steps.map((s, i) => (
          <motion.span
            key={s.id}
            className="flex items-start gap-2 text-xs"
            initial={{ opacity: 0, x: -4 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.05 }}
          >
            <AnimatePresence mode="wait" initial={false}>
              {i < shown ? (
                <motion.span
                  key="done"
                  initial={{ scale: 0.4, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: "spring", stiffness: 600, damping: 22 }}
                  className={cn(
                    "flex size-4 shrink-0 items-center justify-center rounded-full text-white",
                    s.status === "passed" ? "bg-success" : "bg-destructive"
                  )}
                >
                  {s.status === "passed" ? <Check className="size-3" /> : <X className="size-3" />}
                </motion.span>
              ) : i === shown ? (
                <span key="run" className="size-4 shrink-0 animate-spin rounded-full border-2 border-sky-100 border-t-sky-500" />
              ) : (
                <span key="todo" className="size-4 shrink-0 rounded-full border-2" />
              )}
            </AnimatePresence>
            <span className={cn(i > shown && "text-muted-foreground", i === shown && "font-medium")}>
              {s.title}
              {i < shown && s.status === "failed" && s.detail && (
                <span className="block text-[11px] text-destructive">{s.detail}</span>
              )}
            </span>
          </motion.span>
        ))}
        {finished && card.body && <span className="block text-xs text-muted-foreground">{card.body}</span>}
      </span>
    </Ai>
  )
}
