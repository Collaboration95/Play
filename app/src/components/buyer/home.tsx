"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import {
  Bell,
  ChevronRight,
  Gamepad2,
  Home,
  Play,
  ScanLine,
  Search,
  ShoppingCart,
  Sparkles,
  Store,
  Tv,
  User,
  Video,
} from "lucide-react"

import { BottleFill } from "@/components/game-visual"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Separator } from "@/components/ui/separator"
import type { FeedItem } from "@/lib/contracts/buyer"
import { api } from "@/lib/game/api"
import { feed as sampleFeed, formatPrice } from "@/lib/mock-data"
import { cn } from "@/lib/utils"

import { ShopLogo, StatusBar } from "./chrome"
import { hasReward, money, productLook, templateName } from "./look"

type Tile = { key: string; href: string; template: string; productId: string; rewardLabel: string }

const sampleTiles: Tile[] = sampleFeed.map((c) => ({
  key: c.campaignId,
  href: "/games",
  template: c.gameTemplate,
  productId: c.product.productId,
  rewardLabel: c.reward ? `Win RM${c.reward.value} off` : "Play for fun",
}))

const toTile = (it: FeedItem): Tile => ({
  key: it.pkg.id,
  href: `/games?start=${encodeURIComponent(it.pkg.id)}`,
  template: it.pkg.gameTemplate,
  productId: it.pkg.productId,
  rewardLabel: hasReward(it.pkg, it.rewardRemaining)
    ? `Win ${money(it.pkg.reward.value, it.pkg.currency)} off`
    : "Play for fun",
})

const shortcuts = [
  { label: "Shopee Mall", icon: Store },
  { label: "Shopee Live", icon: Tv },
  { label: "Shopee Video", icon: Video },
  { label: "Shopee Games", icon: Gamepad2, active: true },
]

