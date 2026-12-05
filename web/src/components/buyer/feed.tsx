"use client"

import { useEffect, useRef, useState } from "react"
import {
  ChevronRight,
  ChevronUp,
  Clock,
  Flame,
  Gamepad2,
  Heart,
  MessageCircle,
  Search,
  Share2,
  ShoppingBag,
  ShoppingCart,
  Star,
  Ticket,
  Trophy,
  Users,
  X,
} from "lucide-react"

import { BottleFill, GameStage, GameVisual } from "@/components/game-visual"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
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
import { feed, formatPrice, templateById, type Campaign } from "@/lib/mock-data"
import { cn } from "@/lib/utils"

import { StatusBar } from "./chrome"

const AUTO_START = 5

// Feed-only presentation data. Sample numbers for the mock, not real metrics.
const meta: Record<
  string,
  {
    tone: "sky" | "sunset" | "lilac"
    cue: string
    playingNow: string
    playedToday: string
    likes: string
    comments: string
    friends: string[]
    friendsLine: string
    topScore: string
    endsIn: string
    rating: string
    sold: string
    tag: string
  }
> = {
  "cmp-bottle": {
    tone: "sky",
    cue: "Stop the water at 750ml",
    playingNow: "214 playing now",
    playedToday: "1,284 played today",
    likes: "1.2k",
    comments: "86",
    friends: ["AI", "WK", "NS"],
    friendsLine: "Aina, Wei Kiat + 12 friends won",
    topScore: "Top score 100%",
    endsIn: "Ends in 2d",
    rating: "4.9",
    sold: "2.3k sold",
    tag: "Trending #1",
  },
  "cmp-cap": {
    tone: "sunset",
    cue: "Toss the cap onto the matching colour",
    playingNow: "98 playing now",
    playedToday: "907 played today",
    likes: "840",
    comments: "41",
    friends: ["JL", "MH"],
    friendsLine: "Jia Ling + 4 friends played",
    topScore: "Top score 5 of 5",
    endsIn: "Ends in 5d",
    rating: "4.8",
    sold: "1.1k sold",
    tag: "New this week",
  },
  "cmp-case": {
    tone: "lilac",
    cue: "Pick the case that fits before it drops",
    playingNow: "57 playing now",
    playedToday: "512 played today",
    likes: "390",
    comments: "18",
    friends: ["RZ"],
    friendsLine: "Rizal played this",
    topScore: "Top score 3 of 3",
    endsIn: "Always on",
    rating: "4.7",
    sold: "860 sold",
    tag: "Just for fun",
  },
}

