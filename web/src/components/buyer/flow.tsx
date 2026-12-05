"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import {
  ArrowLeft,
  ChevronUp,
  SkipForward,
  Bell,
  CheckCircle2,
  ChevronRight,
  Clock,
  Gamepad2,
  Heart,
  Home,
  MoreHorizontal,
  Play,
  RotateCcw,
  ScanLine,
  Search,
  Share2,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Star,
  Store,
  Ticket,
  Truck,
  Tv,
  User,
  Video,
  Volume2,
  X,
  XCircle,
} from "lucide-react"

import { BottleFill, GameStage } from "@/components/game-visual"
import { PhoneFrame } from "@/components/phone-frame"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Progress } from "@/components/ui/progress"
import { Separator } from "@/components/ui/separator"
import { feed, formatPrice, templateById } from "@/lib/mock-data"
import { cn } from "@/lib/utils"

import { StatusBar } from "./chrome"
import { FeedScreen } from "./feed"
import type { Screen } from "./screens"


const campaign = feed[0] // Perfect Fill x 750ml Water Bottle
const product = campaign.product
const reward = campaign.reward!
const DURATION = campaign.gameConfig.durationSeconds
const TARGET = 75 // % of bottle height that equals 750ml
const TOLERANCE = 4 // +/- % counted as a perfect fill
const MAX_TRIES = 3
const VOUCHER_DAYS = 7

const toMl = (level: number) => Math.round((level / TARGET) * 750)
const accuracy = (level: number) => Math.max(0, Math.round(100 - (Math.abs(toMl(level) - 750) / 750) * 100))

function NextGame({ onClick }: { onClick?: () => void }) {
  return (
    <Button variant="ghost" className="w-full text-muted-foreground" onClick={onClick}>
      <SkipForward /> Next game: Cap Toss
    </Button>
  )
}

function ProductReveal() {
  return (
    <Card className="w-full flex-row items-center gap-3 p-2.5 text-left shadow-lg">
      <div className={cn("flex size-12 items-center justify-center overflow-hidden rounded-lg bg-gradient-to-br", product.gradient)}>
        <BottleFill level={70} size="xs" />
      </div>
      <CardContent className="min-w-0 flex-1 px-0">
        <p className="truncate text-sm font-semibold">{product.productName}</p>
        <div className="mt-1 flex flex-wrap gap-1">
          {product.productFeatures.map((f) => (
            <Badge key={f} variant="secondary" className="px-1.5 text-[10px]">
              {f}
            </Badge>
          ))}
        </div>
      </CardContent>
      <p className="text-sm font-bold text-primary">{formatPrice(product.price)}</p>
    </Card>
  )
}

type Outcome = { level: number; tries: number }

export function BuyerFlow({ initial }: { initial: Screen }) {
  const [screen, setScreen] = useState<Screen>(initial)
  const [outcome, setOutcome] = useState<Outcome>(
    initial === "miss" ? { level: 88, tries: 1 } : { level: 74, tries: 1 }
  )
  const [claimed, setClaimed] = useState<"none" | "main" | "consolation">(
    initial === "pdp" ? "main" : "none"
  )

  const finish = (level: number) => {
    const tries = screen === "playing" ? outcome.tries : 1
    const hit = Math.abs(level - TARGET) <= TOLERANCE
    setOutcome({ level, tries })
    setScreen(hit ? "win" : "miss")
  }

  return (
    <PhoneFrame>
      {screen === "home" && <HomeScreen onPlay={() => setScreen("feed")} />}
      {(screen === "feed" || screen === "feed-next" || screen === "peek") && (
        <FeedScreen
          startIndex={screen === "feed-next" ? 1 : 0}
          staticFrame={initial === screen}
          peekOpen={initial === "peek" && screen === "peek"}
          onPlay={() => setScreen("playing")}
          onShop={() => setScreen("pdp")}
          onClose={() => setScreen("home")}
        />
      )}
      {(screen === "rules" || screen === "playing") && (
        <GameScreen
          key={`${screen}-${outcome.tries}`}
          mode={screen}
          staticFrame={initial === "playing"}
          onStart={() => setScreen("playing")}
          onClose={() => setScreen("home")}
          onShop={() => setScreen("pdp")}
          onFinish={finish}
        />
      )}
      {screen === "win" && (
        <WinScreen
          level={outcome.level}
          claimed={claimed === "main"}
          onClaim={() => setClaimed("main")}
          onShop={() => {
            setClaimed("main")
            setScreen("pdp")
          }}
          onClose={() => setScreen("home")}
          onNext={() => setScreen("feed-next")}
        />
      )}
      {screen === "miss" && (
        <MissScreen
          level={outcome.level}
          triesLeft={MAX_TRIES - outcome.tries}
          consolationClaimed={claimed === "consolation"}
          onRetry={() => {
            setOutcome((o) => ({ ...o, tries: o.tries + 1 }))
            setScreen("playing")
          }}
          onConsolation={() => {
            setClaimed("consolation")
            setScreen("pdp")
          }}
          onClose={() => setScreen("home")}
          onNext={() => setScreen("feed-next")}
        />
      )}
      {screen === "pdp" && (
        <ProductScreen voucher={claimed} onBack={() => setScreen("home")} />
      )}
    </PhoneFrame>
  )
}

