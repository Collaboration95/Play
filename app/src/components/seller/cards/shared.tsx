"use client"

import { motion } from "motion/react"
import { Check } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import type { Option } from "@/lib/contracts/chat-cards"
import { cn } from "@/lib/utils"

import { CardShell } from "../chat-primitives"

/** Collapsed form of an answered card: title on the left, answer on the right (same look as survey). */
export function AnsweredSummary({ title, rows }: { title: string; rows: { label?: string; value: string }[] }) {
  return (
    <CardShell>
      <Card className="gap-1 rounded-2xl py-3 opacity-80">
        <CardContent className="space-y-1 px-4 text-xs">
          {rows.length <= 1 ? (
            <p className="flex justify-between gap-2">
              <span className="text-muted-foreground">{title}</span>
              <span className="text-right font-medium">{rows[0]?.value || "Skipped"}</span>
            </p>
          ) : (
            <>
              <p className="font-medium">{title}</p>
              {rows.map((r, i) => (
                <p key={i} className="flex justify-between gap-2">
                  <span className="min-w-0 truncate text-muted-foreground">{r.label}</span>
                  <span className="text-right font-medium">{r.value || "-"}</span>
                </p>
              ))}
            </>
          )}
        </CardContent>
      </Card>
    </CardShell>
  )
}

/** Single (radio) or multi (checkbox) option list. `max` disables unchecked options once reached. */
export function OptionList({
  id,
  options,
  mode,
  value,
  onChange,
  max,
}: {
  id: string
  options: Option[]
  mode: "single" | "multi"
  value: string[]
  onChange: (values: string[]) => void
  max?: number
}) {
  if (mode === "single") {
    return (
      <RadioGroup value={value[0] ?? ""} onValueChange={(v) => onChange([v])} className="gap-2">
        {options.map((o) => (
          <Label
            key={o.value}
            htmlFor={`${id}-${o.value}`}
            className={cn(
              "flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 font-normal",
              value[0] === o.value && "border-primary bg-accent"
            )}
          >
            <RadioGroupItem value={o.value} id={`${id}-${o.value}`} />
            <OptionText o={o} />
          </Label>
        ))}
      </RadioGroup>
    )
  }
  const full = max !== undefined && value.length >= max
  return (
    <div className="grid gap-2" role="group">
      {options.map((o) => {
        const on = value.includes(o.value)
        const blocked = !on && full
        return (
          <button
            key={o.value}
            type="button"
            role="checkbox"
            aria-checked={on}
            disabled={blocked}
            onClick={() => onChange(on ? value.filter((v) => v !== o.value) : [...value, o.value])}
            className={cn(
              "flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm",
              on && "border-primary bg-accent",
              blocked && "opacity-50"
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
            <OptionText o={o} />
          </button>
        )
      })}
    </div>
  )
}

function OptionText({ o }: { o: Option }) {
  return (
    <>
      {o.imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={o.imageUrl} alt="" className="size-8 shrink-0 rounded-lg object-cover" />
      )}
      <span className="min-w-0 flex-1">
        <span className="block">{o.label}</span>
        {o.hint && <span className="block text-[11px] text-muted-foreground">{o.hint}</span>}
      </span>
      {o.recommended && <Badge className="text-[10px]">Suggested</Badge>}
    </>
  )
}

/** Segmented control (same look as the customise card's). */
export function Segmented({
  id,
  label,
  options,
  value,
  onChange,
}: {
  id: string
  label: string
  options: { value: string; label: string }[]
  value: string | undefined
  onChange: (v: string) => void
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="relative grid rounded-xl border bg-background p-1"
      style={{ gridTemplateColumns: `repeat(${Math.max(options.length, 1)}, 1fr)` }}
    >
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cn(
              "relative z-0 h-9 rounded-lg px-1 text-sm font-medium capitalize transition-colors",
              on ? "text-primary-foreground" : "text-foreground hover:bg-muted"
            )}
          >
            {on && (
              <motion.span
                layoutId={`seg-${id}`}
                className="absolute inset-0 -z-10 rounded-lg bg-primary"
                transition={{ type: "spring", stiffness: 500, damping: 38 }}
              />
            )}
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

export const labelsOf = (options: Option[] | undefined, values: string[]) =>
  values.map((v) => options?.find((o) => o.value === v)?.label ?? v)
