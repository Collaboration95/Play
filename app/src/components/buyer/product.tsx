"use client"

// /product/[productId]: PDP with the buyer's best voucher for this product applied (GET /api/vouchers?productId=).
import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { motion } from "motion/react"
import {
  ArrowLeft,
  ChevronRight,
  Clock,
  Gamepad2,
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
import { products as sampleProducts, shops } from "@/lib/mock-data"
import { cn } from "@/lib/utils"

import { StatusBar } from "./chrome"
import { formatPrice, productLook, productMeta, templateName } from "./look"
import { useToast } from "./toast"

const CONSOLATION_PREFIX = "PCC-" // matches lib/server/play.ts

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

/** Live HH:MM:SS (or Dd HH:MM:SS) countdown for the voucher row. */
function countdown(iso: string | null, now: number) {
  if (!iso || !now) return ""
  const ms = Math.max(0, new Date(iso).getTime() - now)
  const pad = (n: number) => String(n).padStart(2, "0")
  const d = Math.floor(ms / 864e5)
  const h = Math.floor((ms % 864e5) / 36e5)
  const m = Math.floor((ms % 36e5) / 6e4)
  const sec = Math.floor((ms % 6e4) / 1e3)
  return `${d ? `${d}d ` : ""}${pad(h)}:${pad(m)}:${pad(sec)}`
}

function pickBest(vouchers: Voucher[], now: number) {
  return vouchers
    .filter((v) => new Date(v.expiresAt).getTime() > now)
    .sort((a, b) => b.value - a.value)[0]
}

export function ProductScreen({
  productId,
  game,
}: {
  productId: string
  game?: string
  /** Ignored: the consolation voucher now comes from /api/vouchers like any voucher. */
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
  const [cart, setCart] = useState(3)
  const [bought, setBought] = useState(false)
  const toast = useToast()

  useEffect(() => {
    setNow(Date.now())
    const t = setInterval(() => setNow(Date.now()), 1000)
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
  // Mall badge only for Shopee Mall shops (seed shop tier); products published in the demo have no tier.
  const shopId = sampleProducts.find((x) => x.productId === product.productId)?.shopId
  const isMall = shops.find((s) => s.shopId === shopId)?.tier === "Mall"
  const currency = product.currency ?? "MYR"
  const applied: Applied | null = voucher
    ? {
        value: voucher.value,
        label: voucher.label,
        source: voucher.code.startsWith(CONSOLATION_PREFIX) ? "Consolation" : `Won in ${templateName(game)}`,
        expiresAt: voucher.expiresAt,
        code: voucher.code,
      }
    : null
  const off = applied ? Math.min(applied.value, product.price) : 0
  const isBottle = product.productId === "bottle-001" || game === "perfect-fill"
  const total = product.price - off
  const addToCart = () => {
    setCart((c) => c + 1)
    toast.show("Added to cart", `${product.productName}${off > 0 ? ` · ${applied!.label} voucher kept` : ""}`)
  }
  const buyNow = () => {
    setBought(true)
    toast.show(
      `Order placed · ${formatPrice(total, currency)}`,
      off > 0 ? `${applied!.label.toUpperCase()} voucher used · simulated, no payment` : "Simulated, no payment taken"
    )
  }

  return (
    <div className="relative flex h-full flex-col bg-muted/40">
      {toast.node}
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
                <motion.span
                  key={cart}
                  initial={{ scale: 1.6 }}
                  animate={{ scale: 1 }}
                  className="absolute -top-0.5 -right-0.5 flex size-4 items-center justify-center rounded-full bg-primary text-[9px] text-white"
                >
                  {cart}
                </motion.span>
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
              {isMall && <Badge className="mr-1.5 h-5 rounded-sm px-1 align-middle text-[10px]">Mall</Badge>}
              {product.productName}
            </p>
            <button onClick={() => setLiked((l) => !l)} aria-label="Like">
              <Heart className={cn("size-5", liked && "fill-primary text-primary")} />
            </button>
          </div>
          <div className="flex items-baseline gap-2">
            <motion.span
              key={off}
              initial={off > 0 ? { y: -8, opacity: 0 } : false}
              animate={{ y: 0, opacity: 1 }}
              className="text-2xl font-bold text-primary"
              data-slot="price-after-voucher"
            >
              {formatPrice(total, currency)}
            </motion.span>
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
                {applied.code && (
                  <p className="mt-0.5 flex items-center gap-1.5 text-[10px] text-muted-foreground">
                    <span className="rounded bg-background px-1 font-mono">{applied.code}</span>
                    <span className="font-mono tabular-nums" data-slot="voucher-countdown">
                      {countdown(applied.expiresAt, now)}
                    </span>
                    <span>· sample</span>
                  </p>
                )}
              </div>
              <ChevronRight className="size-4 text-muted-foreground" />
            </motion.div>
          ) : (
            <button
              onClick={() => router.push("/games")}
              className="flex w-full items-center gap-3 rounded-xl border border-dashed border-primary/40 p-3 text-left"
            >
              <Gamepad2 className="size-5 shrink-0 text-primary" />
              <div className="flex-1">
                <p className="text-sm font-semibold">No voucher yet</p>
                <p className="text-xs text-muted-foreground">Play a 20-second game to win one</p>
              </div>
              <ChevronRight className="size-4 text-muted-foreground" />
            </button>
          )}
        </div>

        <div className="mt-2 space-y-3 bg-background px-4 py-3 text-sm">
          <Row icon={Truck} label="Free shipping" detail="Receive by 9 to 11 Dec" />
          <Separator />
          <Row icon={Store} label={seller} detail={`${isMall ? "Mall seller" : "Preferred seller"} · replies in 1 hr`} />
          <Separator />
          <div className="flex flex-wrap gap-1.5">
            {product.productFeatures.map((f) => (
              <Badge key={f} variant="secondary">
                {f}
              </Badge>
            ))}
          </div>
        </div>

        <div className="px-4 py-4">
          <Button
            variant="ghost"
            className="w-full rounded-full text-muted-foreground"
            onClick={() => router.push("/games")}
            data-slot="play-another"
          >
            <Gamepad2 /> Play another game
          </Button>
        </div>
      </div>

      {/* Sticky actions */}
      <div className="grid grid-cols-2 gap-2 border-t bg-background px-3 pt-2 pb-6">
        <Button
          variant="outline"
          size="lg"
          className="h-12 border-primary text-primary hover:text-primary"
          onClick={addToCart}
        >
          <ShoppingCart /> Add to Cart
        </Button>
        <Button size="lg" className="h-12 flex-col gap-0 leading-tight" onClick={buyNow}>
          {bought ? "Buy again" : "Buy Now"}
          <span className="text-[10px] font-normal opacity-90">{formatPrice(total, currency)}</span>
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
