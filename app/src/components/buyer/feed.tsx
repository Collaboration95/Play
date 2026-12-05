"use client"

// /games: vertical swipe feed. Each slide hosts the game itself (GameHost, play mode) in attract mode;
// it auto-starts 5s after the slide is in view, then expands to full screen. The server verdict drives the result.
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  Check,
  ChevronRight,
  ChevronUp,
  Clock,
  Flame,
  Gamepad2,
  Heart,
  Loader2,
  MessageCircle,
  MoreHorizontal,
  Search,
  Share2,
  ShoppingBag,
  ShoppingCart,
  Star,
  Ticket,
  Trophy,
  Users,
  Volume2,
  X,
} from "lucide-react"
import { AnimatePresence, motion } from "motion/react"

import { GameHost } from "@/components/game/GameHost"
import { BottleFill, GameStage, GameVisual } from "@/components/game-visual"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Carousel, CarouselContent, CarouselItem, type CarouselApi } from "@/components/ui/carousel"
import { Progress } from "@/components/ui/progress"
import { Separator } from "@/components/ui/separator"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { PlayStatusResponse } from "@/lib/contracts/api"
import type { FeedItem } from "@/lib/contracts/buyer"
import type { CompleteResponse, GameEvent } from "@/lib/contracts/game-context"
import { api } from "@/lib/game/api"
import { pgGameOf } from "@/lib/game/pg"
import { HERO_GAME } from "@/lib/mock-data"
import { cn } from "@/lib/utils"

import { StatusBar } from "./chrome"
import { feedMeta, formatPrice, hasReward, money, productLook, TEMPLATE_TONE, templateName } from "./look"
import { ResultScreen } from "./result"
import { useToast } from "./toast"

const AUTO_START = 5

type Result = { index: number; verdict: CompleteResponse; metrics: Record<string, number> | null }
type FeedTab = "for-you" | "vouchers" | "friends"

const exhausted = (s?: PlayStatusResponse) => !!s && (s.won || s.tries.left <= 0)

