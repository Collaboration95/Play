"use client"

import { useRef, useState } from "react"
import { Check } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import type { SurveyCard as SurveyCardT } from "@/lib/contracts/chat-cards"
import { cn } from "@/lib/utils"

import { CardShell } from "../chat-primitives"
import type { CardProps } from "./types"

export function SurveyCard({ card, answered, disabled, onAnswer }: CardProps<SurveyCardT>) {
  const [picked, setPicked] = useState<string[]>([])
  const [other, setOther] = useState("")
  const sent = useRef(false)

  const labelOf = (v: string) => card.options.find((o) => o.value === v)?.label ?? v
  const submit = (values: string[], otherText?: string) => {
    if (sent.current) return
    sent.current = true
    const o = otherText?.trim() || undefined
    const label = [...values.map(labelOf), ...(o ? [o] : [])].join(" · ") || "Skip"
    onAnswer({ cardId: card.cardId, kind: "survey", values, ...(o ? { other: o } : {}) }, label)
  }

  if (answered && answered.kind === "survey") {
    const shown = [...answered.values.map(labelOf), ...(answered.other ? [answered.other] : [])].join(", ")
    return (
      <CardShell>
        <Card className="gap-1 rounded-2xl py-3 opacity-80">
          <CardContent className="space-y-1 px-4 text-xs">
            <p className="flex justify-between gap-2">
              <span className="text-muted-foreground">{card.title}</span>
              <span className="text-right font-medium">{shown || "Skipped"}</span>
            </p>
          </CardContent>
        </Card>
      </CardShell>
    )
  }

  const multi = card.mode === "multi"

  return (
    <CardShell>
      <Card className={cn("gap-3 rounded-2xl py-4 shadow-sm", disabled && "pointer-events-none opacity-70")}>
        <CardHeader className="px-4">
          <div className="flex items-center justify-between">
            <Badge variant="secondary" className="text-[10px]">
              Quick survey{multi ? " · pick any" : ""}
            </Badge>
          </div>
          <CardTitle className="pt-1 text-base">{card.title}</CardTitle>
          {card.body && <p className="text-xs text-muted-foreground">{card.body}</p>}
        </CardHeader>
        <CardContent className="space-y-2 px-4">
          {multi ? (
            <div className="grid gap-2">
              {card.options.map((o) => {
                const on = picked.includes(o.value)
                return (
                  <button
                    key={o.value}
                    type="button"
                    onClick={() => setPicked(on ? picked.filter((v) => v !== o.value) : [...picked, o.value])}
                    className={cn(
                      "flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm",
                      on && "border-primary bg-accent"
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-4 shrink-0 items-center justify-center rounded border",
                        on && "border-primary bg-primary text-primary-foreground"
                      )}
                    >
                      {on && <Check className="size-3" />}
                    </span>
                    <span className="flex-1">{o.label}</span>
                    {o.recommended && <Badge className="text-[10px]">Suggested</Badge>}
                  </button>
                )
              })}
            </div>
          ) : (
            <RadioGroup
              value={picked[0] ?? ""}
              onValueChange={(v) => {
                setPicked([v])
                // Typed "Other" text wins over a tap only via Continue; a tap alone submits right away.
                if (!other.trim()) setTimeout(() => submit([v]), 250)
              }}
              className="gap-2"
            >
              {card.options.map((o) => (
                <Label
                  key={o.value}
                  htmlFor={`${card.cardId}-${o.value}`}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 font-normal",
                    picked[0] === o.value && "border-primary bg-accent"
                  )}
                >
                  <RadioGroupItem value={o.value} id={`${card.cardId}-${o.value}`} />
                  <span className="flex-1">{o.label}</span>
                  {o.recommended && <Badge className="text-[10px]">Suggested</Badge>}
                </Label>
              ))}
            </RadioGroup>
          )}
          {card.allowOther && (
            <Input
              aria-label="Other answer"
              placeholder="Something else..."
              value={other}
              onChange={(e) => setOther(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && other.trim()) submit(picked, other)
              }}
              className="h-10 rounded-xl"
            />
          )}
          {(multi || other.trim()) && (
            <Button
              className="h-10 w-full rounded-xl"
              disabled={picked.length === 0 && !other.trim()}
              onClick={() => submit(picked, other)}
            >
              Continue
            </Button>
          )}
        </CardContent>
        <CardFooter className="justify-between px-4 text-xs text-muted-foreground">
          <span>Or just type your answer below</span>
          {!card.required && (
            <button className="font-medium text-primary" onClick={() => submit([])}>
              Skip
            </button>
          )}
        </CardFooter>
      </Card>
    </CardShell>
  )
}