export function FeedScreen({
  startIndex,
  staticFrame,
  peekOpen,
  onPlay,
  onShop,
  onClose,
}: {
  startIndex: number
  staticFrame: boolean
  peekOpen: boolean
  onPlay: () => void
  onShop: () => void
  onClose: () => void
}) {
  const scroller = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(startIndex)
  const [peek, setPeek] = useState<Campaign | null>(peekOpen ? feed[startIndex] : null)

  useEffect(() => {
    const el = scroller.current
    if (el && startIndex) el.scrollTo({ top: startIndex * el.clientHeight })
  }, [startIndex])

  const onScroll = () => {
    const el = scroller.current
    if (el) setActive(Math.round(el.scrollTop / el.clientHeight))
  }

  const goTo = (i: number) => {
    const el = scroller.current
    if (el) el.scrollTo({ top: i * el.clientHeight, behavior: "smooth" })
  }

  return (
    <div className="relative h-full bg-black">
      {/* Header over the feed */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 bg-gradient-to-b from-black/35 to-transparent pb-4">
        <StatusBar light />
        <div className="pointer-events-auto flex items-center justify-between px-3">
          <Button
            size="icon"
            variant="ghost"
            className="rounded-full text-white hover:bg-white/15 hover:text-white"
            onClick={onClose}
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

      {/* Position dots */}
      <div className="absolute top-1/2 right-1.5 z-20 flex -translate-y-1/2 flex-col gap-1.5">
        {feed.map((c, i) => (
          <button
            key={c.campaignId}
            onClick={() => goTo(i)}
            aria-label={`Go to game ${i + 1}`}
            className={cn(
              "w-1.5 rounded-full bg-white/50 transition-all",
              i === active ? "h-5 bg-white" : "h-1.5"
            )}
          />
        ))}
      </div>

      <div
        ref={scroller}
        onScroll={onScroll}
        className="no-scrollbar h-full snap-y snap-mandatory overflow-y-scroll"
      >
        {feed.map((c, i) => (
          <Slide
            key={c.campaignId}
            campaign={c}
            next={feed[i + 1]}
            active={i === active}
            staticFrame={staticFrame}
            onPlay={c.gameTemplate === "perfect-fill" ? onPlay : undefined}
            onPeek={() => setPeek(c)}
            onNext={() => goTo(Math.min(i + 1, feed.length - 1))}
          />
        ))}
      </div>

      <PeekSheet campaign={peek} onClose={() => setPeek(null)} onShop={onShop} />
    </div>
  )
}

function Slide({
  campaign,
  next,
  active,
  staticFrame,
  onPlay,
  onPeek,
  onNext,
}: {
  campaign: Campaign
  next?: Campaign
  active: boolean
  staticFrame: boolean
  onPlay?: () => void
  onPeek: () => void
  onNext: () => void
}) {
  const m = meta[campaign.campaignId]
  const tpl = templateById(campaign.gameTemplate)
  const { product, reward } = campaign
  const [liked, setLiked] = useState(false)
  const [auto, setAuto] = useState(staticFrame ? 3 : AUTO_START)
  const [attract, setAttract] = useState(55)

  // Attract loop: the game animates on its own while the slide is in view.
  useEffect(() => {
    if (!active || staticFrame) return
    const t = setInterval(() => setAttract((l) => (l >= 95 ? 10 : l + 3)), 120)
    return () => clearInterval(t)
  }, [active, staticFrame])

  // Auto-start only on the slide in view, and only for playable games.
  useEffect(() => {
    if (!active || staticFrame || !onPlay) return
    if (auto <= 0) return onPlay()
    const t = setTimeout(() => setAuto((a) => a - 1), 1000)
    return () => clearTimeout(t)
  }, [active, auto, staticFrame, onPlay])

  useEffect(() => {
    if (!active) setAuto(AUTO_START)
  }, [active])

  return (
    <section className="relative h-full snap-start snap-always">
      <GameStage tone={m.tone} className="h-full">
        <div className="flex h-full flex-col pt-24">
          {/* Live status */}
          <div className="flex items-center gap-2 px-4">
            <Badge className="gap-1 bg-primary text-primary-foreground">
              <Flame /> {m.tag}
            </Badge>
            <Badge variant="secondary" className="gap-1.5 bg-white/85">
              <span className="size-1.5 animate-pulse rounded-full bg-red-500" />
              {m.playingNow}
            </Badge>
          </div>

          {/* Game preview (attract mode) */}
          <div className="flex flex-1 flex-col items-center justify-center gap-3 pr-14 pl-4">
            <p className="text-center text-3xl font-black tracking-tight text-white italic drop-shadow-[0_2px_0_rgba(15,23,42,0.45)]">
              {tpl.name}
            </p>
            <p className="rounded-full bg-black/25 px-3 py-1 text-sm font-semibold text-white backdrop-blur">
              {m.cue}
            </p>
            <div className="pointer-events-none origin-center scale-[0.8]">
              {campaign.gameTemplate === "perfect-fill" ? (
                <BottleFill level={attract} size="sm" />
              ) : (
                <GameVisual template={campaign.gameTemplate} size="sm" />
              )}
            </div>
          </div>

          {/* Bottom card: product, reward, social proof, play */}
          <Card className="mx-3 mb-2 gap-2.5 rounded-3xl py-3 shadow-xl">
            <CardContent className="space-y-2.5 px-3">
              <button
                onClick={onPeek}
                className="flex w-full items-center gap-2.5 rounded-xl bg-muted p-2 text-left"
              >
                <span
                  className={cn(
                    "flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gradient-to-br text-xl",
                    product.gradient
                  )}
                >
                  {campaign.gameTemplate === "perfect-fill" ? <BottleFill level={70} size="xs" /> : product.emoji}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{product.productName}</span>
                  <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <span className="font-bold text-primary">{formatPrice(product.price)}</span>
                    <Star className="size-3 fill-amber-400 text-amber-400" /> {m.rating} · {m.sold}
                  </span>
                </span>
                <span className="flex items-center text-xs font-medium text-primary">
                  Peek <ChevronRight className="size-3.5" />
                </span>
              </button>

              {reward ? (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 font-semibold">
                      <Ticket className="size-4 text-primary" /> Win RM{reward.value} off
                    </span>
                    <span className="flex items-center gap-1 text-muted-foreground">
                      <Clock className="size-3" /> {m.endsIn} · {reward.remaining} of {reward.quantity} left
                    </span>
                  </div>
                  <Progress value={(reward.remaining / reward.quantity) * 100} className="h-1.5" />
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
                <Button
                  size="lg"
                  className="relative h-11 flex-1 overflow-hidden rounded-full text-base"
                  onClick={onPlay}
                  disabled={!onPlay}
                >
                  {onPlay && (
                    <span
                      aria-hidden
                      className="absolute inset-y-0 left-0 bg-white/20 transition-[width] duration-1000 ease-linear"
                      style={{ width: `${((AUTO_START - auto) / AUTO_START) * 100}%` }}
                    />
                  )}
                  <Gamepad2 /> Play · {campaign.gameConfig.durationSeconds}s
                  {onPlay && active && (
                    <span className="rounded-full bg-white/25 px-2 py-0.5 text-xs tabular-nums">
                      {auto}s
                    </span>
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
            className="flex h-9 items-center justify-center gap-1.5 text-xs font-medium text-white"
          >
            <ChevronUp className="size-4" />
            {next
              ? `Next: ${templateById(next.gameTemplate).name}${next.reward ? ` · win RM${next.reward.value} off` : ""}`
              : "You're all caught up"}
          </button>
        </div>
      </GameStage>

      {/* Right rail */}
      <div className="absolute right-3 bottom-[262px] z-10 flex flex-col items-center gap-3.5">
        <div className="relative">
          <Avatar className="size-10 border-2 border-white">
            <AvatarFallback className="bg-primary text-[11px] font-bold text-primary-foreground">
              {product.seller.slice(0, 2).toUpperCase()}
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
    </section>
  )
}

function RailButton({
  children,
  label,
  onClick,
}: {
  children: React.ReactNode
  label: string
  onClick?: () => void
}) {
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
  campaign,
  onClose,
  onShop,
}: {
  campaign: Campaign | null
  onClose: () => void
  onShop: () => void
}) {
  const c = campaign
  const m = c ? meta[c.campaignId] : null
  return (
    <Sheet open={!!c} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="bottom" className="mx-auto max-w-[390px] gap-0 rounded-t-3xl p-0">
        {c && m && (
          <>
            <SheetHeader className="flex-row items-center gap-3 pb-2">
              <div
                className={cn(
                  "flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br text-4xl",
                  c.product.gradient
                )}
              >
                {c.gameTemplate === "perfect-fill" ? <BottleFill level={70} size="xs" /> : c.product.emoji}
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <SheetTitle className="text-base">{c.product.productName}</SheetTitle>
                <SheetDescription className="flex items-center gap-1">
                  <Star className="size-3.5 fill-amber-400 text-amber-400" />
                  {m.rating} · {m.sold} · {c.product.seller}
                </SheetDescription>
                <p className="text-xl font-bold text-primary">{formatPrice(c.product.price)}</p>
              </div>
            </SheetHeader>

            <div className="space-y-3 px-4 pb-2">
              <div className="flex flex-wrap gap-1.5">
                {c.product.productFeatures.map((f) => (
                  <Badge key={f} variant="secondary">
                    {f}
                  </Badge>
                ))}
              </div>
              {c.reward && (
                <div className="flex items-center gap-3 rounded-xl border border-dashed border-primary/50 bg-accent/50 p-3">
                  <Ticket className="size-5 shrink-0 text-primary" />
                  <div className="flex-1 text-sm">
                    <p className="font-semibold">
                      Play first: pay {formatPrice(c.product.price - c.reward.value)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Win RM{c.reward.value} off · 1 per shopper · {c.reward.remaining} left · sample
                    </p>
                  </div>
                </div>
              )}
              <Separator />
              <p className="text-xs text-muted-foreground">
                Peek keeps your place in the feed. Close to keep playing.
              </p>
            </div>

            <SheetFooter className="grid grid-cols-2 gap-2 pt-2 pb-6">
              <Button variant="outline" className="h-11 border-primary text-primary hover:text-primary">
                <ShoppingCart /> Add to Cart
              </Button>
              <Button className="h-11" onClick={onShop}>
                View product
              </Button>
            </SheetFooter>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}