export function GamesFeed({ start }: { start?: string }) {
  const router = useRouter()
  const [all, setAll] = useState<FeedItem[] | null>(null)
  const [tab, setTab] = useState<FeedTab>("for-you")
  const [status, setStatus] = useState<Record<string, PlayStatusResponse>>({})
  const toast = useToast()
  const [loadError, setLoadError] = useState(false)
  const [api_, setApi] = useState<CarouselApi>()
  const [active, setActive] = useState(0)
  const [playing, setPlaying] = useState<number | null>(null)
  const [peek, setPeek] = useState<FeedItem | null>(null)
  const [result, setResult] = useState<Result | null>(null)
  const [nonce, setNonce] = useState<Record<number, number>>({})
  const [instant, setInstant] = useState<Record<number, boolean>>({})
  const [metrics, setMetrics] = useState<Record<number, Record<string, number>>>({})

  const loadFeed = useCallback(() => {
    setLoadError(false)
    api
      .feed()
      .then((r) => setAll(r.items ?? []))
      .catch(() => setLoadError(true))
  }, [])
  useEffect(loadFeed, [loadFeed])

  // Vouchers = only games with a live reward. Friends = games friends played (visual: same list, social sort).
  const items = useMemo(() => {
    if (!all) return null
    if (tab === "vouchers") return all.filter((it) => hasReward(it.pkg, it.rewardRemaining) && (it.rewardRemaining ?? 0) > 0)
    if (tab === "friends") return [...all].sort((a, b) => b.plays - a.plays)
    return all
  }, [all, tab])

  // Tries per buyer + package (server counted). Refetched after every verdict.
  const refreshStatus = useCallback((packageId: string) => {
    api
      .playStatus(packageId)
      .then((s) => setStatus((m) => ({ ...m, [packageId]: s })))
      .catch(() => {})
  }, [])
  useEffect(() => {
    all?.forEach((it) => refreshStatus(it.pkg.id))
  }, [all, refreshStatus])

  // Next keeps this page alive (Activity) while the buyer is on the PDP. When it is hidden, drop the
  // result / in-game state so coming back lands on a fresh feed; when shown again, re-read tries.
  const resultRef = useRef<Result | null>(null)
  useEffect(() => {
    resultRef.current = result
  }, [result])
  useEffect(() => {
    return () => {
      const r = resultRef.current
      if (r) setNonce((n) => ({ ...n, [r.index]: (n[r.index] ?? 0) + 1 }))
      setResult(null)
      setPlaying(null)
      setPeek(null)
      setInstant({})
    }
  }, [])

  const startIndex = useMemo(() => {
    if (!items || !start || tab !== "for-you") return 0
    return Math.max(0, items.findIndex((it) => it.pkg.id === start))
  }, [items, start, tab])

  useEffect(() => setActive(startIndex), [startIndex])

  useEffect(() => {
    if (!api_) return
    const onSelect = () => setActive(api_.selectedScrollSnap())
    api_.on("select", onSelect)
    return () => {
      api_.off("select", onSelect)
    }
  }, [api_])

  const goTo = (i: number) => api_?.scrollTo(i)

  const switchTab = (t: FeedTab) => {
    if (t === tab) return
    setPlaying(null)
    setResult(null)
    setNonce({})
    setInstant({})
    setMetrics({})
    setActive(0)
    setTab(t)
  }

  // Mouse wheel / trackpad + arrow keys: one slide per gesture, no free scrolling.
  const playingRef = useRef(playing)
  useEffect(() => {
    playingRef.current = playing
  }, [playing])
  useEffect(() => {
    if (!api_) return
    const root = api_.rootNode()
    let acc = 0
    let lockedUntil = 0
    let idle: ReturnType<typeof setTimeout> | undefined
    const onWheel = (e: WheelEvent) => {
      if (playingRef.current !== null) return
      e.preventDefault()
      const now = performance.now()
      clearTimeout(idle)
      idle = setTimeout(() => (acc = 0), 180)
      if (now < lockedUntil) return
      acc += e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY
      if (Math.abs(acc) < 45) return
      if (acc > 0) api_.scrollNext()
      else api_.scrollPrev()
      acc = 0
      lockedUntil = now + 550
    }
    const onKey = (e: KeyboardEvent) => {
      if (playingRef.current !== null) return
      if (e.key === "ArrowDown" || e.key === "PageDown") api_.scrollNext()
      else if (e.key === "ArrowUp" || e.key === "PageUp") api_.scrollPrev()
    }
    root.addEventListener("wheel", onWheel, { passive: false })
    window.addEventListener("keydown", onKey)
    return () => {
      clearTimeout(idle)
      root.removeEventListener("wheel", onWheel)
      window.removeEventListener("keydown", onKey)
    }
  }, [api_])

  // Replaying or leaving a slide = a fresh GameHost (new play session).
  const remount = (i: number, startNow: boolean) => {
    setNonce((n) => ({ ...n, [i]: (n[i] ?? 0) + 1 }))
    setInstant((s) => ({ ...s, [i]: startNow }))
    setMetrics((m) => ({ ...m, [i]: {} }))
  }

  const onEvent = (i: number) => (e: GameEvent) => {
    if (e.type === "game.started") setPlaying(i)
    if (e.type === "game.ended") setMetrics((m) => ({ ...m, [i]: e.payload.metrics }))
  }

  // Tries + consolation are counted server-side and arrive on the verdict.
  const onResult = (i: number) => (verdict: CompleteResponse) => {
    setResult({ index: i, verdict, metrics: null })
    const id = items?.[i]?.pkg.id
    if (id) {
      if (verdict.tries)
        setStatus((m) => ({
          ...m,
          [id]: {
            tries: verdict.tries!,
            consolation: verdict.consolation ?? { available: false, label: "", value: 0 },
            won: verdict.verifiedOutcome === "win" || !!m[id]?.won,
          },
        }))
      refreshStatus(id)
    }
  }

  const quit = () => {
    if (playing === null) return
    remount(playing, false)
    setPlaying(null)
  }

  const closeResult = (then?: () => void) => {
    if (!result) return
    const id = items?.[result.index]?.pkg.id
    if (id) refreshStatus(id)
    remount(result.index, false)
    setResult(null)
    setPlaying(null)
    then?.()
  }

  const isPlaying = playing !== null
  // Embla re-inits when opts change; keep the current slide so toggling drag on Play doesn't jump to slide 0.
  const activeRef = useRef(active)
  activeRef.current = active
  const lastStartRef = useRef<number | null>(null)
  const carouselOpts = useMemo(
    () => {
      const fresh = lastStartRef.current !== startIndex
      lastStartRef.current = startIndex
      return { startIndex: fresh ? startIndex : activeRef.current, watchDrag: !isPlaying, duration: 24, skipSnaps: false, dragThreshold: 12 }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isPlaying, startIndex],
  )

  if (!items || !all) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 bg-sky-300 text-white">
        {loadError ? (
          <>
            <p className="font-semibold">Could not load games.</p>
            <Button variant="secondary" onClick={loadFeed}>
              Try again
            </Button>
          </>
        ) : (
          <Loader2 className="size-8 animate-spin" />
        )}
      </div>
    )
  }

  return (
    <div className="relative h-full bg-black">
      {/* Header over the feed */}
      <div
        className={cn(
          "pointer-events-none absolute inset-x-0 top-0 z-20 bg-gradient-to-b from-black/35 to-transparent pb-4 transition-opacity",
          isPlaying && "opacity-0"
        )}
      >
        <StatusBar light />
        <div className={cn("flex items-center justify-between px-3", !isPlaying && "pointer-events-auto")}>
          <Button
            size="icon"
            variant="ghost"
            className="rounded-full text-white hover:bg-white/15 hover:text-white"
            onClick={() => router.push("/shop")}
            aria-label="Close feed"
          >
            <X />
          </Button>
          <Tabs value={tab} onValueChange={(v) => switchTab(v as FeedTab)}>
            <TabsList className="bg-black/25 text-white/75 backdrop-blur">
              <TabsTrigger value="for-you" className="text-inherit data-[state=active]:text-foreground">
                For you
              </TabsTrigger>
              <TabsTrigger value="vouchers" className="text-inherit data-[state=active]:text-foreground">
                Vouchers
              </TabsTrigger>
              <TabsTrigger value="friends" className="text-inherit data-[state=active]:text-foreground">
                Friends
              </TabsTrigger>
            </TabsList>
          </Tabs>
          <Button
            size="icon"
            variant="ghost"
            className="rounded-full text-white hover:bg-white/15 hover:text-white"
            aria-label="Search games"
          >
            <Search />
          </Button>
        </div>
      </div>

      {/* In-game chrome */}
      {isPlaying && !result && (
        <div className="pointer-events-none absolute inset-x-0 top-0 z-40">
          <StatusBar />
          <div className="pointer-events-auto flex items-center justify-between px-3">
            <Button
              size="icon"
              variant="secondary"
              className="rounded-full bg-white/85 text-foreground"
              onClick={quit}
              aria-label="Quit game"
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
        </div>
      )}

      {/* Position dots */}
      {!isPlaying && (
        <div className="absolute top-1/2 right-1.5 z-20 flex -translate-y-1/2 flex-col gap-1.5">
          {items.map((it, i) => (
            <button
              key={it.pkg.id}
              onClick={() => goTo(i)}
              aria-label={`Go to game ${i + 1}`}
              className={cn("w-1.5 rounded-full bg-white/50 transition-all", i === active ? "h-5 bg-white" : "h-1.5")}
            />
          ))}
        </div>
      )}

      {items.length === 0 ? (
        <div className="flex h-full flex-col items-center justify-center gap-3 bg-sky-300 px-8 text-center text-white">
          <Ticket className="size-10" />
          <p className="font-semibold">
            {tab === "vouchers" ? "No vouchers left right now. Check back soon." : "No games yet. Check back soon."}
          </p>
          {tab !== "for-you" && (
            <Button variant="secondary" onClick={() => switchTab("for-you")}>
              Back to For you
            </Button>
          )}
        </div>
      ) : (
        <Carousel
          key={tab}
          orientation="vertical"
          setApi={setApi}
          opts={carouselOpts}
          className="h-full [&>[data-slot=carousel-content]]:h-full"
        >
          <CarouselContent className="mt-0 h-full">
            {items.map((it, i) => (
              <CarouselItem key={it.pkg.id} className="h-full basis-full pt-0">
                <Slide
                  item={it}
                  next={items[i + 1]}
                  active={i === active && !peek && !result && (playing === null || playing === i)}
                  mounted={Math.abs(i - active) <= 1}
                  playing={playing === i}
                  hostKey={nonce[i] ?? 0}
                  status={status[it.pkg.id]}
                  instant={!!instant[i]}
                  onPlay={() => setInstant((s) => ({ ...s, [i]: true }))}
                  onPeek={() => setPeek(it)}
                  onNext={() => goTo(Math.min(i + 1, items.length - 1))}
                  onNavigate={(dir) => goTo(Math.max(0, Math.min(i + dir, items.length - 1)))}
                  onEvent={onEvent(i)}
                  onResult={onResult(i)}
                />
              </CarouselItem>
            ))}
          </CarouselContent>
        </Carousel>
      )}

      {result && items[result.index] && (
        <ResultScreen
          item={items[result.index]}
          verdict={result.verdict}
          metrics={metrics[result.index] ?? null}
          nextName={items[result.index + 1] ? templateName(items[result.index + 1].pkg.gameTemplate) : undefined}
          onRetry={() => {
            const i = result.index
            closeResult(() => setInstant((s) => ({ ...s, [i]: true })))
          }}
          onNext={() => {
            const i = result.index
            closeResult(() => goTo(Math.min(i + 1, items.length - 1)))
          }}
          onClose={() => closeResult()}
        />
      )}

      <PeekSheet
        item={peek}
        onClose={() => setPeek(null)}
        onAddToCart={(name) => toast.show("Added to cart", `${name} · simulated`)}
      />
      {toast.node}
    </div>
  )
}

