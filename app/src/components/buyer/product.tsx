"use client"

// /product/[productId]: PDP with the buyer's best voucher for this product applied (GET /api/vouchers?productId=).
import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { motion } from "motion/react"
import {
  ArrowLeft,
  ChevronRight,
  Clock,
  Heart,
  Loader2,
  MoreHorizontal,
  Share2,
  ShoppingCart,
  Star,
  Store,
  Ticket,
  Truck,
} from "lucide-react"

import { BottleFill } from "@/components/game-visual"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import type { UIProduct } from "@/lib/contracts/api"
import type { Voucher } from "@/lib/contracts/buyer"
import { api } from "@/lib/game/api"
import { products as sampleProducts } from "@/lib/mock-data"
import { cn } from "@/lib/utils"

import { StatusBar } from "./chrome"
import { formatPrice, money, productLook, productMeta, templateName } from "./look"

type Applied = { value: number; label: string; source: string; expiresAt: string | null; code?: string }

function expiresIn(iso: string | null, now: number) {
  if (!iso) return "valid today"
  const ms = new Date(iso).getTime() - now
  if (!Number.isFinite(ms)) return ""
  if (ms <= 0) return "expired"
  const d = Math.floor(ms / 864e5)
  const h = Math.floor((ms % 864e5) / 36e5)
  const m = Math.floor((ms % 36e5) / 6e4)
  return `expires in ${d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`}`
}

function pickBest(vouchers: Voucher[], now: number) {
  return vouchers
    .filter((v) => new Date(v.expiresAt).getTime() > now)
    .sort((a, b) => b.value - a.value)[0]
}

export function ProductScreen({
  productId,
  game,
  consolation,
}: {
  productId: string
  game?: string
  consolation?: boolean
}) {
  const router = useRouter()
  const [product, setProduct] = useState<UIProduct | null | undefined>(
    () => {
      const p = sampleProducts.find((x) => x.productId === productId)
      return p ? { ...p, imageUrl: "", storefrontUrl: "" } : undefined
    }
  )
  const [voucher, setVoucher] = useState<Voucher | null | undefined>(undefined)
  const [now, setNow] = useState(0)
  const [liked, setLiked] = useState(false)

  useEffect(() => {
    setNow(Date.now())
    const t = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(t)
  }, [])

  // Products published during the demo are not in the sample catalogue: ask the server.
  useEffect(() => {
    if (product) return
    api
      .products()
      .then((list) => setProduct(list.find((p) => p.productId === productId) ?? null))
      .catch(() => setProduct(null))
  }, [product, productId])

  useEffect(() => {
    let cancelled = false
    api
      .vouchers(productId)
      .then((r) => !cancelled && setVoucher(pickBest(r.vouchers ?? [], Date.now()) ?? null))
      .catch(() => !cancelled && setVoucher(null)) // graceful: show the PDP without a voucher
    return () => {
      cancelled = true
    }
  }, [productId])

  if (product === null) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 bg-muted/40 p-6 text-center">
        <p className="font-semibold">Product not found</p>
        <Button variant="outline" onClick={() => router.push("/shop")}>
          Back to Shopee
        </Button>
      </div>
    )
  }
  if (!product) {
    return (
      <div className="flex h-full items-center justify-center bg-muted/40">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  const look = productLook(product.productId)
  const meta = productMeta(product.productId)
  const seller = product.seller ?? look.seller
  const currency = product.currency ?? "MYR"
  const applied: Applied | null = voucher
    ? {
        value: voucher.value,
        label: voucher.label,
        source: `Won in ${templateName(game)}`,
        expiresAt: voucher.expiresAt,
        code: voucher.code,
      }
    : voucher === null && consolation
      ? { value: 1, label: `${money(1, currency)} off`, source: "Consolation", expiresAt: null }
      : null
  const off = applied ? Math.min(applied.value, product.price) : 0
  const isBottle = product.productId === "bottle-001" || game === "perfect-fill"

  return (
    <div className="flex h-full flex-col bg-muted/40">
      <div className="no-scrollbar flex-1 overflow-y-auto">
        {/* Gallery */}
        <div className={cn("relative bg-gradient-to-br", look.pdpGradient)}>
          <StatusBar />
          <div className="absolute inset-x-0 top-9 z-10 flex items-center justify-between px-3">
            <Button
              size="icon"
              variant="ghost"
              className="rounded-full bg-black/10 text-primary"
              onClick={() => (window.history.length > 1 ? router.back() : router.push("/games"))}
              aria-label="Back"
            >
              <ArrowLeft />
            </Button>
            <div className="flex gap-1">
              <Button size="icon" variant="ghost" className="rounded-full bg-black/10 text-primary" aria-label="Share">
                <Share2 />
              </Button>
              <Button size="icon" variant="ghost" className="relative rounded-full bg-black/10 text-primary" aria-label="Cart">
                <ShoppingCart />
                <span className="absolute -top-0.5 -right-0.5 flex size-4 items-center justify-center rounded-full bg-primary text-[9px] text-white">
                  3
                </span>
              </Button>
              <Button size="icon" variant="ghost" className="rounded-full bg-black/10 text-primary" aria-label="More">
                <MoreHorizontal />
              </Button>
            </div>
          </div>
          <div className="flex h-72 items-end justify-center pb-4">
            {isBottle ? (
              <BottleFill level={70} target={75} size="sm" />
            ) : (
              <span className="mb-10 text-8xl drop-shadow-lg">{look.emoji}</span>
            )}
          </div>
          <Badge variant="secondary" className="absolute right-3 bottom-3 bg-white/80">
            1/8
          </Badge>
        </div>

        {/* Title + price */}
        <div className="space-y-2 bg-background px-4 py-3">
          <div className="flex items-start gap-2">
            <p className="flex-1 font-semibold">
              <Badge className="mr-1.5 h-5 rounded-sm px-1 align-middle text-[10px]">Mall</Badge>
              {product.productName}
            </p>
            <button onClick={() => setLiked((l) => !l)} aria-label="Like">
              <Heart className={cn("size-5", liked && "fill-primary text-primary")} />
            </button>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold text-primary">{formatPrice(product.price - off, currency)}</span>
            {off > 0 && (
              <>
                <span className="text-sm text-muted-foreground line-through">{formatPrice(product.price, currency)}</span>
                <Badge variant="outline" className="border-primary text-primary">
                  after voucher
                </Badge>
              </>
            )}
          </div>
          <p className="flex items-center gap-1 text-sm text-muted-foreground">
            <Star className="size-4 fill-amber-400 text-amber-400" />
            <span className="font-medium text-foreground">{meta.rating}</span> · {meta.sold}
          </p>
        </div>

        {/* Voucher row with expiry */}
        <div className="mt-2 bg-background px-4 py-3" data-slot="voucher-row">
          {voucher === undefined ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Checking your vouchers...
            </p>
          ) : applied ? (
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 300, damping: 18 }}
              className="flex items-center gap-3 rounded-xl border border-primary/40 bg-accent/60 p-3"
            >
              <Ticket className="size-5 shrink-0 text-primary" />
              <div className="flex-1">
                <p className="text-sm font-semibold">{applied.label.toUpperCase()} voucher applied</p>
                <p className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Clock className="size-3" />
                  {applied.source} · {now ? expiresIn(applied.expiresAt, now) : ""}
                </p>
                {applied.code && <p className="font-mono text-[10px] text-muted-foreground">{applied.code} · sample</p>}
              </div>
              <ChevronRight className="size-4 text-muted-foreground" />
            </motion.div>
          ) : (
            <p className="text-sm text-muted-foreground">No voucher applied</p>
          )}
        </div>

        <div className="mt-2 space-y-3 bg-background px-4 py-3 text-sm">
          <Row icon={Truck} label="Free shipping" detail="Receive by 9 to 11 Dec" />
          <Separator />
          <Row icon={Store} label={seller} detail="Mall seller · replies in 1 hr" />
          <Separator />
          <div className="flex flex-wrap gap-1.5">
            {product.productFeatures.map((f) => (
              <Badge key={f} variant="secondary">
                {f}
              </Badge>
            ))}
          </div>
        </div>
      </div>

      {/* Sticky actions */}
      <div className="grid grid-cols-2 gap-2 border-t bg-background px-3 pt-2 pb-6">
        <Button variant="outline" size="lg" className="h-12 border-primary text-primary hover:text-primary">
          <ShoppingCart /> Add to Cart
        </Button>
        <Button size="lg" className="h-12 flex-col gap-0 leading-tight">
          Buy Now
          {off > 0 && <span className="text-[10px] font-normal opacity-90">{formatPrice(product.price - off, currency)}</span>}
        </Button>
      </div>
    </div>
  )
}

function Row({ icon: Icon, label, detail }: { icon: typeof Truck; label: string; detail: string }) {
  return (
    <div className="flex items-center gap-3">
      <Icon className="size-5 text-primary" />
      <div className="flex-1">
        <p className="font-medium">{label}</p>
        <p className="text-xs text-muted-foreground">{detail}</p>
      </div>
      <ChevronRight className="size-4 text-muted-foreground" />
    </div>
  )
}
