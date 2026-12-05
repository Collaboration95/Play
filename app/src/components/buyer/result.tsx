"use client"

// Win / Miss screens, driven only by the server verdict (CompleteResponse) plus the game's own metrics for copy.
import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { motion } from "motion/react"
import { CheckCircle2, Copy, RotateCcw, ShoppingBag, SkipForward, Ticket, X, XCircle } from "lucide-react"

import { BottleFill } from "@/components/game-visual"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import type { FeedItem } from "@/lib/contracts/buyer"
import type { CompleteResponse } from "@/lib/contracts/game-context"
import { api } from "@/lib/game/api"
import { cn } from "@/lib/utils"

import { StatusBar } from "./chrome"
import { formatPrice, hasReward, money, productLook } from "./look"

const MAX_TRIES = 3

export type ResultProps = {
  item: FeedItem
  verdict: CompleteResponse
  metrics: Record<string, number> | null
  nextName?: string
  onRetry: () => void
  onNext: () => void
  onClose: () => void
}

const REJECT_COPY: Record<NonNullable<CompleteResponse["rejectReason"]>, string> = {
  replay_mismatch: "We could not verify that play",
  play_used: "That play was already counted",
  play_expired: "That play expired",
  too_fast: "That was too fast to count",
  budget_exhausted: "All vouchers for this game are claimed",
  already_rewarded: "You already won this voucher",
}

const pdpHref = (item: FeedItem) =>
  `/product/${encodeURIComponent(item.pkg.productId)}?game=${item.pkg.gameTemplate}`

function NextGame({ name, onClick }: { name?: string; onClick: () => void }) {
  return (
    <Button variant="ghost" className="w-full text-muted-foreground" onClick={onClick}>
      <SkipForward /> {name ? `Next game: ${name}` : "Back to games"}
    </Button>
  )
}

function CloseButton({ onClick }: { onClick: () => void }) {
  return (
    <div className="px-3">
      <Button size="icon" variant="secondary" className="rounded-full bg-white/85" onClick={onClick} aria-label="Close">
        <X />
      </Button>
    </div>
  )
}

function Confetti() {
  const bits = ["bg-amber-300", "bg-pink-400", "bg-sky-300", "bg-lime-300", "bg-white"]
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {Array.from({ length: 22 }).map((_, i) => (
        <motion.span
          key={i}
          initial={{ y: -60, opacity: 0 }}
          animate={{ y: 0, opacity: 0.9 }}
          transition={{ delay: (i % 7) * 0.05, type: "spring", stiffness: 120, damping: 12 }}
          className={cn("absolute h-3 w-1.5 rounded-sm", bits[i % bits.length])}
          style={{ left: `${(i * 37) % 100}%`, top: `${(i * 53) % 55}%`, rotate: (i * 47) % 180 }}
        />
      ))}
    </div>
  )
}

function Thumb({ item, className }: { item: FeedItem; className?: string }) {
  const look = productLook(item.pkg.productId)
  return (
    <div
      className={cn(
        "flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gradient-to-br text-2xl",
        look.gradient,
        className
      )}
    >
      {item.pkg.gameTemplate === "perfect-fill" ? <BottleFill level={70} size="xs" /> : look.emoji}
    </div>
  )
}

function ProductReveal({ item }: { item: FeedItem }) {
  const { pkg } = item
  return (
    <Card className="w-full flex-row items-center gap-3 p-2.5 text-left shadow-lg">
      <Thumb item={item} />
      <CardContent className="min-w-0 flex-1 px-0">
        <p className="truncate text-sm font-semibold">{pkg.productName}</p>
        <div className="mt-1 flex flex-wrap gap-1">
          {pkg.productFeatures.slice(0, 3).map((f) => (
            <Badge key={f} variant="secondary" className="px-1.5 text-[10px]">
              {f}
            </Badge>
          ))}
        </div>
      </CardContent>
      <p className="text-sm font-bold text-primary">{formatPrice(pkg.price, pkg.currency)}</p>
    </Card>
  )
}

