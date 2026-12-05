"use client"

import { Check, Pencil, Rocket, Sparkles, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter } from "@/components/ui/card"
import type { DecisionCard as DecisionCardT } from "@/lib/contracts/chat-cards"
import { cn } from "@/lib/utils"

import { CardShell } from "../chat-primitives"
import { planLine, type Plan } from "../plan"
import type { CardProps } from "./types"

const icons = { confirm: null, cancel: X, edit: Pencil } as const

export function DecisionCard({
  card,
  answered,
  disabled,
  onAnswer,
  latestPlan,
}: CardProps<DecisionCardT> & { latestPlan?: Plan | null }) {
  const locked = !!answered || disabled
  const Lead = card.action === "publish" ? Rocket : Sparkles
  const chosen = answered?.kind === "decision" ? card.options.find((o) => o.value === answered.value) : undefined
  const summary = card.body ?? (latestPlan ? planLine(latestPlan) : "")

  return (
    <CardShell>
      <Card className={cn("gap-3 rounded-2xl py-4 shadow-sm", locked && "pointer-events-none opacity-70")}>
        <CardContent className="space-y-1 px-4 text-sm">
          <p className="flex items-center gap-2 font-semibold">
            <Lead className="size-4 text-primary" /> {card.title}
          </p>
          {summary && <p className="text-xs text-muted-foreground">{summary}</p>}
          {chosen && (
            <p className="flex items-center gap-1 pt-1 text-xs font-medium text-primary">
              <Check className="size-3.5" /> {chosen.label}
            </p>
          )}
        </CardContent>
        {!locked && (
          <CardFooter className="gap-2 px-4">
            {card.options.map((o) => {
              const primary = (o.style ?? (o.value === "confirm" ? "primary" : "secondary")) === "primary"
              const Icon = o.value === "confirm" ? Lead : icons[o.value]
              return (
                <Button
                  key={o.value}
                  variant={primary ? "default" : "outline"}
                  className="h-10 flex-1 rounded-xl"
                  onClick={() => onAnswer({ cardId: card.cardId, kind: "decision", value: o.value }, o.label)}
                >
                  {Icon && <Icon />} {o.label}
                </Button>
              )
            })}
          </CardFooter>
        )}
      </Card>
    </CardShell>
  )
}
