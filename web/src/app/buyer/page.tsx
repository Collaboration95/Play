"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import {
  ArrowLeft,
  ChevronUp,
  Gift,
  Heart,
  RotateCcw,
  Share2,
  ShoppingBag,
  Store,
  Ticket,
  Trophy,
} from "lucide-react"

import { BottleFill, GameVisual } from "@/components/game-visual"
import { PhoneFrame } from "@/components/phone-frame"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { feed, formatPrice, templateById, type Campaign } from "@/lib/mock-data"
import { cn } from "@/lib/utils"

type Result = { campaign: Campaign; score: number; label: string }

export default function BuyerFeedPage() {
  const scroller = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(0)
  const [result, setResult] = useState<Result | null>(null)
  const [claimed, setClaimed] = useState<Record<string, boolean>>({})

  // Only the slide in view is "active" and accepts input.
  const onScroll = () => {
    const el = scroller.current
    if (!el) return
    setActive(Math.round(el.scrollTop / el.clientHeight))
  }

  const next = () => {
    setResult(null)
    const el = scroller.current
    if (!el) return
    const i = Math.min(active + 1, feed.length - 1)
    el.scrollTo({ top: i * el.clientHeight, behavior: "smooth" })
  }

  return (
    <PhoneFrame dark className="bg-black text-white">
      {/* Top bar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between bg-gradient-to-b from-black/50 to-transparent px-3 pt-3 pb-6">
        <Button variant="ghost" size="icon" asChild className="pointer-events-auto text-white hover:bg-white/10 hover:text-white">
          <Link href="/" aria-label="Home">
            <ArrowLeft />
          </Link>
        </Button>
        <Tabs defaultValue="play" className="pointer-events-auto">
          <TabsList className="bg-black/30 text-white/70">
            <TabsTrigger value="following" className="text-inherit data-[state=active]:text-foreground">Following</TabsTrigger>
            <TabsTrigger value="play" className="text-inherit data-[state=active]:text-foreground">Play</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="size-9" />
      </div>

      {/* Vertical feed */}
      <div
        ref={scroller}
        onScroll={onScroll}
        className="no-scrollbar h-full snap-y snap-mandatory overflow-y-scroll"
      >
        {feed.map((c, i) => (
          <Slide
            key={c.campaignId}
            campaign={c}
            active={i === active}
            claimed={!!claimed[c.campaignId]}
            onComplete={(score, label) => setResult({ campaign: c, score, label })}
          />
        ))}
      </div>

      <ResultSheet
        result={result}
        claimed={result ? !!claimed[result.campaign.campaignId] : false}
        onClaim={() =>
          result && setClaimed((m) => ({ ...m, [result.campaign.campaignId]: true }))
        }
        onClose={() => setResult(null)}
        onNext={next}
        isLast={active >= feed.length - 1}
      />
    </PhoneFrame>
  )
}

