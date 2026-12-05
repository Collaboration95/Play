"use client"

import Link from "next/link"
import {
  Clapperboard,
  Coins,
  Gamepad2,
  Headphones,
  Radio,
  Shirt,
  Smartphone,
  Sparkles,
  Store,
  TicketPercent,
  Truck,
  type LucideIcon,
} from "lucide-react"
import { cn } from "@/lib/utils"

type Category = { label: string; icon: LucideIcon; tint: string }

// Non-interactive placeholders that make the grid read like the real Shopee home.
const CATEGORIES: Category[] = [
  { label: "Shopee Mall", icon: Store, tint: "text-red-500" },
  { label: "Free Shipping", icon: Truck, tint: "text-teal-500" },
  { label: "Vouchers", icon: TicketPercent, tint: "text-primary" },
  { label: "Shopee Live", icon: Radio, tint: "text-rose-500" },
  { label: "Shopee Video", icon: Clapperboard, tint: "text-orange-500" },
  { label: "Top Up & Bills", icon: Smartphone, tint: "text-sky-500" },
  { label: "Fashion", icon: Shirt, tint: "text-pink-500" },
  { label: "Beauty", icon: Sparkles, tint: "text-fuchsia-500" },
  { label: "Electronics", icon: Headphones, tint: "text-indigo-500" },
  { label: "Coins Rewards", icon: Coins, tint: "text-amber-500" },
]

const itemCls = "flex w-full flex-col items-center gap-1 px-0.5 text-center"
const labelCls = "line-clamp-2 text-[10px] leading-tight text-foreground"
const iconBoxCls = "relative flex size-11 items-center justify-center rounded-xl"

/** Shopee-style category icon grid. The Shopee Play tile is the one that pops and links to /games. */
export function CategoryGrid({ topReward }: { topReward: string }) {
  return (
    <section aria-label="Categories" className="bg-background py-2.5">
      <div className="no-scrollbar grid auto-cols-[19%] grid-flow-col grid-rows-2 gap-x-0.5 gap-y-2.5 overflow-x-auto px-1.5">
        <Link href="/games" aria-label={`Shopee Play, ${topReward}`} className={cn(itemCls, "group")}>
          <span
            className={cn(
              iconBoxCls,
              "bg-primary text-primary-foreground shadow-sm ring-2 ring-primary/25 transition-transform group-active:scale-95"
            )}
          >
            <Gamepad2 className="size-6" />
            <span className="absolute -top-0.5 -right-0.5 flex size-2.5">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-yellow-300 opacity-75" />
              <span className="relative inline-flex size-2.5 rounded-full border border-background bg-yellow-300" />
            </span>
            <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded-sm bg-background px-1 text-[8px] leading-3 font-bold whitespace-nowrap text-primary ring-1 ring-primary">
              {topReward}
            </span>
          </span>
          <span className={cn(labelCls, "mt-0.5 font-semibold text-primary")}>Shopee Play</span>
        </Link>
        {CATEGORIES.map(({ label, icon: Icon, tint }) => (
          <button key={label} type="button" className={itemCls}>
            <span className={cn(iconBoxCls, "border border-border/60 bg-muted/40")}>
              <Icon className={cn("size-5", tint)} />
            </span>
            <span className={labelCls}>{label}</span>
          </button>
        ))}
      </div>
    </section>
  )
}
