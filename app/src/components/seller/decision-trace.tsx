"use client"

import { useState } from "react"
import { ChevronDown, ShieldAlert, ShieldCheck } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import type { Answer, DecisionTrace } from "@/lib/contracts/harness-types"
import { cn } from "@/lib/utils"

// Ported from Raqmi's web/ decision-trace card: the harness's six decision gates, collapsed by default.

const GATE_LABEL: Record<string, string> = {
  policy_safe: "Policy safe",
  fits_template: "Fits a template",
  needs_clarification: "Needs clarifying",
  game_template: "Game",
  difficulty: "Difficulty",
  duration: "Length",
}

function metric(a: Answer) {
  if (a.type === "predicate") return `${Math.round((a.probability ?? 0) * 100)}%`
  if (a.type === "choice") return `${a.choice ?? "-"} · ${Math.round((a.confidence ?? 0) * 100)}%`
  return "refused"
}

function passed(a: Answer) {
  if (a.type === "predicate") return a.name === "needs_clarification" ? (a.probability ?? 1) < 0.5 : (a.probability ?? 0) >= 0.5
  const min = a.name === "game_template" ? 0.65 : 0
  return a.type === "choice" && a.choice !== "other" && (a.confidence ?? 0) >= min
}

export function DecisionTraceStrip({ trace }: { trace: DecisionTrace }) {
  const [open, setOpen] = useState(false)
  const blocked = !trace.policySafe || !trace.fitsTemplate
  const manual = trace.requiresManualTemplatePick
  const label = blocked ? "Blocked" : manual ? "Seller picks game" : "Safe to build"

  return (
    <div className={cn("border-b px-3 py-1.5 text-xs", blocked ? "bg-red-50" : "bg-emerald-50/60")}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center gap-1.5 text-left"
      >
        {blocked ? <ShieldAlert className="size-4 text-destructive" /> : <ShieldCheck className="size-4 text-emerald-600" />}
        <span className="font-semibold">AI checks</span>
        <Badge
          variant="secondary"
          className={cn(
            "h-4 px-1.5 text-[10px] font-bold",
            blocked ? "bg-red-100 text-red-700" : manual ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"
          )}
        >
          {label}
        </Badge>
        <span className="ml-auto flex items-center gap-0.5 text-[11px] text-muted-foreground">
          {trace.answers.filter(passed).length}/{trace.answers.length} passed
          <ChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} />
        </span>
      </button>
      {open && (
        <div className="grid grid-cols-2 gap-1.5 pt-2 pb-1">
          {trace.answers.map((a) => {
            const ok = passed(a)
            return (
              <div key={a.name} className="flex flex-col rounded-lg border bg-background px-2 py-1">
                <span className="text-[10px] text-muted-foreground">{GATE_LABEL[a.name] ?? a.name}</span>
                <span className={cn("text-[11px] font-semibold", ok ? "text-emerald-700" : "text-red-600")}>{metric(a)}</span>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