function Slide({
  campaign,
  active,
  claimed,
  onComplete,
}: {
  campaign: Campaign
  active: boolean
  claimed: boolean
  onComplete: (score: number, label: string) => void
}) {
  const { product, reward } = campaign
  const tpl = templateById(campaign.gameTemplate)
  const [liked, setLiked] = useState(false)

  return (
    <section
      className={cn(
        "relative flex h-full snap-start snap-always flex-col bg-gradient-to-br",
        product.gradient
      )}
    >
      {/* Game area */}
      <div className="flex flex-1 flex-col items-center justify-center px-6 pt-16">
        <Badge className="mb-4 bg-black/25 text-white backdrop-blur">
          {tpl.emoji} {tpl.name} · {campaign.gameConfig.durationSeconds}s
        </Badge>
        {campaign.gameTemplate === "perfect-fill" ? (
          // Remount on activation so a scrolled-away game resets.
          <PerfectFill key={String(active)} active={active} onComplete={onComplete} />
        ) : (
          <SimulatedGame campaign={campaign} active={active} onComplete={onComplete} />
        )}
      </div>

      {/* Right rail */}
      <div className="absolute right-3 bottom-36 z-10 flex flex-col items-center gap-5">
        <RailButton label={liked ? "1.3k" : "1.2k"} onClick={() => setLiked((l) => !l)}>
          <Heart className={cn(liked && "fill-red-500 text-red-500")} />
        </RailButton>
        <RailButton label="Share">
          <Share2 />
        </RailButton>
        <RailButton label="Shop">
          <ShoppingBag />
        </RailButton>
      </div>

      {/* Product strip */}
      <div className="space-y-2 bg-gradient-to-t from-black/70 to-transparent px-4 pt-10 pb-5">
        <div className="flex items-center gap-2">
          <Avatar className="size-7 border border-white/50">
            <AvatarFallback className="bg-white/20 text-[10px] text-white">
              {product.seller.slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <span className="text-sm font-semibold">{product.seller}</span>
          <Button size="sm" variant="outline" className="h-6 border-white/60 bg-transparent px-2 text-xs text-white hover:bg-white/10 hover:text-white">
            Follow
          </Button>
        </div>
        <p className="pr-16 text-sm text-white/90">
          <span className="font-semibold text-white">{product.productName}</span> · {formatPrice(product.price)}
          <br />
          <span className="text-white/75">{campaign.sellerGoal}</span>
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {reward ? (
            <Badge className="gap-1 bg-white text-primary">
              <Ticket className="size-3" />
              {claimed ? "Voucher claimed" : `Win RM${reward.value} off · ${reward.remaining} left`}
            </Badge>
          ) : (
            <Badge className="bg-white/20 text-white">Just for fun · no reward</Badge>
          )}
          {reward && (
            <span className="text-[10px] text-white/70">Sample offer, demo only</span>
          )}
        </div>
        <div className="flex items-center justify-center gap-1 pt-1 text-[11px] text-white/60">
          <ChevronUp className="size-3" /> Swipe up to skip
        </div>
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
    <button onClick={onClick} className="flex flex-col items-center gap-1 text-white">
      <span className="flex size-11 items-center justify-center rounded-full bg-black/25 backdrop-blur [&_svg]:size-5">
        {children}
      </span>
      <span className="text-[10px] font-medium">{label}</span>
    </button>
  )
}

// A tiny playable Perfect Fill: water rises, tap to stop at the 750ml line.
function PerfectFill({
  active,
  onComplete,
}: {
  active: boolean
  onComplete: (score: number, label: string) => void
}) {
  const TARGET = 75
  const [level, setLevel] = useState(0)
  const [state, setState] = useState<"idle" | "filling" | "stopped">("idle")
  const raf = useRef<number>(0)
  const levelRef = useRef(0)

  const stop = useCallback(() => {
    cancelAnimationFrame(raf.current)
    setState("stopped")
    const score = Math.round(Math.max(0, 100 - Math.abs(levelRef.current - TARGET) * 4))
    setTimeout(
      () => onComplete(score, score >= 90 ? "Perfect fill!" : score >= 60 ? "So close!" : "Nice try"),
      500
    )
  }, [onComplete])

  useEffect(() => {
    if (state !== "filling" || !active) return
    const start = performance.now()
    const tick = (t: number) => {
      const next = Math.min(100, ((t - start) / 2600) * 100)
      levelRef.current = next
      setLevel(next)
      if (next >= 100) return stop()
      raf.current = requestAnimationFrame(tick)
    }
    raf.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf.current)
  }, [state, active, stop])

  const onTap = () => {
    if (!active) return
    if (state === "idle") setState("filling")
    else if (state === "filling") stop()
    else {
      setLevel(0)
      setState("idle")
    }
  }

  return (
    <button onClick={onTap} className="flex flex-col items-center gap-6 outline-none">
      <BottleFill level={level} target={TARGET} />
      <span className="rounded-full bg-black/30 px-5 py-2 text-sm font-semibold backdrop-blur">
        {state === "idle" && "Tap to start"}
        {state === "filling" && "Tap to stop at 750ml!"}
        {state === "stopped" && (
          <span className="flex items-center gap-1">
            <RotateCcw className="size-3.5" /> Tap to retry
          </span>
        )}
      </span>
    </button>
  )
}

