"use client"

import { useRef, useState } from "react"
import { Check, Pencil, Sparkles } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter } from "@/components/ui/card"
import { Textarea } from "@/components/ui/textarea"
import type { PlanCard as PlanCardT } from "@/lib/contracts/chat-cards"
import { cn } from "@/lib/utils"

import { CardShell } from "../chat-primitives"
import type { CardProps } from "./types"

/** confirm_plan: plan title + cue, chips, Approve (primary) / Edit (secondary, opens a note). */
export function PlanCard({ card, answered, disabled, onAnswer }: CardProps<PlanCardT>) {
  const [editing, setEditing] = useState(false)
  const [note, setNote] = useState("")
  const sent = useRef(false)
  const done = answered?.kind === "plan" ? answered : undefined
  const locked = !!done || !!disabled

  const answer = (value: "approve" | "edit", label: string, n?: string) => {
    if (sent.current) return
    sent.current = true
    onAnswer({ cardId: card.cardId, kind: "plan", value, ...(n ? { note: n } : {}) }, label)
  }

  const approve = card.options.find((o) => o.value === "approve")
  const edit = card.options.find((o) => o.value === "edit")

  if (done) {
    return (
      <CardShell>
        <Card className="gap-1 rounded-2xl py-3 opacity-80">
          <CardContent className="space-y-1 px-4 text-xs">
            <p className="flex justify-between gap-2">
              <span className="min-w-0 truncate text-muted-foreground">{card.plan.copy.title}</span>
              <span className="flex items-center gap-1 text-right font-medium text-primary">
                {done.value === "approve" ? <Check className="size-3.5" /> : <Pencil className="size-3.5" />}
                {done.value === "approve" ? "Approved" : "Edit requested"}
              </span>
            </p>
            {done.note && <p className="text-muted-foreground">&ldquo;{done.note}&rdquo;</p>}
          </CardContent>
        </Card>
      </CardShell>
    )
  }

  return (
    <CardShell>
      <Card className={cn("gap-3 rounded-2xl py-4 shadow-sm", locked && "pointer-events-none opacity-70")}>
        <CardContent className="space-y-3 px-4">
          <div className="space-y-1">
            <p className="flex items-center gap-2 text-[11px] font-medium tracking-wide text-primary uppercase">
              <Sparkles className="size-3.5" /> {card.title}
            </p>
            <p className="text-base font-semibold leading-tight">{card.plan.copy.title}</p>
            <p className="text-xs text-muted-foreground">{card.plan.copy.cueText}</p>
            {card.body && <p className="pt-1 text-xs text-muted-foreground">{card.body}</p>}
          </div>
          {card.chips.length > 0 && (
            <div className="grid grid-cols-2 gap-2">
              {card.chips.map((c, i) => (
                <div key={`${c.label}-${i}`} className="min-w-0 rounded-xl border bg-accent/40 px-2.5 py-2">
                  <span className="block text-[10px] text-muted-foreground">{c.label}</span>
                  <span className="block truncate text-[13px] font-semibold tracking-tight" title={c.value}>
                    {c.value}
                  </span>
                </div>
              ))}
            </div>
          )}
          {editing && (
            <div className="space-y-2">
              <Textarea
                autoFocus
                aria-label="What should change?"
                placeholder="What should change? e.g. make the reward RM10"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="min-h-16 rounded-xl"
              />
              <div className="flex gap-2">
                <Button variant="ghost" className="h-9 flex-1 rounded-xl" onClick={() => setEditing(false)}>
                  Cancel
                </Button>
                <Button
                  className="h-9 flex-1 rounded-xl"
                  disabled={!note.trim()}
                  onClick={() => answer("edit", `Edit plan: ${note.trim()}`, note.trim())}
                >
                  Send changes
                </Button>
              </div>
            </div>
          )}
        </CardContent>
        {!editing && (
          <CardFooter className="gap-2 px-4">
            {edit && (
              <Button variant="outline" className="h-10 flex-1 rounded-xl" onClick={() => setEditing(true)}>
                <Pencil /> {edit.label}
              </Button>
            )}
            <Button className="h-10 flex-1 rounded-xl" onClick={() => answer("approve", approve?.label ?? "Approve")}>
              <Check /> {approve?.label ?? "Approve"}
            </Button>
          </CardFooter>
        )}
      </Card>
    </CardShell>
  )
}