export function HomeScreen() {
  const [tiles, setTiles] = useState<Tile[]>(sampleTiles)
  const [topReward, setTopReward] = useState("Win RM5")

  useEffect(() => {
    let cancelled = false
    api
      .feed()
      .then(({ items }) => {
        if (cancelled || !items?.length) return
        setTiles(items.slice(0, 8).map(toTile))
        const best = Math.max(0, ...items.filter((i) => hasReward(i.pkg, i.rewardRemaining)).map((i) => i.pkg.reward.value))
        setTopReward(best ? `Win RM${best}` : "Play now")
      })
      .catch(() => {}) // keep sample tiles
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div className="flex h-full flex-col bg-muted/40">
      <div className="bg-background">
        <StatusBar />
        <div className="flex items-center justify-between px-4 pb-2">
          <ShopLogo />
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" className="relative" aria-label="Notifications">
              <Bell />
              <span className="absolute top-1.5 right-2 size-2 rounded-full bg-primary" />
            </Button>
            <Button variant="ghost" size="icon" aria-label="Cart">
              <ShoppingCart />
            </Button>
          </div>
        </div>
        <div className="relative px-4 pb-3">
          <Search className="absolute top-2.5 left-7 size-4 text-muted-foreground" />
          <Input readOnly placeholder="Search in Shopee" className="rounded-full pl-9" />
          <ScanLine className="absolute top-2.5 right-7 size-4 text-muted-foreground" />
        </div>
      </div>

      <div className="no-scrollbar flex-1 space-y-3 overflow-y-auto pb-3">
        {/* Shortcut tiles */}
        <div className="grid grid-cols-4 gap-2 bg-background px-3 pt-1 pb-3">
          {shortcuts.map(({ label, icon: Icon, active }) =>
            active ? (
              // Games: the one tile that should pop. Gradient, glow, live ping, reward chip.
              <Link
                key={label}
                href="/games"
                className="relative flex flex-col items-center gap-1 rounded-2xl bg-gradient-to-br from-violet-600 via-fuchsia-500 to-orange-500 px-1 pt-2.5 pb-1.5 text-[11px] font-bold text-white shadow-lg ring-2 shadow-fuchsia-500/40 ring-amber-300"
              >
                <span className="relative flex size-11 items-center justify-center rounded-xl bg-white text-fuchsia-600 shadow-md">
                  <Icon className="size-6" />
                  <span className="absolute -top-1 -right-1 flex size-3">
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-amber-300 opacity-75" />
                    <span className="relative inline-flex size-3 rounded-full border-2 border-white bg-amber-400" />
                  </span>
                </span>
                <span className="text-[10.5px] whitespace-nowrap">Shopee Games</span>
                <Badge className="h-4 gap-0.5 bg-amber-300 px-1.5 text-[9px] font-bold text-amber-950">
                  <Sparkles className="size-2.5" /> {topReward}
                </Badge>
              </Link>
            ) : (
              <button
                key={label}
                className="relative flex flex-col items-center gap-1.5 rounded-xl py-2 text-[11px]"
              >
                <span className="flex size-10 items-center justify-center rounded-xl bg-accent text-primary">
                  <Icon className="size-5" />
                </span>
                {label}
              </button>
            )
          )}
        </div>

        {/* Playable Commerce banner */}
        <div className="px-3">
          <Link
            href="/games"
            className="relative block w-full overflow-hidden rounded-2xl bg-gradient-to-br from-violet-600 via-fuchsia-500 to-orange-400 p-4 text-left text-white shadow-md"
          >
            <Badge className="mb-2 bg-white/20 text-white backdrop-blur">
              <Sparkles /> Playable Commerce
            </Badge>
            <p className="text-2xl leading-tight font-extrabold drop-shadow">
              Play, win,
              <br />
              then shop
            </p>
            <p className="mt-1 text-xs text-white/85">20-second games. Real vouchers.</p>
            <span className="absolute right-4 bottom-4 flex size-16 rotate-6 items-center justify-center rounded-2xl bg-white/20 text-4xl backdrop-blur">
              🎁
            </span>
          </Link>
        </div>

        {/* Play & Shop row */}
        <Card className="mx-3 gap-3 py-3">
          <div className="flex items-center justify-between px-3">
            <p className="flex items-center gap-1.5 font-semibold">
              Play &amp; Shop
              <Badge className="h-4 rounded-sm bg-fuchsia-600 px-1 text-[9px] font-bold tracking-wide text-white uppercase">
                Playable
              </Badge>
            </p>
            <Link href="/games" className="flex items-center text-xs text-muted-foreground">
              See more <ChevronRight className="size-3.5" />
            </Link>
          </div>
          <div
            data-slot="playable-strip"
            className="no-scrollbar flex snap-x snap-mandatory gap-2 overflow-x-auto scroll-px-3 px-3 pb-0.5"
          >
            {tiles.map((t) => {
              const look = productLook(t.productId)
              return (
                <Link
                  key={t.key}
                  href={t.href}
                  className="w-[calc((100%-1rem)/3)] shrink-0 snap-start overflow-hidden rounded-xl border text-left transition-transform active:scale-95"
                >
                  <div
                    className={cn(
                      "relative flex aspect-square items-center justify-center bg-gradient-to-br text-4xl",
                      look.gradient
                    )}
                  >
                    {t.template === "perfect-fill" ? <BottleFill level={60} size="xs" /> : look.emoji}
                    <span className="absolute right-1.5 bottom-1.5 flex size-6 items-center justify-center rounded-full bg-black/35 text-white">
                      <Play className="size-3 fill-current" />
                    </span>
                  </div>
                  <div className="p-1.5">
                    <p className="truncate text-xs font-semibold">{templateName(t.template)}</p>
                    <p className="text-[10px] font-medium text-primary">{t.rewardLabel}</p>
                  </div>
                </Link>
              )
            })}
          </div>
        </Card>

        <p className="px-4 text-xs font-semibold tracking-wide text-primary uppercase">
          Daily Discover
        </p>
        <div className="grid grid-cols-2 gap-2 px-3">
          {[
            { n: "Stainless Tumbler 600ml", p: 42, e: "🥤", g: "from-amber-100 to-amber-200" },
            { n: "Gym Duffel Bag", p: 59, e: "👜", g: "from-rose-100 to-rose-200" },
            { n: "Running Cap", p: 25, e: "🧢", g: "from-lime-100 to-lime-200" },
            { n: "Wireless Earbuds", p: 89, e: "🎧", g: "from-slate-100 to-slate-200" },
          ].map((d) => (
            <Card key={d.n} className="gap-0 overflow-hidden py-0">
              <div className={cn("flex aspect-[4/3] items-center justify-center bg-gradient-to-br text-4xl", d.g)}>
                {d.e}
              </div>
              <CardContent className="space-y-0.5 p-2">
                <p className="truncate text-xs">{d.n}</p>
                <p className="text-sm font-semibold text-primary">{formatPrice(d.p)}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      {/* Bottom nav */}
      <Separator />
      <nav className="grid grid-cols-5 bg-background pt-1.5 pb-4 text-[10px]">
        {[
          { l: "Home", i: Home, a: true },
          { l: "Mall", i: Store },
          { l: "Play", i: Gamepad2, href: "/games" },
          { l: "Video", i: Video },
          { l: "Me", i: User },
        ].map(({ l, i: Icon, a, href }) => {
          const cls = cn("flex flex-col items-center gap-0.5 text-muted-foreground", a && "text-primary")
          return href ? (
            <Link key={l} href={href} className={cls}>
              <Icon className="size-5" />
              {l}
            </Link>
          ) : (
            <span key={l} className={cls}>
              <Icon className="size-5" />
              {l}
            </span>
          )
        })}
      </nav>
    </div>
  )
}