/* ------------------------------------------------------------------ */
/* Shared chrome                                                       */
/* ------------------------------------------------------------------ */


function ShopLogo() {
  return (
    <div className="flex items-center gap-1.5 text-primary">
      <span className="flex size-7 items-center justify-center rounded-md bg-primary text-sm font-black text-primary-foreground">
        S
      </span>
      <span className="text-xl font-semibold tracking-tight">Shopee</span>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 1. Discover                                                         */
/* ------------------------------------------------------------------ */

const shortcuts = [
  { label: "Shopee Mall", icon: Store },
  { label: "Shopee Live", icon: Tv },
  { label: "Shopee Video", icon: Video },
  { label: "Shopee Games", icon: Gamepad2, active: true },
]

function HomeScreen({ onPlay }: { onPlay: () => void }) {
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
              <button
                key={label}
                onClick={onPlay}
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
                  <Sparkles className="size-2.5" /> Win RM5
                </Badge>
              </button>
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
          <button
            onClick={onPlay}
            className="relative w-full overflow-hidden rounded-2xl bg-gradient-to-br from-violet-600 via-fuchsia-500 to-orange-400 p-4 text-left text-white shadow-md"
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
          </button>
        </div>

        {/* Play & Shop row */}
        <Card className="mx-3 gap-3 py-3">
          <div className="flex items-center justify-between px-3">
            <p className="font-semibold">Play &amp; Shop</p>
            <button className="flex items-center text-xs text-muted-foreground">
              See more <ChevronRight className="size-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2 px-3">
            {feed.map((c, i) => {
              const tpl = templateById(c.gameTemplate)
              return (
                <button
                  key={c.campaignId}
                  onClick={i === 0 ? onPlay : undefined}
                  className="overflow-hidden rounded-xl border text-left"
                >
                  <div
                    className={cn(
                      "relative flex aspect-square items-center justify-center bg-gradient-to-br text-4xl",
                      c.product.gradient
                    )}
                  >
                    {c.gameTemplate === "perfect-fill" ? (
                      <BottleFill level={60} size="xs" />
                    ) : (
                      c.product.emoji
                    )}
                    <span className="absolute right-1.5 bottom-1.5 flex size-6 items-center justify-center rounded-full bg-black/35 text-white">
                      <Play className="size-3 fill-current" />
                    </span>
                  </div>
                  <div className="p-1.5">
                    <p className="truncate text-xs font-semibold">{tpl.name}</p>
                    <p className="text-[10px] font-medium text-primary">
                      {c.reward ? `Win RM${c.reward.value} off` : "Play for fun"}
                    </p>
                  </div>
                </button>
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
          { l: "Live", i: Tv },
          { l: "Video", i: Video },
          { l: "Me", i: User },
        ].map(({ l, i: Icon, a }) => (
          <span
            key={l}
            className={cn(
              "flex flex-col items-center gap-0.5 text-muted-foreground",
              a && "text-primary"
            )}
          >
            <Icon className="size-5" />
            {l}
          </span>
        ))}
      </nav>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 2 + 3. Game: rules overlay on first frame, then play                */
/* ------------------------------------------------------------------ */

const AUTO_START_SECONDS = 5

function GameScreen({
  mode,
  staticFrame,
  onStart,
  onClose,
  onShop,
  onFinish,
}: {
  mode: "rules" | "playing"
  staticFrame: boolean
  onStart: () => void
  onClose: () => void
  onShop: () => void
  onFinish: (level: number) => void
}) {
  const playing = mode === "playing"
  const [level, setLevel] = useState(staticFrame ? 62 : 0)
  const [left, setLeft] = useState(staticFrame ? 14 : DURATION)
  const raf = useRef(0)
  const levelRef = useRef(0)
  const done = useRef(false)
  // Auto-start: if the shopper neither taps start nor leaves, play begins after 5s.
  const [auto, setAuto] = useState(staticFrame ? 3 : AUTO_START_SECONDS)

  useEffect(() => {
    if (playing || staticFrame) return
    if (auto <= 0) {
      onStart()
      return
    }
    const t = setTimeout(() => setAuto((a) => a - 1), 1000)
    return () => clearTimeout(t)
  }, [auto, playing, staticFrame, onStart])

  const stop = useCallback(
    (l: number) => {
      if (done.current) return
      done.current = true
      cancelAnimationFrame(raf.current)
      setTimeout(() => onFinish(l), 450)
    },
    [onFinish]
  )

  // Water rises and falls (4s per cycle); the clock runs for DURATION seconds.
  useEffect(() => {
    if (!playing || staticFrame) return
    const start = performance.now()
    const tick = (t: number) => {
      const s = (t - start) / 1000
      const phase = (s % 4) / 4
      const l = (phase < 0.5 ? phase * 2 : 2 - phase * 2) * 100
      levelRef.current = l
      setLevel(l)
      const remaining = Math.max(0, DURATION - s)
      setLeft(Math.ceil(remaining))
      if (remaining <= 0) return stop(0)
      raf.current = requestAnimationFrame(tick)
    }
    raf.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf.current)
  }, [playing, staticFrame, stop])

  return (
    <GameStage className="h-full text-white">
     <div className="relative flex h-full flex-col">
      <StatusBar />
      <div className="flex items-center justify-between px-3">
        <Button
          size="icon"
          variant="secondary"
          className="rounded-full bg-white/85 text-foreground"
          onClick={onClose}
          aria-label="Close"
        >
          <X />
        </Button>
        <div className="flex gap-2">
          <Button size="icon" variant="secondary" className="rounded-full bg-white/85 text-foreground" aria-label="Sound">
            <Volume2 />
          </Button>
          <Button size="icon" variant="secondary" className="rounded-full bg-white/85 text-foreground" aria-label="More">
            <MoreHorizontal />
          </Button>
        </div>
      </div>

      <div className="mt-2 flex flex-col items-center gap-2 px-6">
        <h1 className="text-4xl font-black tracking-tight text-amber-300 italic drop-shadow-[0_3px_0_rgba(30,64,175,0.9)]">
          Perfect Fill
        </h1>
        <Badge className="h-8 gap-1.5 rounded-full bg-sky-900/70 px-3 text-base font-bold text-white">
          <Clock className="size-4" /> {left}s
        </Badge>
        <Progress
          value={(left / DURATION) * 100}
          className="h-1.5 w-40 bg-white/30 [&>[data-slot=progress-indicator]]:bg-white"
        />
      </div>

      <button
        disabled={!playing}
        onClick={() => stop(levelRef.current)}
        className="flex flex-1 flex-col items-center justify-center outline-none"
        aria-label="Stop the water"
      >
        <BottleFill level={level} target={TARGET} />
      </button>

      <div className="px-6 pb-8">
        <Button
          size="lg"
          disabled={!playing}
          onClick={() => stop(levelRef.current)}
          className="h-14 w-full rounded-full border-4 border-white bg-sky-600 text-lg font-extrabold text-white shadow-lg hover:bg-sky-700 disabled:opacity-100"
        >
          👆 Tap to stop!
        </Button>
      </div>

      {/* Rules overlay: shown on the first frame of the game itself */}
      {!playing && (
        <div className="absolute inset-0 flex flex-col justify-end bg-black/45 p-3 backdrop-blur-[1px]">
          <Card className="gap-3 rounded-3xl py-4">
            <CardContent className="space-y-3 px-4">
              <div className="flex items-center gap-3 rounded-xl bg-muted p-2">
                <div
                  className={cn(
                    "flex size-12 items-center justify-center rounded-lg bg-gradient-to-br text-2xl",
                    product.gradient
                  )}
                >
                  {product.emoji}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{product.productName}</p>
                  <p className="text-sm font-bold text-primary">{formatPrice(product.price)}</p>
                </div>
                <Badge variant="outline" className="text-[10px]">
                  {product.seller}
                </Badge>
              </div>
              <div>
                <p className="text-lg font-bold">Can you fill it to 750ml?</p>
                <p className="text-sm text-muted-foreground">
                  Water rises and falls. Tap when it hits the line.
                </p>
              </div>
              <ul className="space-y-2 text-sm">
                <Rule icon={Clock}>{DURATION} seconds, {MAX_TRIES} tries</Rule>
                <Rule icon={Ticket}>
                  Within 30ml wins <b>RM{reward.value} off</b> ({reward.remaining} left)
                </Rule>
                <Rule icon={ShoppingBag}>Voucher works on this product only</Rule>
              </ul>
              <Button
                size="lg"
                className="relative h-12 w-full overflow-hidden rounded-full text-base"
                onClick={onStart}
              >
                <span
                  aria-hidden
                  className="absolute inset-y-0 left-0 bg-white/20 transition-[width] duration-1000 ease-linear"
                  style={{ width: `${((AUTO_START_SECONDS - auto) / AUTO_START_SECONDS) * 100}%` }}
                />
                <Gamepad2 /> Tap to start
                <span className="ml-1 rounded-full bg-white/25 px-2 py-0.5 text-sm tabular-nums">
                  {auto}s
                </span>
              </Button>
              <p className="-mt-1 text-center text-xs text-muted-foreground" aria-live="polite">
                Starts automatically in {auto}s
              </p>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <button onClick={onShop} className="font-medium text-primary">
                  Skip, just shop
                </button>
                <span className="flex items-center gap-1">
                  <ChevronUp className="size-3.5" /> Swipe up for next game
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
     </div>
    </GameStage>
  )
}

function Rule({ icon: Icon, children }: { icon: typeof Clock; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-2.5">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
        <Icon className="size-4" />
      </span>
      <span>{children}</span>
    </li>
  )
}

/* ------------------------------------------------------------------ */
/* 4a. Win                                                             */
/* ------------------------------------------------------------------ */

function Confetti() {
  const bits = ["bg-amber-300", "bg-pink-400", "bg-sky-300", "bg-lime-300", "bg-white"]
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {Array.from({ length: 22 }).map((_, i) => (
        <span
          key={i}
          className={cn("absolute h-3 w-1.5 rounded-sm opacity-90", bits[i % bits.length])}
          style={{
            left: `${(i * 37) % 100}%`,
            top: `${(i * 53) % 55}%`,
            transform: `rotate(${(i * 47) % 180}deg)`,
          }}
        />
      ))}
    </div>
  )
}

function VoucherTicket({ value, label, muted = false }: { value: number; label: string; muted?: boolean }) {
  return (
    <div
      className={cn(
        "relative flex w-full items-stretch overflow-hidden rounded-2xl shadow-xl",
        muted ? "bg-white" : "bg-primary"
      )}
    >
      <div
        className={cn(
          "flex w-20 items-center justify-center border-r-2 border-dashed",
          muted ? "border-primary/30 text-primary" : "border-white/50 text-white"
        )}
      >
        <Ticket className="size-9" />
      </div>
      <div className={cn("flex-1 px-4 py-4", muted ? "text-foreground" : "bg-amber-50 text-foreground")}>
        <p className="text-3xl font-black text-primary">RM{value} OFF</p>
        <p className="text-sm font-semibold">{label}</p>
        <p className="text-xs text-muted-foreground">
          {product.productName} · valid {VOUCHER_DAYS} days
        </p>
        <p className="text-[10px] text-muted-foreground">
          1 per shopper · {reward.remaining} of {reward.quantity} left · sample, demo only
        </p>
      </div>
      <span className="absolute top-1/2 -left-2 size-4 -translate-y-1/2 rounded-full bg-black/10" />
    </div>
  )
}

function WinScreen({
  level,
  claimed,
  onClaim,
  onShop,
  onClose,
  onNext,
}: {
  onNext: () => void
  level: number
  claimed: boolean
  onClaim: () => void
  onShop: () => void
  onClose: () => void
}) {
  return (
    <div className="relative flex h-full flex-col bg-gradient-to-b from-violet-500 via-fuchsia-400 to-orange-200">
      <Confetti />
      <StatusBar light />
      <div className="px-3">
        <Button size="icon" variant="secondary" className="rounded-full bg-white/85" onClick={onClose} aria-label="Close">
          <X />
        </Button>
      </div>
      <div className="relative flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
        <h1 className="-rotate-3 text-4xl leading-none font-black text-white drop-shadow-[0_3px_0_rgba(124,45,18,0.8)]">
          Challenge completed!
        </h1>
        <div className="w-full -rotate-2">
          <VoucherTicket value={reward.value} label="Voucher" />
        </div>
        <Badge className="h-8 gap-1.5 rounded-full bg-white px-3 text-sm text-foreground shadow">
          <CheckCircle2 className="size-4 text-success" /> You filled {toMl(level)}ml · {accuracy(level)}% accurate
        </Badge>
        <ProductReveal />
      </div>
      <div className="relative space-y-2 bg-background/95 px-5 pt-4 pb-8">
        <Button size="lg" className="h-12 w-full rounded-full text-base" onClick={onClaim} disabled={claimed}>
          {claimed ? (
            <>
              <CheckCircle2 /> Saved to My Vouchers
            </>
          ) : (
            "Claim voucher"
          )}
        </Button>
        <Button size="lg" variant="outline" className="h-12 w-full rounded-full text-base" onClick={onShop}>
          <ShoppingBag /> Shop the product
        </Button>
        <NextGame onClick={onNext} />
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 4b. Miss                                                            */
/* ------------------------------------------------------------------ */

function MissScreen({
  level,
  triesLeft,
  consolationClaimed,
  onRetry,
  onConsolation,
  onClose,
  onNext,
}: {
  onNext: () => void
  level: number
  triesLeft: number
  consolationClaimed: boolean
  onRetry: () => void
  onConsolation: () => void
  onClose: () => void
}) {
  const ml = toMl(level)
  const timedOut = level === 0
  return (
    <div className="flex h-full flex-col bg-gradient-to-b from-sky-500 to-sky-200">
      <StatusBar light />
      <div className="px-3">
        <Button size="icon" variant="secondary" className="rounded-full bg-white/85" onClick={onClose} aria-label="Close">
          <X />
        </Button>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center text-white">
        <h1 className="text-4xl font-black drop-shadow-[0_3px_0_rgba(12,74,110,0.8)]">
          {timedOut ? "Time's up!" : "So close!"}
        </h1>
        <BottleFill level={Math.min(level, 100)} target={TARGET} size="sm" />
        <Badge className="h-8 gap-1.5 rounded-full bg-white px-3 text-sm text-foreground shadow">
          <XCircle className="size-4 text-destructive" />
          {timedOut ? "No pour stopped" : `${ml}ml, ${Math.abs(ml - 750)}ml ${ml > 750 ? "over" : "short"}`}
        </Badge>
      </div>

      <Card className="mx-3 mb-6 gap-3 rounded-3xl py-4">
        <CardContent className="space-y-3 px-4">
          <div className="flex items-center justify-between">
            <p className="font-semibold">Try again for RM{reward.value} off</p>
            <div className="flex gap-1">
              {Array.from({ length: MAX_TRIES }).map((_, i) => (
                <span
                  key={i}
                  className={cn("size-2.5 rounded-full", i < triesLeft ? "bg-primary" : "bg-muted")}
                />
              ))}
            </div>
          </div>
          <Button
            size="lg"
            className="h-12 w-full rounded-full text-base"
            onClick={onRetry}
            disabled={triesLeft <= 0}
          >
            <RotateCcw /> {triesLeft > 0 ? `Retry (${triesLeft} left)` : "No tries left today"}
          </Button>
          <Separator />
          <div className="flex items-center gap-3 rounded-xl border border-dashed border-primary/50 bg-accent/50 p-3">
            <Ticket className="size-6 shrink-0 text-primary" />
            <div className="flex-1 text-sm">
              <p className="font-semibold">Consolation: RM1 off</p>
              <p className="text-xs text-muted-foreground">Ends your tries for this product</p>
            </div>
            <Button size="sm" variant="outline" onClick={onConsolation} disabled={consolationClaimed}>
              Take it &amp; shop
            </Button>
          </div>
          <NextGame onClick={onNext} />
        </CardContent>
      </Card>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 5. PDP with voucher applied                                         */
/* ------------------------------------------------------------------ */

function ProductScreen({
  voucher,
  onBack,
}: {
  voucher: "none" | "main" | "consolation"
  onBack: () => void
}) {
  const off = voucher === "main" ? reward.value : voucher === "consolation" ? 1 : 0
  const [liked, setLiked] = useState(false)
  return (
    <div className="flex h-full flex-col bg-muted/40">
      <div className="no-scrollbar flex-1 overflow-y-auto">
        {/* Gallery */}
        <div className="relative bg-gradient-to-br from-sky-100 to-sky-300">
          <StatusBar />
          <div className="absolute inset-x-0 top-9 z-10 flex items-center justify-between px-3">
            <Button size="icon" variant="ghost" className="rounded-full bg-black/10 text-primary" onClick={onBack} aria-label="Back">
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
            <BottleFill level={70} target={TARGET} size="sm" />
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
              {product.productName} (BPA Free)
            </p>
            <button onClick={() => setLiked((l) => !l)} aria-label="Like">
              <Heart className={cn("size-5", liked && "fill-primary text-primary")} />
            </button>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold text-primary">{formatPrice(product.price - off)}</span>
            {off > 0 && (
              <>
                <span className="text-sm text-muted-foreground line-through">
                  {formatPrice(product.price)}
                </span>
                <Badge variant="outline" className="border-primary text-primary">
                  after voucher
                </Badge>
              </>
            )}
          </div>
          <p className="flex items-center gap-1 text-sm text-muted-foreground">
            <Star className="size-4 fill-amber-400 text-amber-400" />
            <span className="font-medium text-foreground">4.9</span> · 2.3k sold
          </p>
        </div>

        {/* Voucher row with expiry */}
        <div className="mt-2 bg-background px-4 py-3">
          {off > 0 ? (
            <div className="flex items-center gap-3 rounded-xl border border-primary/40 bg-accent/60 p-3">
              <Ticket className="size-5 shrink-0 text-primary" />
              <div className="flex-1">
                <p className="text-sm font-semibold">RM{off} OFF voucher applied</p>
                <p className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Clock className="size-3" />
                  {voucher === "main" ? "Won in Perfect Fill" : "Consolation"} · expires in 6d 23h
                </p>
              </div>
              <ChevronRight className="size-4 text-muted-foreground" />
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No voucher applied</p>
          )}
        </div>

        <div className="mt-2 space-y-3 bg-background px-4 py-3 text-sm">
          <Row icon={Truck} label="Free shipping" detail="Receive by 9 to 11 Dec" />
          <Separator />
          <Row icon={Store} label={product.seller} detail="Mall seller · replies in 1 hr" />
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
          {off > 0 && <span className="text-[10px] font-normal opacity-90">{formatPrice(product.price - off)}</span>}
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
