"use client"

import Link from "next/link"
import { ChevronRight, Play } from "lucide-react"
import { BottleFill } from "@/components/game-visual"
import { cn } from "@/lib/utils"
import { productLook, templateName } from "../look"
import type { Tile } from "./types"

/** "Shopee Play" row: horizontally scrolling playable game tiles. */
export function PlayRow({ tiles }: { tiles: Tile[] }) {
  return (
    <section aria-label="Shopee Play" className="bg-background pt-2.5 pb-3">
      <div className="mb-2 flex items-center justify-between px-3">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold text-primary uppercase">
          Shopee Play
          <span className="rounded-sm bg-primary px-1 text-[9px] leading-3.5 font-bold text-primary-foreground">
            NEW
          </span>
        </h2>
        <Link href="/games" className="flex items-center text-xs text-muted-foreground">
          See all <ChevronRight className="size-3.5" />
        </Link>
      </div>
      <div
        data-slot="playable-strip"
        className="no-scrollbar flex snap-x snap-mandatory scroll-px-3 gap-2 overflow-x-auto px-3"
      >
        {tiles.map((t) => {
          const look = productLook(t.productId)
          return (
            <Link
              key={t.key}
              href={t.href}
              className="w-[calc((100%-1rem)/3)] shrink-0 snap-start overflow-hidden rounded-sm border border-border/70 bg-background text-left transition-transform active:scale-95"
            >
              <div
                className={cn(
                  "relative flex aspect-square items-center justify-center bg-gradient-to-br text-4xl",
                  look.gradient
                )}
              >
                {t.template === "perfect-fill" ? <BottleFill level={60} size="xs" /> : look.emoji}
                <span className="absolute right-1 bottom-1 flex size-5 items-center justify-center rounded-full bg-black/40 text-white">
                  <Play className="size-2.5 fill-current" />
                </span>
              </div>
              <div className="space-y-0.5 px-1.5 pt-1 pb-1.5">
                <p className="truncate text-[11px] leading-tight">{templateName(t.template)}</p>
                <p className="truncate text-[10px] leading-tight font-semibold text-primary">{t.rewardLabel}</p>
                <span className="mt-1 flex h-5 items-center justify-center rounded-sm border border-primary text-[10px] font-medium text-primary">
                  Play now
                </span>
              </div>
            </Link>
          )
        })}
      </div>
    </section>
  )
}
