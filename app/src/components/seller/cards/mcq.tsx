"use client"

import { useRef, useState } from "react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import type { McqCard as McqCardT } from "@/lib/contracts/chat-cards"
import { cn } from "@/lib/utils"

import { CardShell } from "../chat-primitives"
import { AnsweredSummary, labelsOf, OptionList } from "./shared"
import type { CardProps } from "./types"

/** ask_mcq: one question. Single = radio list, multi = checkboxes with min/max. Optional free-text Other. */
export function McqCard({ card, answered, disabled, onAnswer }: CardProps<McqCardT>) {
  const [picked, setPicked] = useState<string[]>([])
  const [other, setOther] = useState("")
  const sent = useRef(false)
  const multi = card.mode === "multi"
  const min = multi ? Math.max(card.minSelect ?? 1, 0) : 1
  const max = multi ? card.maxSelect : 1

  if (answered && answered.kind === "mcq") {
    const shown = [...labelsOf(card.options, answered.values), ...(answered.other ? [answered.other] : [])].join(", ")
    return <AnsweredSummary title={card.title} rows={[{ value: shown }]} />
  }

  const o = other.trim()
  // "Other" text counts as one selection.
  const count = picked.length + (o ? 1 : 0)
  const valid = count >= Math.max(min, 1) && (max === undefined || count <= max)

  const submit = (values: string[], otherText: string) => {
    if (sent.current) return
    sent.current = true
    const ot = otherText.trim() || undefined
    const label = [...labelsOf(card.options, values), ...(ot ? [ot] : [])].join(" · ") || "Skip"
    onAnswer({ cardId: card.cardId, kind: "mcq", values, ...(ot ? { other: ot } : {}) }, label)
  }

  const rule = multi
    ? max !== undefined && max === min
      ? `pick ${max}`
      : max !== undefined
        ? `pick ${Math.max(min, 1)}-${max}`
        : min > 1
          ? `pick at least ${min}`
          : "pick any"
    : "pick one"

  return (
    <CardShell>
      <Card className={cn("gap-3 rounded-2xl py-4 shadow-sm", disabled && "pointer-events-none opacity-70")}>
        <CardHeader className="px-4">
          <Badge variant="secondary" className="w-fit text-[10px]">
            Question · {rule}
          </Badge>
          <CardTitle className="pt-1 text-base">{card.title}</CardTitle>
          {card.body && <p className="text-xs text-muted-foreground">{card.body}</p>}
        </CardHeader>
        <CardContent className="space-y-2 px-4">
          <OptionList
            id={card.cardId}
            options={card.options}
            mode={card.mode}
            value={picked}
            max={max !== undefined ? max - (o ? 1 : 0) : undefined}
            onChange={(v) => {
              setPicked(v)
              if (!multi) setOther("") // single choice: an option and Other are mutually exclusive
              // Single choice with no typed Other submits on tap, like the survey card.
              if (!multi && !card.allowOther) setTimeout(() => submit(v, ""), 250)
            }}
          />
          {card.allowOther && (
            <Input
              aria-label="Other answer"
              placeholder="Something else..."
              value={other}
              onChange={(e) => {
                setOther(e.target.value)
                if (!multi && e.target.value.trim()) setPicked([])
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && valid) submit(picked, other)
              }}
              className="h-10 rounded-xl"
            />
          )}
          {(multi || card.allowOther) && (
            <Button className="h-10 w-full rounded-xl" disabled={!valid} onClick={() => submit(picked, other)}>
              Submit
            </Button>
          )}
        </CardContent>
        <CardFooter className="justify-between px-4 text-xs text-muted-foreground">
          <span>Or just type your answer below</span>
          {!card.required && (
            <button className="font-medium text-primary" onClick={() => submit([], "")}>
              Skip
            </button>
          )}
        </CardFooter>
      </Card>
    </CardShell>
  )
}