// Placeholder for templates the game engine owner is building.
function SimulatedGame({
  campaign,
  active,
  onComplete,
}: {
  campaign: Campaign
  active: boolean
  onComplete: (score: number, label: string) => void
}) {
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    if (!playing) return
    const t = setTimeout(() => {
      setPlaying(false)
      onComplete(campaign.gameTemplate === "cap-toss" ? 80 : 100, campaign.gameTemplate === "cap-toss" ? "4 of 5 matched" : "Perfect fit!")
    }, 1500)
    return () => clearTimeout(t)
  }, [playing, campaign.gameTemplate, onComplete])

  return (
    <button
      onClick={() => active && setPlaying(true)}
      className="flex w-full flex-col items-center gap-6 outline-none"
    >
      <div className={cn("w-full transition-transform", playing && "scale-105")}>
        <GameVisual template={campaign.gameTemplate} />
      </div>
      <span className="rounded-full bg-black/30 px-5 py-2 text-sm font-semibold backdrop-blur">
        {playing ? "Playing..." : `Tap to play · ${campaign.cue}`}
      </span>
    </button>
  )
}

function ResultSheet({
  result,
  claimed,
  onClaim,
  onClose,
  onNext,
  isLast,
}: {
  result: Result | null
  claimed: boolean
  onClaim: () => void
  onClose: () => void
  onNext: () => void
  isLast: boolean
}) {
  const c = result?.campaign
  return (
    <Sheet open={!!result} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="bottom" className="mx-auto max-w-[390px] gap-0 rounded-t-3xl p-0">
        {c && result && (
          <>
            <SheetHeader className="items-center pb-2 text-center">
              <div className="flex size-14 items-center justify-center rounded-full bg-accent text-primary">
                <Trophy className="size-7" />
              </div>
              <SheetTitle className="text-xl">{result.label}</SheetTitle>
              <SheetDescription>
                Score <span className="font-semibold text-foreground">{result.score}</span> / 100
              </SheetDescription>
            </SheetHeader>

            <div className="space-y-3 px-4 pb-4">
              {/* Product reveal */}
              <Card className="flex-row items-center gap-3 p-3">
                <div
                  className={cn(
                    "flex size-16 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-3xl",
                    c.product.gradient
                  )}
                >
                  {c.product.emoji}
                </div>
                <CardContent className="min-w-0 flex-1 px-0">
                  <p className="truncate font-semibold">{c.product.productName}</p>
                  <p className="text-sm font-semibold text-primary">{formatPrice(c.product.price)}</p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {c.product.productFeatures.map((f) => (
                      <Badge key={f} variant="secondary" className="px-1.5 text-[10px]">{f}</Badge>
                    ))}
                  </div>
                </CardContent>
              </Card>

              {/* Reward */}
              {c.reward && (
                <div className="flex items-center gap-3 rounded-xl border border-dashed border-primary/50 bg-accent/40 p-3">
                  <Gift className="size-6 shrink-0 text-primary" />
                  <div className="flex-1 text-sm">
                    <p className="font-semibold">RM{c.reward.value} off {c.product.productName}</p>
                    <p className="text-xs text-muted-foreground">
                      Sample voucher · {c.reward.remaining} of {c.reward.quantity} left · 1 per shopper
                    </p>
                  </div>
                  <Button size="sm" onClick={onClaim} disabled={claimed}>
                    {claimed ? "Claimed" : "Claim"}
                  </Button>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline">
                  <Store /> Visit shop
                </Button>
                <Button>
                  <ShoppingBag /> View product
                </Button>
              </div>
              <Button variant="ghost" className="w-full" onClick={isLast ? onClose : onNext}>
                {isLast ? "Back to feed" : "Next game"}
              </Button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}
