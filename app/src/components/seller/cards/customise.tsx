"use client"

import { useState } from "react"
import { Sparkles } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter } from "@/components/ui/card"
import type { CustomiseCard as CustomiseCardT, CustomiseField } from "@/lib/contracts/chat-cards"
import { cn } from "@/lib/utils"

import { CardShell } from "../chat-primitives"
import { DEFAULT_VOUCHER, PlanChips, type Plan, type PlanReward } from "../plan"
import type { CardProps } from "./types"

type Values = { durationSeconds?: Plan["durationSeconds"]; difficulty?: Plan["difficulty"]; reward?: PlanReward }

const cycle = <T,>(list: readonly T[], v: T | undefined) => list[(list.indexOf(v as T) + 1) % list.length]

function initialValues(fields: CustomiseField[]): Values {
  const v: Values = {}
  for (const f of fields) {
    if (f.key === "durationSeconds") v.durationSeconds = f.value
    else if (f.key === "difficulty") v.difficulty = f.value
    else v.reward = f.value
  }
  return v
}

/**
 * Customise card = the "My plan" chips + Build it. Tapping a chip cycles through the legal values the
 * harness sent; Build it answers the card with the final values. `latestPlan` (from the newest data-draft)
 * is what the collapsed card shows once answered.
 */
export function CustomiseCard({
  card,
  answered,
  disabled,
  onAnswer,
  latestPlan,
}: CardProps<CustomiseCardT> & { latestPlan?: Plan | null }) {
  const [values, setValues] = useState<Values>(() => initialValues(card.fields))
  const currency = card.fields.find((f) => f.key === "reward")?.currency ?? latestPlan?.currency ?? "MYR"
  const plan: Plan = { ...values, currency }
  const locked = !!answered || disabled

  const onCycle = (key: "durationSeconds" | "difficulty" | "reward") => {
    const field = card.fields.find((f) => f.key === key)
    if (!field) return
    if (field.key === "durationSeconds") setValues({ ...values, durationSeconds: cycle(field.options, values.durationSeconds) })
    else if (field.key === "difficulty") setValues({ ...values, difficulty: cycle(field.options, values.difficulty) })
    else if (field.key === "reward") {
      const init = field.value.type === "voucher" ? field.value : DEFAULT_VOUCHER
      setValues({ ...values, reward: values.reward?.type === "voucher" ? { type: "none" } : init })
    }
  }

  const shownPlan = answered ? (latestPlan ?? plan) : plan

  return (
    <CardShell>
      <Card className={cn("gap-3 rounded-2xl py-4", locked && "pointer-events-none opacity-70")}>
        <CardContent className="space-y-3 px-4">
          <PlanChips plan={shownPlan} onCycle={locked ? undefined : onCycle} />
        </CardContent>
        {!locked && (
          <CardFooter className="px-4">
            <Button
              className="h-11 w-full rounded-xl"
              onClick={() =>
                onAnswer(
                  { cardId: card.cardId, kind: "customise", values: { ...values } },
                  "Build it"
                )
              }
            >
              <Sparkles /> Build it
            </Button>
          </CardFooter>
        )}
      </Card>
    </CardShell>
  )
}