/** Intro title for a slide: the plan's templateParams.title/subtitle, else the pitch copy for the hero Perfect Fill. */
function gameIntro(pkg: FeedItem["pkg"]): { title: string; subtitle?: string } | null {
  const tp = pkg.gameConfig.templateParams
  const title = typeof tp.title === "string" && tp.title.trim() ? tp.title : undefined
  const subtitle = typeof tp.subtitle === "string" && tp.subtitle.trim() ? tp.subtitle : undefined
  if (title) return { title, subtitle }
  if (pkg.gameTemplate === "perfect-fill" && !pgGameOf(pkg)) return { title: HERO_GAME.title, subtitle: HERO_GAME.subtitle }
  return null
}

function Slide({
  item,
  next,
  active,
  mounted,
  playing,
  hostKey,
  status,
  instant,
  onPlay,
  onPeek,
  onNext,
  onNavigate,
  onEvent,
  onResult,
}: {
  item: FeedItem
  next?: FeedItem
  active: boolean
  mounted: boolean
  playing: boolean
  hostKey: number
  status?: PlayStatusResponse
  instant: boolean
  onPlay: () => void
  onPeek: () => void
  onNext: () => void
  onNavigate: (dir: 1 | -1) => void
  onEvent: (e: GameEvent) => void
  onResult: (r: CompleteResponse) => void
}) {
  const { pkg } = item
  const m = feedMeta(item)
  const look = productLook(pkg.productId)
  const rewarded = hasReward(pkg, item.rewardRemaining)
  const [liked, setLiked] = useState(false)
  const [following, setFollowing] = useState(false)
  const [shared, setShared] = useState(false)
  const [auto, setAuto] = useState(AUTO_START)
  const done = exhausted(status)
  const intro = gameIntro(pkg)

  // Countdown shown on the Play button; GameHost runs the real 5s auto-start timer.
  useEffect(() => {
    if (!active) {
      setAuto(AUTO_START)
      return
    }
    if (playing || auto <= 0 || done) return
    const t = setTimeout(() => setAuto((a) => a - 1), 1000)
    return () => clearTimeout(t)
  }, [active, auto, playing, done])

  return (
    <section className="relative h-full" data-slot="feed-slide" data-package={pkg.id}>
      <GameStage tone={TEMPLATE_TONE[pkg.gameTemplate]} className="h-full">
        <div className="flex h-full flex-col pt-24">
          {/* Live status */}
          <div className={cn("flex items-center gap-2 px-4 transition-opacity", playing && "opacity-0")}>
            <Badge className="gap-1 bg-primary text-primary-foreground">
              <Flame /> {m.tag}
            </Badge>
            <Badge variant="secondary" className="gap-1.5 bg-white/85">
              <span className="size-1.5 animate-pulse rounded-full bg-red-500" />
              {m.playingNow}
            </Badge>
            {status && <TriesBadge status={status} />}
          </div>
          {intro && (
            <div className={cn("px-4 pt-3 transition-opacity", playing && "opacity-0")} data-slot="game-intro">
              <h2 className="text-2xl leading-tight font-extrabold tracking-tight text-slate-900 drop-shadow-sm">{intro.title}</h2>
              {intro.subtitle && <p className="mt-0.5 text-sm font-medium text-slate-700">{intro.subtitle}</p>}
            </div>
          )}

          {/* The game itself: attract mode in this slot, full screen once started. */}
          <div className={cn(playing ? "absolute inset-0 z-30" : "relative flex-1 pr-14 pl-4")}>
            {done && !playing ? (
              <DoneCard item={item} won={!!status?.won} onShop={onPeek} />
            ) : mounted && (
              <GameHost
                key={hostKey}
                pkg={pkg}
                mode="play"
                active={active}
                autoStartMs={done ? 864e5 : instant ? 0 : AUTO_START * 1000}
                onEvent={onEvent}
                onResult={onResult}
                onNavigate={onNavigate}
                className="aspect-auto h-full"
              />
            )}
          </div>

          <div className={cn("transition-opacity", playing && "pointer-events-none opacity-0")}>
            {/* Bottom card: product, reward, social proof, play */}
            <Card className="mx-3 mb-2 gap-2.5 rounded-3xl py-3 shadow-xl">
              <CardContent className="space-y-2.5 px-3">
                <button onClick={onPeek} className="flex w-full items-center gap-2.5 rounded-xl bg-muted p-2 text-left">
                  <span
                    className={cn(
                      "flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gradient-to-br text-xl",
                      look.gradient
                    )}
                  >
                    {pkg.gameTemplate === "perfect-fill" ? <BottleFill level={70} size="xs" /> : look.emoji}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-semibold">{pkg.productName}</span>
                    </span>
                    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <span className="font-bold text-primary">{formatPrice(pkg.price, pkg.currency)}</span>
                      <Star className="size-3 fill-amber-400 text-amber-400" /> {m.rating} · {m.sold}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-0.5">
                    <span className="flex items-center text-xs font-medium text-primary">
                      Peek <ChevronRight className="size-3.5" />
                    </span>
                    <span
                      data-slot="seller-chip"
                      className="max-w-24 truncate rounded-full bg-background px-1.5 py-px text-[9px] font-semibold text-muted-foreground"
                    >
                      {look.seller}
                    </span>
                  </span>
                </button>

                {rewarded ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5 font-semibold">
                        <Ticket className="size-4 text-primary" /> Win {money(pkg.reward.value, pkg.currency)} off
                      </span>
                      <span className="flex items-center gap-1 text-muted-foreground">
                        <Clock className="size-3" /> {m.endsIn} · {item.rewardRemaining} of {pkg.reward.quantity} left
                      </span>
                    </div>
                    <Progress
                      value={((item.rewardRemaining ?? 0) / Math.max(1, pkg.reward.quantity)) * 100}
                      className="h-1.5"
                    />
                  </div>
                ) : (
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Gamepad2 className="size-4" /> Just for fun, no voucher on this one
                  </p>
                )}

                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <div className="flex -space-x-2">
                    {m.friends.map((f) => (
                      <Avatar key={f} className="size-6 border-2 border-background">
                        <AvatarFallback className="bg-accent text-[9px] font-semibold text-accent-foreground">
                          {f}
                        </AvatarFallback>
                      </Avatar>
                    ))}
                  </div>
                  <span className="min-w-0 flex-1 truncate">{m.friendsLine}</span>
                  <span className="flex shrink-0 items-center gap-1">
                    <Trophy className="size-3.5 text-amber-500" /> {m.topScore}
                  </span>
                </div>

                <div className="flex gap-2">
                  {done ? (
                    <Button size="lg" className="h-11 flex-1 rounded-full text-base" onClick={onPeek}>
                      {status?.won ? <Check /> : <ShoppingBag />}
                      {status?.won ? "Voucher won · shop now" : "Out of tries · shop now"}
                    </Button>
                  ) : (
                  <Button size="lg" className="relative h-11 flex-1 overflow-hidden rounded-full text-base" onClick={onPlay}>
                    <span
                      aria-hidden
                      className="absolute inset-y-0 left-0 bg-white/20 transition-[width] duration-1000 ease-linear"
                      style={{ width: `${((AUTO_START - auto) / AUTO_START) * 100}%` }}
                    />
                    <Gamepad2 /> Play · {pkg.gameConfig.durationSeconds}s
                    {active && (
                      <span className="rounded-full bg-white/25 px-2 py-0.5 text-xs tabular-nums">{auto}s</span>
                    )}
                  </Button>
                  )}
                  <Button size="lg" variant="outline" className="h-11 rounded-full" onClick={onPeek}>
                    <ShoppingBag /> Shop
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Next game peek */}
            <button
              onClick={onNext}
              className="mx-auto mb-1.5 flex h-7 items-center justify-center gap-1.5 rounded-full bg-black/30 px-3 text-xs font-medium text-white backdrop-blur"
            >
              <ChevronUp className="size-4" />
              {next
                ? `Next: ${templateName(next.pkg.gameTemplate)}${
                    hasReward(next.pkg, next.rewardRemaining) ? ` · win ${money(next.pkg.reward.value, next.pkg.currency)} off` : ""
                  }`
                : "You're all caught up"}
            </button>
          </div>
        </div>
      </GameStage>

      {/* Right rail */}
      {!playing && (
        <div className="absolute right-3 bottom-[262px] z-10 flex flex-col items-center gap-3.5">
          <button
            className="relative"
            onClick={() => setFollowing((f) => !f)}
            aria-label={following ? `Unfollow ${look.seller}` : `Follow ${look.seller}`}
          >
            <Avatar className="size-10 border-2 border-white">
              <AvatarFallback className="bg-primary text-[11px] font-bold text-primary-foreground">
                {look.seller.slice(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <span
              className={cn(
                "absolute -bottom-1.5 left-1/2 flex size-4 -translate-x-1/2 items-center justify-center rounded-full text-[10px] font-bold text-white transition-colors",
                following ? "bg-emerald-500" : "bg-primary"
              )}
            >
              {following ? <Check className="size-2.5" /> : "+"}
            </span>
          </button>
          <RailButton label={liked ? bump(m.likes) : m.likes} onClick={() => setLiked((l) => !l)}>
            <motion.span key={String(liked)} initial={{ scale: liked ? 0.5 : 1 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 12 }} className="flex">
              <Heart className={cn(liked && "fill-red-500 text-red-500")} />
            </motion.span>
          </RailButton>
          <RailButton label={m.comments}>
            <MessageCircle />
          </RailButton>
          <RailButton label="Challenge">
            <Users />
          </RailButton>
          <RailButton
            label={shared ? "Copied" : "Share"}
            onClick={() => {
              const url = `${window.location.origin}/games?start=${encodeURIComponent(pkg.id)}`
              navigator.clipboard?.writeText(url).catch(() => {})
              setShared(true)
              setTimeout(() => setShared(false), 1500)
            }}
          >
            {shared ? <Check /> : <Share2 />}
          </RailButton>
        </div>
      )}
    </section>
  )
}

