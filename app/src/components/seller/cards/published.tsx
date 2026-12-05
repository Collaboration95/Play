"use client"

import Link from "next/link"
import { motion } from "motion/react"
import { ArrowRight, Plus, Send } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"

import { CardShell } from "../chat-primitives"

/** Published success: what went live, then View in feed / Create another / Back to library. */
export function PublishedCard({
  packageId,
  feedPosition,
  gameName,
  productName,
  createAnotherHref,
}: {
  packageId: string
  feedPosition: number
  gameName?: string
  productName?: string
  createAnotherHref: string
}) {
  return (
    <CardShell>
      <Card className="relative gap-3 overflow-hidden rounded-2xl py-5 shadow-sm">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-accent to-transparent" />
        <CardContent className="relative space-y-3 px-4 text-center">
          <motion.div
            className="mx-auto flex size-14 items-center justify-center rounded-full bg-accent text-primary"
            initial={{ scale: 0.3, rotate: -30, opacity: 0 }}
            animate={{ scale: 1, rotate: 0, opacity: 1 }}
            transition={{ type: "spring", stiffness: 420, damping: 16, delay: 0.1 }}
          >
            <Send className="size-6" />
          </motion.div>
          <div className="space-y-1">
            <p className="text-base font-bold">Published to the playable feed</p>
            <p className="text-xs text-muted-foreground">
              <b className="text-foreground">{gameName ?? "Your game"}</b>
              {productName ? ` for ${productName}` : ""} is live
              {feedPosition > 0 ? `, slot #${feedPosition} in the feed` : ""}.
            </p>
          </div>
          <div className="grid gap-2 pt-1">
            <Button asChild className="h-10 rounded-full">
              <Link href={`/games?start=${encodeURIComponent(packageId)}`}>
                View in feed <ArrowRight />
              </Link>
            </Button>
            <div className="grid grid-cols-2 gap-2">
              <Button asChild variant="outline" className="h-10 rounded-full">
                <Link href={createAnotherHref}>
                  <Plus /> Create another
                </Link>
              </Button>
              <Button asChild variant="ghost" className="h-10 rounded-full text-muted-foreground">
                <Link href="/seller/library">Back to library</Link>
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </CardShell>
  )
}
