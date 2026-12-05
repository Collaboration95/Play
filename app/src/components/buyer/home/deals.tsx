"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import {
  Cake,
  ChevronRight,
  Coins,
  CupSoda,
  Gamepad2,
  Headphones,
  ShoppingBag,
  Shirt,
  Smartphone,
  Sparkles,
  Ticket,
  Truck,
  Waves,
  Zap,
  type LucideIcon,
} from "lucide-react"

import { formatPrice } from "@/lib/mock-data"
import { cn } from "@/lib/utils"

/* ------------------------------------------------------------------ */
/* Shared                                                              */
/* ------------------------------------------------------------------ */

function SeeAll({ href }: { href?: string }) {
  const content = (
    <span className="flex items-center text-[11px] text-muted-foreground">
      See all
      <ChevronRight className="size-3.5" />
    </span>
  )
  return href ? <Link href={href}>{content}</Link> : content
}

/* ------------------------------------------------------------------ */
/* Promo banner                                                        */
/* ------------------------------------------------------------------ */

type Slide = {
  id: string
  title: string
  subtitle: string
  cta: string
  bg: string
  icon: LucideIcon
  href?: string
}

const SLIDES: Slide[] = [
  {
    id: "play",
    title: "Play, win, then shop",
    subtitle: "20-second games. Real vouchers.",
    cta: "Play now",
    bg: "bg-[linear-gradient(120deg,#ee4d2d_0%,#ff7337_55%,#ffb347_100%)]",
    icon: Gamepad2,
    href: "/games",
  },
  {
    id: "birthday",
    title: "12.12 Birthday Sale",
    subtitle: "Up to 90% off + RM12 vouchers",
    cta: "Shop now",
    bg: "bg-[linear-gradient(120deg,#7b2ff7_0%,#c2185b_55%,#ee4d2d_100%)]",
    icon: Cake,
  },
  {
    id: "shipping",
    title: "Free Shipping",
    subtitle: "Min. spend RM15 on all orders",
    cta: "Claim",
    bg: "bg-[linear-gradient(120deg,#00a884_0%,#26aa99_50%,#7ed6c6_100%)]",
    icon: Truck,
  },
]

function SlideBody({ slide }: { slide: Slide }) {
  const Icon = slide.icon
  return (
    <div
      className={cn(
        "relative flex h-full w-full items-center overflow-hidden px-4 text-white",
        slide.bg
      )}
    >
      {/* decorative circles */}
      <span className="absolute -right-6 -top-8 size-28 rounded-full bg-white/15" />
      <span className="absolute -bottom-10 right-16 size-20 rounded-full bg-white/10" />
      <Sparkles className="absolute left-[55%] top-3 size-3.5 text-white/70" />

      <div className="relative z-10 flex max-w-[64%] flex-col gap-1">
        <p className="text-[17px] font-extrabold leading-tight tracking-tight">
          {slide.title}
        </p>
        <p className="text-[11px] font-medium leading-snug text-white/90">
          {slide.subtitle}
        </p>
        <span className="mt-1 w-fit rounded-sm bg-white px-2 py-0.5 text-[10px] font-bold text-primary">
          {slide.cta}
        </span>
      </div>
      <Icon
        className="absolute bottom-3 right-5 z-10 size-16 text-white drop-shadow-md"
        strokeWidth={1.6}
      />
    </div>
  )
}