// "1.2k" -> "1.2k" stays, "840" -> "841": a liked count nudges up by one when it is a plain number.
const bump = (n: string) => (/^\d+$/.test(n) ? String(Number(n) + 1) : n)

// Shown instead of the game once the buyer won or used every try (POST /api/play would 409).
function DoneCard({ item, won, onShop }: { item: FeedItem; won: boolean; onShop: () => void }) {
  const { pkg } = item
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      data-slot="slide-done"
      className="flex h-full flex-col items-center justify-center gap-3 text-center"
    >
      <h2 className="text-3xl font-black tracking-tight text-white italic drop-shadow-[0_3px_0_rgba(15,23,42,0.35)]">
        {templateName(pkg.gameTemplate)}
      </h2>
      <div className="opacity-80">
        <GameVisual template={pkg.gameTemplate} level={75} size="sm" />
      </div>
      <div className="rounded-2xl bg-white/90 px-4 py-2.5 shadow-lg">
        <p className="flex items-center justify-center gap-1.5 text-sm font-bold">
          {won ? <Check className="size-4 text-emerald-600" /> : <Ticket className="size-4 text-primary" />}
          {won ? `You won ${money(pkg.reward.value, pkg.currency)} off` : "You used all your tries"}
        </p>
        <p className="text-xs text-muted-foreground">
          {won ? "Your voucher is applied on the product page" : "Any voucher you took is waiting on the product"}
        </p>
      </div>
      <Button size="sm" variant="secondary" className="rounded-full bg-white/90" onClick={onShop}>
        <ShoppingBag /> See product
      </Button>
    </motion.div>
  )
}

