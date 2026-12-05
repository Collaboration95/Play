import Link from "next/link"
import { Star } from "lucide-react"

import { BottleFill } from "@/components/game-visual"
import { formatPrice, products, shops } from "@/lib/mock-data"
import { cn } from "@/lib/utils"

type Item = {
  key: string
  name: string
  price: number
  was?: number
  sold: string
  rating: number
  gradient: string
  emoji?: string
  bottle?: boolean
  image?: string
  href?: string
  mall?: boolean
  play?: boolean
}

// Catalogue products first (they have real PDPs), then generic filler for density.
const catalogue: Item[] = products.map((p, i) => ({
  key: p.productId,
  name: p.productName,
  price: p.price,
  was: p.originalPrice,
  image: p.images?.[0],
  sold: ["2.1k", "860", "1.4k", "530"][i % 4],
  rating: 4.9 - (i % 3) * 0.1,
  gradient: p.productId === "bottle-001" ? "from-sky-100 to-sky-300" : (p.gradient ?? "from-orange-100 to-rose-200"),
  emoji: p.emoji,
  bottle: p.productId === "bottle-001",
  href: `/product/${encodeURIComponent(p.productId)}`,
  mall: shops.find((s) => s.shopId === p.shopId)?.tier === "Mall",
  play: true,
}))

const filler: Item[] = [
  { key: "f2", name: "Gym Duffel Bag Waterproof 40L", price: 59, sold: "910", rating: 4.7, gradient: "from-rose-100 to-rose-200", emoji: "👜" },
  { key: "f5", name: "Microfibre Sports Towel", price: 19.9, sold: "2.4k", rating: 4.6, gradient: "from-cyan-100 to-cyan-200", emoji: "🧺" },
]

/** Daily Discover: dense 2-column product grid, Shopee style. */
export function DailyDiscover() {
  const items = [...catalogue, ...filler]
  return (
    <section>
      <div className="sticky top-0 z-10 border-b-2 border-primary bg-background py-2.5 text-center text-sm font-semibold tracking-wide text-primary uppercase">
        Daily Discover
      </div>
      <div className="grid grid-cols-2 gap-1.5 p-1.5">
        {items.map((d) => {
          const body = (
            <>
              <div className={cn("relative flex aspect-square items-center justify-center bg-gradient-to-br text-5xl", d.gradient)}>
                {d.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={d.image} alt="" className="absolute inset-0 size-full object-cover" />
                ) : d.bottle ? (
                  <BottleFill level={70} size="sm" />
                ) : (
                  d.emoji
                )}
                {d.was && (
                  <span className="absolute top-0 right-0 bg-amber-300 px-1 py-0.5 text-[10px] leading-none font-bold text-primary">
                    -{Math.round((1 - d.price / d.was) * 100)}%
                  </span>
                )}
                {d.play && (
                  <span className="absolute bottom-1 left-1 rounded-sm bg-primary px-1 py-0.5 text-[9px] leading-none font-bold text-primary-foreground">
                    Play to win voucher
                  </span>
                )}
              </div>
              <div className="space-y-1 p-1.5">
                <p className="line-clamp-2 text-xs leading-tight">
                  {d.mall && (
                    <span className="mr-1 rounded-[2px] bg-primary px-0.5 text-[9px] font-bold text-primary-foreground">Mall</span>
                  )}
                  {d.name}
                </p>
                <p className="flex items-center gap-1 text-[10px]">
                  <span className="rounded-[2px] border border-teal-600 px-0.5 text-teal-700">Free Shipping</span>
                </p>
                <div className="flex items-end justify-between">
                  <span className="text-sm font-medium text-primary">{formatPrice(d.price)}</span>
                  <span className="flex items-center gap-0.5 text-[10px] text-muted-foreground">
                    <Star className="size-2.5 fill-amber-400 text-amber-400" />
                    {d.rating.toFixed(1)} · {d.sold} sold
                  </span>
                </div>
              </div>
            </>
          )
          const cls = "overflow-hidden rounded-sm bg-background shadow-xs"
          return d.href ? (
            <Link key={d.key} href={d.href} className={cn(cls, "transition-transform active:scale-[0.98]")}>
              {body}
            </Link>
          ) : (
            <div key={d.key} className={cls}>
              {body}
            </div>
          )
        })}
      </div>
    </section>
  )
}
