"use client"

import { useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { Check, Sparkles } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter } from "@/components/ui/card"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import type { CustomiseCard as CustomiseCardT, CustomiseField } from "@/lib/contracts/chat-cards"
import { cn } from "@/lib/utils"

import { CardShell } from "../chat-primitives"
import { DEFAULT_VOUCHER, money, PlanChips, type Plan, type PlanReward } from "../plan"
import type { CardProps } from "./types"

type Key = "durationSeconds" | "difficulty" | "reward"
type Values = { durationSeconds?: Plan["durationSeconds"]; difficulty?: Plan["difficulty"]; reward?: PlanReward }
type Voucher = Extract<PlanReward, { type: "voucher" }>

const VOUCHER_VALUES = [2, 5, 10, 15, 20]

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
 * Customise card = the "My plan" chips + Build it. Tapping a chip opens an inline editor for that field
 * (segmented control for length / difficulty, voucher editor for reward) using only the legal values the
 * harness sent. Build it answers the card with the final values. Once answered, the card collapses to
 * the newest plan from data-draft.
 */
export function CustomiseCard({
  card,
  answered,
  disabled,
  onAnswer,
  latestPlan,
}: CardProps<CustomiseCardT> & { latestPlan?: Plan | null }) {
  const [values, setValues] = useState<Values>(() => initialValues(card.fields))
  const [open, setOpen] = useState<Key | null>(null)
  const rewardField = card.fields.find((f) => f.key === "reward")
  const currency = (rewardField?.key === "reward" ? rewardField.currency : undefined) ?? latestPlan?.currency ?? "MYR"
  const plan: Plan = { ...values, currency }
  const locked = !!answered || !!disabled
  const editable = (k: Key) => card.fields.some((f) => f.key === k)
  const shownPlan = answered ? (latestPlan ?? plan) : plan
  // Remember the last voucher so toggling the reward off and on keeps the seller's numbers.
  const [lastVoucher, setLastVoucher] = useState<Voucher>(() =>
    values.reward?.type === "voucher" ? values.reward : (DEFAULT_VOUCHER as Voucher)
  )

  const setReward = (r: PlanReward) => {
    if (r.type === "voucher") setLastVoucher(r)
    setValues((v) => ({ ...v, reward: r }))
  }

  return (
    <CardShell>
      <Card className={cn("gap-3 rounded-2xl py-4 shadow-sm", locked && "opacity-70")}>
        <CardContent className="space-y-3 px-4">
          <PlanChips
            plan={shownPlan}
            active={locked ? null : open}
            onCycle={locked ? undefined : (k) => editable(k) && setOpen((o) => (o === k ? null : k))}
          />
          <AnimatePresence initial={false} mode="wait">
            {!locked && open && (
              <motion.div
                key={open}
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden"
              >
                <div className="rounded-xl bg-accent/50 p-3">
                  {card.fields.map((f) => {
                    if (f.key !== open) return null
                    if (f.key === "durationSeconds")
                      return (
                        <Segmented
                          key={f.key}
                          label={f.label}
                          options={f.options.map((o) => ({ value: o, label: `${o}s` }))}
                          value={values.durationSeconds}
                          onChange={(d) => setValues((v) => ({ ...v, durationSeconds: d }))}
                        />
                      )
                    if (f.key === "difficulty")
                      return (
                        <Segmented
                          key={f.key}
                          label={f.label}
                          options={f.options.map((o) => ({ value: o, label: o }))}
                          value={values.difficulty}
                          onChange={(d) => setValues((v) => ({ ...v, difficulty: d }))}
                        />
                      )
                    return (
                      <RewardEditor
                        key={f.key}
                        currency={currency}
                        reward={values.reward ?? { type: "none" }}
                        fallback={lastVoucher}
                        onChange={setReward}
                      />
                    )
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          {!locked && !open && <p className="text-[11px] text-muted-foreground">Tap a chip to change it.</p>}
        </CardContent>
        {!locked && (
          <CardFooter className="px-4">
            <motion.div className="w-full" whileTap={{ scale: 0.98 }}>
              <Button
                className="h-11 w-full rounded-xl text-base"
                onClick={() => {
                  setOpen(null)
                  onAnswer({ cardId: card.cardId, kind: "customise", values: { ...values } }, "Build it")
                }}
              >
                <Sparkles /> Build it
              </Button>
            </motion.div>
          </CardFooter>
        )}
      </Card>
    </CardShell>
  )
}

function Segmented<V extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: { value: V; label: string }[]
  value: V | undefined
  onChange: (v: V) => void
}) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium">{label}</p>
      <div role="radiogroup" aria-label={label} className="relative grid rounded-xl border bg-background p-1" style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}>
        {options.map((o) => {
          const on = o.value === value
          return (
            <button
              key={String(o.value)}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(o.value)}
              className={cn(
                "relative z-0 h-9 rounded-lg text-sm font-medium capitalize transition-colors",
                on ? "text-primary-foreground" : "text-foreground hover:bg-muted"
              )}
            >
              {on && (
                <motion.span
                  layoutId={`seg-${label}`}
                  className="absolute inset-0 -z-10 rounded-lg bg-primary"
                  transition={{ type: "spring", stiffness: 500, damping: 38 }}
                />
              )}
              {o.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function RewardEditor({
  currency,
  reward,
  fallback,
  onChange,
}: {
  currency: string
  reward: PlanReward
  fallback: Voucher
  onChange: (r: PlanReward) => void
}) {
  const on = reward.type === "voucher"
  const v = on ? reward : fallback
  const set = (patch: Partial<Voucher>) => onChange({ ...v, ...patch, type: "voucher" })
  return (
    <div className="space-y-3">
      <label className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium">
          Voucher reward <span className="font-normal text-muted-foreground">(optional)</span>
        </span>
        <Switch
          checked={on}
          onCheckedChange={(c) => onChange(c ? { ...v, type: "voucher" } : { type: "none" })}
          aria-label="Voucher reward"
        />
      </label>
      {on ? (
        <>
          <div className="space-y-1.5">
            <p className="text-[11px] text-muted-foreground">Voucher value</p>
            <div className="flex flex-wrap gap-1.5">
              {VOUCHER_VALUES.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => set({ value: n })}
                  className={cn(
                    "flex h-8 items-center gap-1 rounded-full border bg-background px-3 text-xs font-semibold",
                    v.value === n && "border-primary bg-primary text-primary-foreground"
                  )}
                >
                  {v.value === n && <Check className="size-3" />}
                  {money(currency, n)} off
                </button>
              ))}
            </div>
          </div>
          <SliderRow
            label="Quantity"
            display={`${v.quantity} vouchers`}
            value={v.quantity}
            min={10}
            max={500}
            step={10}
            onChange={(n) => set({ quantity: n })}
          />
          <SliderRow
            label="Win at score"
            display={`${v.minScoreToWin}+ / 100`}
            value={v.minScoreToWin}
            min={30}
            max={95}
            step={5}
            onChange={(n) => set({ minScoreToWin: n })}
          />
          <p className="flex items-center justify-between rounded-lg bg-background px-3 py-2 text-xs">
            <span className="text-muted-foreground">Max spend</span>
            <span className="font-bold text-primary">{money(currency, v.value * v.quantity)}</span>
          </p>
          <p className="text-[11px] text-muted-foreground">Simulated voucher, shown to shoppers before they play.</p>
        </>
      ) : (
        <p className="text-[11px] text-muted-foreground">No reward. Shoppers play just for fun.</p>
      )}
    </div>
  )
}

function SliderRow({
  label,
  display,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string
  display: string
  value: number
  min: number
  max: number
  step: number
  onChange: (n: number) => void
}) {
  return (
    <div className="space-y-2">
      <p className="flex justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-semibold tabular-nums">{display}</span>
      </p>
      <Slider value={[value]} min={min} max={max} step={step} onValueChange={(a) => onChange(a[0])} aria-label={label} />
    </div>
  )
}