function TriesBadge({ status }: { status: PlayStatusResponse }) {
  const { tries, won } = status
  return (
    <AnimatePresence mode="popLayout">
      <motion.span
        key={`${tries.left}-${won}`}
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        data-slot="tries-badge"
        className={cn(
          "ml-auto flex h-[22px] items-center gap-1.5 rounded-full px-2 text-xs font-semibold shadow-sm",
          won ? "bg-emerald-500 text-white" : tries.left > 0 ? "bg-white/85 text-foreground" : "bg-black/45 text-white"
        )}
      >
        {won ? (
          <>
            <Check className="size-3" /> Won
          </>
        ) : (
          <>
            <span className="flex gap-0.5">
              {Array.from({ length: tries.max }).map((_, i) => (
                <span key={i} className={cn("size-1.5 rounded-full", i < tries.left ? "bg-primary" : "bg-current opacity-25")} />
              ))}
            </span>
            {tries.left > 0 ? `${tries.left} ${tries.left === 1 ? "try" : "tries"} left` : "No tries left"}
          </>
        )}
      </motion.span>
    </AnimatePresence>
  )
}

function RailButton({ children, label, onClick }: { children: React.ReactNode; label: string; onClick?: () => void }) {
  return (
    <button onClick={onClick} className="flex flex-col items-center gap-0.5 text-white">
      <span className="flex size-10 items-center justify-center rounded-full bg-black/25 backdrop-blur [&_svg]:size-5">
        {children}
      </span>
      <span className="text-[10px] font-semibold drop-shadow">{label}</span>
    </button>
  )
}

