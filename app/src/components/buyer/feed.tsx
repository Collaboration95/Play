"use client"

// /games: vertical swipe feed. Each slide hosts the game itself (GameHost, play mode) in attract mode;
// it auto-starts 5s after the slide is in view, then expands to full screen. The server verdict drives the result.
import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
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

import { GameHost } from "@/components/game/GameHost"
import { BottleFill, GameStage } from "@/components/game-visual"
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
import type { FeedItem } from "@/lib/contracts/buyer"
import type { CompleteResponse, GameEvent } from "@/lib/contracts/game-context"
import { api } from "@/lib/game/api"
import { cn } from "@/lib/utils"

import { StatusBar } from "./chrome"
import { feedMeta, formatPrice, hasReward, money, productLook, TEMPLATE_TONE, templateName } from "./look"
import { MAX_TRIES, ResultScreen } from "./result"

const AUTO_START = 5

type Result = { index: number; verdict: CompleteResponse; metrics: Record<string, number> | null }

const TRIES_KEY = "pc_tries"
function loadTries(): Record<string, number> {
  try {
    return JSON.parse(sessionStorage.getItem(TRIES_KEY) ?? "{}")
  } catch {
    return {}
  }
}

export function GamesFeed({ start }: { start?: string }) {
  const router = useRouter()
  const [items, setItems] = useState<FeedItem[] | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [api_, setApi] = useState<CarouselApi>()
  const [active, setActive] = useState(0)
  const [playing, setPlaying] = useState<number | null>(null)
  const [peek, setPeek] = useState<FeedItem | null>(null)
  const [result, setResult] = useState<Result | null>(null)
  const [nonce, setNonce] = useState<Record<number, number>>({})
  const [instant, setInstant] = useState<Record<number, boolean>>({})
  const [metrics, setMetrics] = useState<Record<number, Record<string, number>>>({})
  const [tries, setTries] = useState<Record<string, number>>({})

  useEffect(() => setTries(loadTries()), [])

  const loadFeed = useCallback(() => {
    setLoadError(false)
    api
      .feed()
      .then((r) => setItems(r.items ?? []))
      .catch(() => setLoadError(true))
  }, [])
  useEffect(loadFeed, [loadFeed])

  const startIndex = useMemo(() => {
    if (!items || !start) return 0
    return Math.max(0, items.findIndex((it) => it.pkg.id === start))
  }, [items, start])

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

  const onResult = (i: number) => (verdict: CompleteResponse) => {
    const pkgId = items![i].pkg.id
    if (verdict.verifiedOutcome !== "win") {
      setTries((t) => {
        const next = { ...t, [pkgId]: (t[pkgId] ?? 0) + 1 }
        sessionStorage.setItem(TRIES_KEY, JSON.stringify(next))
        return next
      })
    }
    setResult({ index: i, verdict, metrics: null })
  }

  const quit = () => {
    if (playing === null) return
    remount(playing, false)
    setPlaying(null)
  }

  const closeResult = (then?: () => void) => {
    if (!result) return
    remount(result.index, false)
    setResult(null)
    setPlaying(null)
    then?.()
  }

  if (!items) {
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

  const isPlaying = playing !== null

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
          <Tabs defaultValue="for-you">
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
        <div className="flex h-full items-center justify-center bg-sky-300 text-white">No games yet. Check back soon.</div>
      ) : (
        <Carousel
          orientation="vertical"
          setApi={setApi}
          opts={{ startIndex, watchDrag: !isPlaying, duration: 22 }}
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
                  instant={!!instant[i]}
                  onPlay={() => setInstant((s) => ({ ...s, [i]: true }))}
                  onPeek={() => setPeek(it)}
                  onNext={() => goTo(Math.min(i + 1, items.length - 1))}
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
          triesLeft={Math.max(0, MAX_TRIES - (tries[items[result.index].pkg.id] ?? 0))}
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

      <PeekSheet item={peek} onClose={() => setPeek(null)} />
    </div>
  )
}

function Slide({
  item,
  next,
  active,
  mounted,
  playing,
  hostKey,
  instant,
  onPlay,
  onPeek,
  onNext,
  onEvent,
  onResult,
}: {
  item: FeedItem
  next?: FeedItem
  active: boolean
  mounted: boolean
  playing: boolean
  hostKey: number
  instant: boolean
  onPlay: () => void
  onPeek: () => void
  onNext: () => void
  onEvent: (e: GameEvent) => void
  onResult: (r: CompleteResponse) => void
}) {
  const { pkg } = item
  const m = feedMeta(item)
  const look = productLook(pkg.productId)
  const rewarded = hasReward(pkg, item.rewardRemaining)
  const [liked, setLiked] = useState(false)
  const [auto, setAuto] = useState(AUTO_START)

  // Countdown shown on the Play button; GameHost runs the real 5s auto-start timer.
  useEffect(() => {
    if (!active) {
      setAuto(AUTO_START)
      return
    }
    if (playing || auto <= 0) return
    const t = setTimeout(() => setAuto((a) => a - 1), 1000)
    return () => clearTimeout(t)
  }, [active, auto, playing])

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
          </div>

          {/* The game itself: attract mode in this slot, full screen once started. */}
          <div className={cn(playing ? "absolute inset-0 z-30" : "relative flex-1 pr-14 pl-4")}>
            {mounted && (
              <GameHost
                key={hostKey}
                pkg={pkg}
                mode="play"
                active={active}
                autoStartMs={instant ? 0 : AUTO_START * 1000}
                onEvent={onEvent}
                onResult={onResult}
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
                    <span className="block truncate text-sm font-semibold">{pkg.productName}</span>
                    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <span className="font-bold text-primary">{formatPrice(pkg.price, pkg.currency)}</span>
                      <Star className="size-3 fill-amber-400 text-amber-400" /> {m.rating} · {m.sold}
                    </span>
                  </span>
                  <span className="flex items-center text-xs font-medium text-primary">
                    Peek <ChevronRight className="size-3.5" />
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
          <div className="relative">
            <Avatar className="size-10 border-2 border-white">
              <AvatarFallback className="bg-primary text-[11px] font-bold text-primary-foreground">
                {look.seller.slice(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <span className="absolute -bottom-1.5 left-1/2 flex size-4 -translate-x-1/2 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-white">
              +
            </span>
          </div>
          <RailButton label={liked ? "Liked" : m.likes} onClick={() => setLiked((l) => !l)}>
            <Heart className={cn(liked && "fill-red-500 text-red-500")} />
          </RailButton>
          <RailButton label={m.comments}>
            <MessageCircle />
          </RailButton>
          <RailButton label="Challenge">
            <Users />
          </RailButton>
          <RailButton label="Share">
            <Share2 />
          </RailButton>
        </div>
      )}
    </section>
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

function PeekSheet({ item, onClose }: { item: FeedItem | null; onClose: () => void }) {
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
              <Button variant="outline" className="h-11 border-primary text-primary hover:text-primary">
                <ShoppingCart /> Add to Cart
              </Button>
              <Button className="h-11" asChild>
                <Link href={`/product/${encodeURIComponent(pkg.productId)}?game=${pkg.gameTemplate}`}>View product</Link>
              </Button>
            </SheetFooter>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}