/** Promo banner carousel (one slide promotes Shopee Play -> /games). */
export function PromoBanner() {
  const [index, setIndex] = useState(0)

  useEffect(() => {
    const id = setInterval(() => {
      setIndex((i) => (i + 1) % SLIDES.length)
    }, 4000)
    return () => clearInterval(id)
  }, [index])

  return (
    <section>
      <div className="relative h-[130px] overflow-hidden rounded-lg">
        <div
          className="flex h-full transition-transform duration-500 ease-out"
          style={{ transform: `translateX(-${index * 100}%)` }}
        >
          {SLIDES.map((slide, i) => (
            <div
              key={slide.id}
              className="h-full w-full shrink-0"
              aria-hidden={i !== index}
            >
              {slide.href ? (
                <Link
                  href={slide.href}
                  className="block h-full"
                  tabIndex={i === index ? 0 : -1}
                >
                  <SlideBody slide={slide} />
                </Link>
              ) : (
                <SlideBody slide={slide} />
              )}
            </div>
          ))}
        </div>

        <div className="absolute bottom-1.5 left-1/2 z-20 flex -translate-x-1/2 gap-1">
          {SLIDES.map((slide, i) => (
            <button
              key={slide.id}
              type="button"
              aria-label={`Go to slide ${i + 1}`}
              onClick={() => setIndex(i)}
              className={cn(
                "h-1.5 rounded-full transition-all",
                i === index ? "w-3.5 bg-white" : "w-1.5 bg-white/50"
              )}
            />
          ))}
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* Voucher strip                                                       */
/* ------------------------------------------------------------------ */

type Voucher = {
  id: string
  title: string
  detail: string
  icon: LucideIcon
  tone: string
  href?: string
}

const VOUCHERS: Voucher[] = [
  {
    id: "rm5",
    title: "RM5 off",
    detail: "Min. spend RM30",
    icon: Ticket,
    tone: "bg-primary",
  },
  {
    id: "fsv",
    title: "Free Shipping",
    detail: "Min. spend RM15",
    icon: Truck,
    tone: "bg-[#26aa99]",
  },
  {
    id: "coins",
    title: "10% Coins Cashback",
    detail: "Capped at 500 coins",
    icon: Coins,
    tone: "bg-[#f5a623]",
  },
  {
    id: "play",
    title: "Win more in Shopee Play",
    detail: "Play a 20s game",
    icon: Gamepad2,
    tone: "bg-[linear-gradient(135deg,#ee4d2d,#ff7337)]",
    href: "/games",
  },
]

function VoucherCard({
  voucher,
  claimed,
  onClaim,
}: {
  voucher: Voucher
  claimed: boolean
  onClaim: () => void
}) {
  const Icon = voucher.icon
  const action = voucher.href ? (
    <Link
      href={voucher.href}
      className="rounded-sm bg-primary px-2 py-1 text-[10px] font-semibold text-primary-foreground"
    >
      Play
    </Link>
  ) : (
    <button
      type="button"
      onClick={onClaim}
      disabled={claimed}
      className={cn(
        "rounded-sm px-2 py-1 text-[10px] font-semibold",
        claimed
          ? "border border-primary/40 bg-background text-primary/60"
          : "bg-primary text-primary-foreground"
      )}
    >
      {claimed ? "Claimed" : "Claim"}
    </button>
  )

  return (
    <div className="relative flex h-[68px] w-[220px] shrink-0 overflow-hidden rounded-sm border border-primary/30 bg-primary/5">
      {/* left stub */}
      <div
        className={cn(
          "flex w-[60px] shrink-0 flex-col items-center justify-center gap-0.5 text-white",
          voucher.tone
        )}
      >
        <Icon className="size-5" />
        <span className="text-[8px] font-bold uppercase tracking-wide">
          {voucher.href ? "Play" : "Voucher"}
        </span>
      </div>

      {/* dashed divider + notches */}
      <div className="relative w-0 border-l border-dashed border-primary/40">
        <span className="absolute -left-[6px] -top-[6px] size-3 rounded-full border border-primary/30 bg-background" />
        <span className="absolute -bottom-[6px] -left-[6px] size-3 rounded-full border border-primary/30 bg-background" />
      </div>

      {/* body */}
      <div className="flex min-w-0 flex-1 items-center justify-between gap-1.5 px-2">
        <div className="min-w-0">
          <p className="truncate text-[12px] font-semibold leading-tight text-foreground">
            {voucher.title}
          </p>
          <p className="truncate text-[10px] text-muted-foreground">
            {voucher.detail}
          </p>
        </div>
        {action}
      </div>
    </div>
  )
}

/** Voucher strip: claimable shop/platform vouchers. */
export function VoucherStrip() {
  const [claimed, setClaimed] = useState<Record<string, boolean>>({})

  return (
    <section className="bg-background py-2.5">
      <div className="mb-2 flex items-center justify-between px-3">
        <h2 className="text-[13px] font-semibold text-foreground">Vouchers</h2>
        <SeeAll />
      </div>
      <div className="no-scrollbar flex gap-2 overflow-x-auto px-3">
        {VOUCHERS.map((v) => (
          <VoucherCard
            key={v.id}
            voucher={v}
            claimed={!!claimed[v.id]}
            onClaim={() => setClaimed((c) => ({ ...c, [v.id]: true }))}
          />
        ))}
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* Flash sale                                                          */
/* ------------------------------------------------------------------ */

type FlashItem = {
  id: string
  name: string
  price: number
  original: number
  sold: number
  stock: number
  icon: LucideIcon
  bg: string
}

const FLASH_ITEMS: FlashItem[] = [
  {
    id: "tumbler",
    name: "Steel Tumbler",
    price: 18.9,
    original: 31.5,
    sold: 86,
    stock: 100,
    icon: CupSoda,
    bg: "bg-[linear-gradient(135deg,#ffe0d6,#ffb199)]",
  },
  {
    id: "earbuds",
    name: "Wireless Earbuds",
    price: 59,
    original: 99,
    sold: 12,
    stock: 80,
    icon: Headphones,
    bg: "bg-[linear-gradient(135deg,#dfe7fd,#a5b8f3)]",
  },
  {
    id: "cap",
    name: "Baseball Cap",
    price: 12.9,
    original: 21.5,
    sold: 47,
    stock: 60,
    icon: Shirt,
    bg: "bg-[linear-gradient(135deg,#e3f6ef,#9fdcc6)]",
  },
  {
    id: "tote",
    name: "Canvas Tote",
    price: 15.5,
    original: 25.9,
    sold: 33,
    stock: 50,
    icon: ShoppingBag,
    bg: "bg-[linear-gradient(135deg,#fff3cd,#ffd36e)]",
  },
  {
    id: "case",
    name: "Phone Case",
    price: 9.9,
    original: 16.5,
    sold: 71,
    stock: 80,
    icon: Smartphone,
    bg: "bg-[linear-gradient(135deg,#f3e1fb,#d3a6ef)]",
  },
  {
    id: "towel",
    name: "Bath Towel",
    price: 14.9,
    original: 24.9,
    sold: 20,
    stock: 90,
    icon: Waves,
    bg: "bg-[linear-gradient(135deg,#dff5fb,#9ad9ec)]",
  },
]

const COUNTDOWN_MS = 2 * 60 * 60 * 1000

function pad(n: number) {
  return String(n).padStart(2, "0")
}

function Countdown() {
  const [remaining, setRemaining] = useState<number | null>(null)

  useEffect(() => {
    const endAt = Date.now() + COUNTDOWN_MS
    const tick = () => setRemaining(Math.max(0, endAt - Date.now()))
    const first = setTimeout(tick, 0)
    const id = setInterval(tick, 1000)
    return () => {
      clearTimeout(first)
      clearInterval(id)
    }
  }, [])

  const parts =
    remaining === null
      ? ["--", "--", "--"]
      : (() => {
          const s = Math.floor(remaining / 1000)
          return [pad(Math.floor(s / 3600)), pad(Math.floor((s % 3600) / 60)), pad(s % 60)]
        })()

  return (
    <div className="flex items-center gap-0.5">
      {parts.map((p, i) => (
        <span key={i} className="flex items-center gap-0.5">
          {i > 0 && <span className="text-[11px] font-bold text-foreground">:</span>}
          <span className="min-w-[18px] rounded-[3px] bg-foreground px-0.5 py-px text-center text-[11px] font-bold tabular-nums text-background">
            {p}
          </span>
        </span>
      ))}
    </div>
  )
}

function FlashTile({ item }: { item: FlashItem }) {
  const Icon = item.icon
  const discount = Math.round((1 - item.price / item.original) * 100)
  const pct = Math.min(100, Math.round((item.sold / item.stock) * 100))
  const sellingFast = pct >= 70

  return (
    <div className="flex w-[104px] shrink-0 flex-col">
      <div
        className={cn(
          "relative flex aspect-square items-center justify-center rounded-sm",
          item.bg
        )}
      >
        <Icon className="size-11 text-foreground/60" strokeWidth={1.5} />
        <span className="absolute right-0 top-0 rounded-bl-sm bg-[#ffd424] px-1 py-0.5 text-[10px] font-bold leading-none text-primary">
          -{discount}%
        </span>
      </div>
      <p className="mt-1.5 text-center text-[13px] font-semibold leading-none text-primary">
        {formatPrice(item.price)}
      </p>
      <div className="relative mt-1.5 h-4 overflow-hidden rounded-full bg-primary/25">
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-[linear-gradient(90deg,#ee4d2d,#ff7337)]"
          style={{ width: `${pct}%` }}
        />
        <span className="relative z-10 flex h-full items-center justify-center gap-0.5 text-[9px] font-bold uppercase leading-none text-white">
          {sellingFast && <Zap className="size-2.5 fill-current" />}
          {sellingFast ? "Selling fast" : `${item.sold} sold`}
        </span>
      </div>
    </div>
  )
}

/** Flash Sale strip with a live countdown and stock bars. */
export function FlashSale() {
  return (
    <section className="bg-background py-2.5">
      <div className="mb-2 flex items-center justify-between px-3">
        <div className="flex items-center gap-2">
          <h2 className="flex items-center text-[15px] font-extrabold italic tracking-tight text-primary">
            FLASH
            <Zap className="mx-px size-3.5 fill-current" />
            SALE
          </h2>
          <Countdown />
        </div>
        <SeeAll />
      </div>
      <div className="no-scrollbar flex gap-2 overflow-x-auto px-3">
        {FLASH_ITEMS.map((item) => (
          <FlashTile key={item.id} item={item} />
        ))}
      </div>
    </section>
  )
}