function PeekSheet({
  item,
  onClose,
  onAddToCart,
}: {
  item: FeedItem | null
  onClose: () => void
  onAddToCart: (name: string) => void
}) {
  const pkg = item?.pkg
  const m = item ? feedMeta(item) : null
  const look = pkg ? productLook(pkg.productId) : null
  const rewarded = item && pkg ? hasReward(pkg, item.rewardRemaining) : false
  return (
    <Sheet open={!!item} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="bottom" className="mx-auto max-w-[390px] gap-0 rounded-t-3xl p-0">
        {item && pkg && m && look && (
          <>
            <SheetHeader className="flex-row items-center gap-3 pb-2">
              <div
                className={cn(
                  "flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br text-4xl",
                  look.gradient
                )}
              >
                {pkg.gameTemplate === "perfect-fill" ? <BottleFill level={70} size="xs" /> : look.emoji}
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <SheetTitle className="text-base">{pkg.productName}</SheetTitle>
                <SheetDescription className="flex items-center gap-1">
                  <Star className="size-3.5 fill-amber-400 text-amber-400" />
                  {m.rating} · {m.sold} · {look.seller}
                </SheetDescription>
                <p className="text-xl font-bold text-primary">{formatPrice(pkg.price, pkg.currency)}</p>
              </div>
            </SheetHeader>

            <div className="space-y-3 px-4 pb-2">
              <div className="flex flex-wrap gap-1.5">
                {pkg.productFeatures.map((f) => (
                  <Badge key={f} variant="secondary">
                    {f}
                  </Badge>
                ))}
              </div>
              {rewarded && (
                <div className="flex items-center gap-3 rounded-xl border border-dashed border-primary/50 bg-accent/50 p-3">
                  <Ticket className="size-5 shrink-0 text-primary" />
                  <div className="flex-1 text-sm">
                    <p className="font-semibold">
                      Play first: pay {formatPrice(Math.max(0, pkg.price - pkg.reward.value), pkg.currency)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Win {money(pkg.reward.value, pkg.currency)} off · 1 per shopper · {item.rewardRemaining} left · sample
                    </p>
                  </div>
                </div>
              )}
              <Separator />
              <p className="text-xs text-muted-foreground">Peek keeps your place in the feed. Close to keep playing.</p>
            </div>

            <SheetFooter className="grid grid-cols-2 gap-2 pt-2 pb-6">
              <Button
                variant="outline"
                className="h-11 border-primary text-primary hover:text-primary"
                onClick={() => {
                  onAddToCart(pkg.productName)
                  onClose()
                }}
              >
                <ShoppingCart /> Add to Cart
              </Button>
              <Button className="h-11" asChild>
                <Link href={`/product/${encodeURIComponent(pkg.productId)}?game=${pkg.gameTemplate}`}>
                  <ShoppingBag /> Shop now
                </Link>
              </Button>
            </SheetFooter>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}