function VoucherTicket({ item, verdict }: { item: FeedItem; verdict: CompleteResponse }) {
  const { pkg, rewardRemaining } = item
  const left = rewardRemaining !== null ? Math.max(0, rewardRemaining - 1) : null
  return (
    <motion.div
      data-slot="voucher-reveal"
      initial={{ scale: 0.6, rotateY: 90, rotate: -12, opacity: 0 }}
      animate={{ scale: 1, rotateY: 0, rotate: -2, opacity: 1 }}
      transition={{ type: "spring", stiffness: 220, damping: 15, delay: 0.25 }}
      style={{ transformPerspective: 800 }}
      className="relative flex w-full items-stretch overflow-hidden rounded-2xl bg-primary shadow-xl"
    >
      {/* Wrapper peels away, then a shine sweeps across */}
      <motion.div
        aria-hidden
        initial={{ x: "0%" }}
        animate={{ x: "105%" }}
        transition={{ delay: 0.75, duration: 0.55, ease: [0.65, 0, 0.35, 1] }}
        className="absolute inset-0 z-10 flex items-center justify-center bg-gradient-to-r from-amber-300 via-amber-200 to-amber-300 text-sm font-black tracking-widest text-amber-900 uppercase"
      >
        Your reward
      </motion.div>
      <motion.span
        aria-hidden
        initial={{ x: "-120%" }}
        animate={{ x: "220%" }}
        transition={{ delay: 1.35, duration: 0.9, ease: "easeInOut" }}
        className="pointer-events-none absolute inset-y-0 z-10 w-1/3 -skew-x-12 bg-white/50 blur-sm"
      />
      <div className="flex w-20 items-center justify-center border-r-2 border-dashed border-white/50 text-white">
        <Ticket className="size-9" />
      </div>
      <div className="flex-1 bg-amber-50 px-4 py-4 text-foreground">
        <motion.p
          initial={{ scale: 0.4 }}
          animate={{ scale: [0.4, 1.18, 1] }}
          transition={{ delay: 1.15, duration: 0.45 }}
          className="origin-left text-3xl font-black text-primary uppercase"
        >
          {verdict.reward?.label ?? `${money(pkg.reward.value)} off`}
        </motion.p>
        <p className="text-sm font-semibold">
          Voucher{verdict.reward?.voucherCode && <span className="ml-1 font-mono">{verdict.reward.voucherCode}</span>}
        </p>
        <p className="text-xs text-muted-foreground">{pkg.productName} · valid 7 days</p>
        <p className="text-[10px] text-muted-foreground">
          1 per shopper{left !== null && ` · ${left} of ${pkg.reward.quantity} left`} · sample, demo only
        </p>
      </div>
      <span className="absolute top-1/2 -left-2 size-4 -translate-y-1/2 rounded-full bg-black/10" />
    </motion.div>
  )
}

function scoreLine(item: FeedItem, verdict: CompleteResponse, metrics: Record<string, number> | null) {
  const label = item.pkg.gameConfig.templateParams.targetLabel ?? ""
  const unit = /[\d.]+\s*([a-zA-Z]+)/.exec(label)?.[1] ?? "ml"
  if (item.pkg.gameTemplate === "perfect-fill" && metrics?.stopValue !== undefined)
    return `You filled ${metrics.stopValue}${unit} · ${verdict.verifiedScore}% accurate`
  return `You scored ${verdict.verifiedScore} / 100`
}

export function WinScreen({ item, verdict, metrics, nextName, onNext, onClose }: ResultProps) {
  const issued = verdict.reward?.status === "issued"
  const [copied, setCopied] = useState(false)
  const code = verdict.reward?.voucherCode
  return (
    <div className="relative flex h-full flex-col bg-gradient-to-b from-violet-500 via-fuchsia-400 to-orange-200">
      <Confetti />
      <StatusBar light />
      <CloseButton onClick={onClose} />
      <div className="relative flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
        <motion.h1
          initial={{ scale: 0.5, opacity: 0 }}
          animate={{ scale: 1, opacity: 1, rotate: -3 }}
          transition={{ type: "spring", stiffness: 300, damping: 14 }}
          className="text-4xl leading-none font-black text-white drop-shadow-[0_3px_0_rgba(124,45,18,0.8)]"
        >
          Challenge completed!
        </motion.h1>
        {issued ? (
          <div className="w-full">
            <VoucherTicket item={item} verdict={verdict} />
          </div>
        ) : (
          <Badge className="h-8 rounded-full bg-white/90 px-3 text-sm text-foreground shadow">
            {hasReward(item.pkg, item.rewardRemaining) ? "Vouchers all claimed for now" : "Just for fun, no voucher on this one"}
          </Badge>
        )}
        <Badge className="h-8 gap-1.5 rounded-full bg-white px-3 text-sm text-foreground shadow">
          <CheckCircle2 className="size-4 text-success" /> {scoreLine(item, verdict, metrics)}
        </Badge>
        <ProductReveal item={item} />
      </div>
      <div className="relative space-y-2 bg-background/95 px-5 pt-4 pb-8">
        <Button size="lg" className="h-12 w-full rounded-full text-base" asChild>
          <Link href={pdpHref(item)}>
            {issued ? (
              <>
                <Ticket /> Use now
              </>
            ) : (
              <>
                <ShoppingBag /> Shop the product
              </>
            )}
          </Link>
        </Button>
        {issued && code ? (
          <Button
            size="lg"
            variant="outline"
            className="h-12 w-full rounded-full text-base"
            onClick={() => {
              navigator.clipboard?.writeText(code).catch(() => {})
              setCopied(true)
            }}
          >
            {copied ? <CheckCircle2 /> : <Copy />} {copied ? "Code copied" : `Copy code ${code}`}
          </Button>
        ) : null}
        <NextGame name={nextName} onClick={onNext} />
      </div>
    </div>
  )
}

