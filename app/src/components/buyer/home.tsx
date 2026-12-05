"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Gamepad2, Home, Store, User, Video } from "lucide-react"

import type { FeedItem } from "@/lib/contracts/buyer"
import { api } from "@/lib/game/api"
import { feed as sampleFeed } from "@/lib/mock-data"
import { cn } from "@/lib/utils"

import { CategoryGrid } from "./home/categories"
import { FlashSale, PromoBanner, VoucherStrip } from "./home/deals"
import { DailyDiscover } from "./home/discover"
import { HomeHeader } from "./home/header"
import { PlayRow } from "./home/play-row"
import type { Tile } from "./home/types"
import { hasReward, money } from "./look"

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

const dock = [
  { l: "Home", i: Home, a: true },
  { l: "Mall", i: Store },
  { l: "Play", i: Gamepad2, href: "/games" },
  { l: "Video", i: Video },
  { l: "Me", i: User },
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
    <div className="flex h-full flex-col bg-neutral-100">
      <HomeHeader />

      <div className="no-scrollbar flex-1 space-y-2 overflow-y-auto">
        <div className="bg-primary px-3 pb-3">
          <PromoBanner />
        </div>
        <CategoryGrid topReward={topReward} />
        <PlayRow tiles={tiles} />
        <VoucherStrip />
        <FlashSale />
        <DailyDiscover />
      </div>

      {/* Bottom dock */}
      <nav className="grid shrink-0 grid-cols-5 border-t bg-background pt-1.5 pb-4 text-[10px]">
        {dock.map(({ l, i: Icon, a, href }) => {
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
