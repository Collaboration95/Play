import { Sparkles } from "lucide-react"

import type { Difficulty, SellerDraft, StudioDuration } from "@/lib/contracts/harness-types"
import { cn } from "@/lib/utils"

export type PlanReward = { type: "none" } | { type: "voucher"; value: number; quantity: number; minScoreToWin: number }
export interface Plan {
  durationSeconds?: StudioDuration
  difficulty?: Difficulty
  reward?: PlanReward
  currency: string
}

export const DEFAULT_VOUCHER: PlanReward = { type: "voucher", value: 5, quantity: 100, minScoreToWin: 70 }

export const money = (currency: string, n: number) => (currency === "MYR" ? `RM${n}` : `${currency} ${n}`)

export function planFromDraft(draft: SellerDraft | undefined): Plan | null {
  if (!draft) return null
  const r = draft.reward
  return {
    durationSeconds: draft.gameConfig?.durationSeconds,
    difficulty: draft.gameConfig?.difficulty,
    reward:
      r && r.type === "voucher"
        ? { type: "voucher", value: r.value, quantity: r.quantity, minScoreToWin: r.minScoreToWin }
        : { type: "none" },
    currency: draft.currency || "MYR",
  }
}

export function rewardLabel(plan: Plan) {
  const r = plan.reward
  if (!r) return "-"
  return r.type === "voucher" ? `${money(plan.currency, r.value)} × ${r.quantity}` : "None"
}

/** One-line plan summary, e.g. "20s · easy · RM5 × 100 vouchers (simulated)". */
export function planLine(plan: Plan) {
  const bits = [
    plan.durationSeconds ? `${plan.durationSeconds}s` : null,
    plan.difficulty ?? null,
    plan.reward
      ? plan.reward.type === "voucher"
        ? `${money(plan.currency, plan.reward.value)} × ${plan.reward.quantity} vouchers (simulated)`
        : "no reward"
      : null,
  ]
  return bits.filter(Boolean).join(" · ")
}

/** The "My plan" chips. Tappable when `onCycle` is given. */
export function PlanChips({
  plan,
  onCycle,
}: {
  plan: Plan
  onCycle?: (key: "durationSeconds" | "difficulty" | "reward") => void
}) {
  const chips = [
    { k: "durationSeconds" as const, label: "Length", v: plan.durationSeconds ? `${plan.durationSeconds}s` : "-" },
    { k: "difficulty" as const, label: "Difficulty", v: plan.difficulty ?? "-" },
    { k: "reward" as const, label: "Reward", v: rewardLabel(plan) },
  ]
  const r = plan.reward
  return (
    <>
      <p className="flex items-center gap-2 text-sm font-semibold">
        <Sparkles className="size-4 text-primary" /> My plan
      </p>
      <div className="grid grid-cols-3 gap-2">
        {chips.map((c) => (
          <button
            key={c.k}
            type="button"
            disabled={!onCycle}
            onClick={() => onCycle?.(c.k)}
            className={cn("rounded-xl border bg-accent/40 px-2 py-2 text-left", !onCycle && "cursor-default")}
          >
            <span className="block text-[10px] text-muted-foreground">{c.label}</span>
            <span className="block text-sm font-semibold capitalize">{c.v}</span>
          </button>
        ))}
      </div>
      {r?.type === "voucher" && (
        <p className="text-xs text-muted-foreground">
          Score {r.minScoreToWin}+ wins. Max spend {money(plan.currency, r.value * r.quantity)}. Simulated voucher.
        </p>
      )}
    </>
  )
}