export function MissScreen({ item, verdict, metrics, nextName, onRetry, onNext, onClose }: ResultProps) {
  const { pkg } = item
  const router = useRouter()
  const [taking, setTaking] = useState(false)
  const rewarded = hasReward(pkg, item.rewardRemaining)
  // Tries and consolation come from the server verdict only.
  const maxTries = verdict.tries?.max ?? MAX_TRIES
  const triesLeft = verdict.tries?.left ?? maxTries
  const consolation = verdict.consolation?.available ? verdict.consolation : null
  const takeConsolation = () => {
    setTaking(true)
    api
      .consolation({ packageId: pkg.id })
      .catch(() => {}) // already taken or not eligible: still go shop
      .finally(() => router.push(pdpHref(item)))
  }
  const rejected = verdict.verifiedOutcome === "rejected"
  const fill = pkg.gameTemplate === "perfect-fill"
  const stop = metrics?.stopValue
  const targetValue = metrics?.targetValue ?? 750
  const timedOut = !rejected && (fill ? !stop : verdict.verifiedScore === 0)
  const targetPct = Number(pkg.gameConfig.templateParams.targetPct) || 75
  const unit = /[\d.]+\s*([a-zA-Z]+)/.exec(pkg.gameConfig.templateParams.targetLabel ?? "")?.[1] ?? "ml"
  const look = productLook(pkg.productId)

  let detail: string
  if (rejected) detail = verdict.rejectReason ? REJECT_COPY[verdict.rejectReason] : "We could not check that play"
  else if (timedOut) detail = fill ? "No pour stopped" : "Time ran out"
  else if (fill && stop !== undefined)
    detail = `${stop}${unit}, ${Math.abs(stop - targetValue)}${unit} ${stop > targetValue ? "over" : "short"}`
  else detail = `Scored ${verdict.verifiedScore}, needs ${pkg.reward.minScoreToWin}`

  return (
    <div className="flex h-full flex-col bg-gradient-to-b from-sky-500 to-sky-200">
      <StatusBar light />
      <CloseButton onClick={onClose} />
      <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center text-white">
        <motion.h1
          initial={{ y: -20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="text-4xl font-black drop-shadow-[0_3px_0_rgba(12,74,110,0.8)]"
        >
          {rejected ? "Not counted" : timedOut ? "Time's up!" : "So close!"}
        </motion.h1>
        {fill ? (
          <BottleFill
            level={Math.min(stop ? (stop / targetValue) * targetPct : 0, 100)}
            target={targetPct}
            size="sm"
            targetLabel={pkg.gameConfig.templateParams.targetLabel}
          />
        ) : (
          <div className={cn("flex size-32 items-center justify-center rounded-3xl bg-gradient-to-br text-6xl shadow-lg", look.gradient)}>
            {look.emoji}
          </div>
        )}
        <Badge className="h-8 gap-1.5 rounded-full bg-white px-3 text-sm text-foreground shadow">
          <XCircle className="size-4 text-destructive" />
          {detail}
        </Badge>
      </div>

      <motion.div initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", damping: 20 }}>
        <Card className="mx-3 mb-6 gap-3 rounded-3xl py-4">
          <CardContent className="space-y-3 px-4">
            <div className="flex items-center justify-between">
              <p className="font-semibold">
                {rewarded ? `Try again for ${money(pkg.reward.value, pkg.currency)} off` : "Try again"}
              </p>
              <div className="flex gap-1">
                {Array.from({ length: maxTries }).map((_, i) => (
                  <span key={i} className={cn("size-2.5 rounded-full", i < triesLeft ? "bg-primary" : "bg-muted")} />
                ))}
              </div>
            </div>
            <Button size="lg" className="h-12 w-full rounded-full text-base" onClick={onRetry} disabled={triesLeft <= 0}>
              <RotateCcw /> {triesLeft > 0 ? `Retry (${triesLeft} left)` : "No tries left today"}
            </Button>
            {rewarded && consolation && (
              <>
                <Separator />
                <div className="flex items-center gap-3 rounded-xl border border-dashed border-primary/50 bg-accent/50 p-3">
                  <Ticket className="size-6 shrink-0 text-primary" />
                  <div className="flex-1 text-sm">
                    <p className="font-semibold">Consolation: {money(consolation.value, pkg.currency)} off</p>
                    <p className="text-xs text-muted-foreground">Ends your tries for this product</p>
                  </div>
                  <Button size="sm" variant="outline" onClick={takeConsolation} disabled={taking}>
                    Take it &amp; shop
                  </Button>
                </div>
              </>
            )}
            {!(rewarded && consolation) && (
              <Button size="lg" variant="outline" className="h-11 w-full rounded-full" asChild>
                <Link href={pdpHref(item)}>
                  <ShoppingBag /> Shop the product
                </Link>
              </Button>
            )}
            <NextGame name={nextName} onClick={onNext} />
          </CardContent>
        </Card>
      </motion.div>
    </div>
  )
}

export function ResultScreen(props: ResultProps) {
  return (
    <motion.div
      className="absolute inset-0 z-40"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2 }}
      data-slot="result-screen"
      data-outcome={props.verdict.verifiedOutcome}
    >
      {props.verdict.verifiedOutcome === "win" ? <WinScreen {...props} /> : <MissScreen {...props} />}
    </motion.div>
  )
}
