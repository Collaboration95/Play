"use client"

import { useCallback, useEffect, useState } from "react"

import type { FeedResponse, ProductsResponse, UIProduct } from "@/lib/contracts/api"
import type { FeedItem } from "@/lib/contracts/buyer"

export const TEMPLATE_TITLE: Record<string, string> = {
  "perfect-fill": "Perfect Fill",
  "cap-toss": "Cap Toss",
  "case-match": "Case Match",
}

export type LiveGame = {
  packageId: string
  title: string
  plays: number
  rewardRemaining: number | null
  rewardLabel?: string
  /** Number of published games for this product (the newest is shown). */
  count: number
}

export type LibraryRow = UIProduct & { game?: LiveGame }

export type LiveGamesState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; rows: LibraryRow[]; liveCount: number; totalPlays: number }

async function getJson<T>(url: string): Promise<T> {
  const r = await fetch(url, { cache: "no-store" })
  if (!r.ok) throw new Error(`${url} returned ${r.status}`)
  return (await r.json()) as T
}

function gamesByProduct(items: FeedItem[]) {
  const map = new Map<string, LiveGame>()
  // Feed is ordered newest first, so the first hit per product is its newest live game.
  for (const it of items) {
    const prev = map.get(it.pkg.productId)
    if (prev) {
      prev.count += 1
      continue
    }
    map.set(it.pkg.productId, {
      packageId: it.pkg.id,
      title: TEMPLATE_TITLE[it.pkg.gameTemplate] ?? it.pkg.gameTemplate,
      plays: it.plays,
      rewardRemaining: it.rewardRemaining,
      rewardLabel: it.pkg.reward.type === "voucher" ? it.pkg.reward.displayLabel : undefined,
      count: 1,
    })
  }
  return map
}

/** Products from GET /api/products joined with live game status from GET /api/feed. */
export function useLiveGames() {
  const [state, setState] = useState<LiveGamesState>({ status: "loading" })
  const [nonce, setNonce] = useState(0)
  const reload = useCallback(() => setNonce((n) => n + 1), [])

  useEffect(() => {
    let alive = true
    Promise.all([getJson<ProductsResponse>("/api/products"), getJson<FeedResponse>("/api/feed")])
      .then(([products, feed]) => {
        if (!alive) return
        const items = feed.items ?? []
        const games = gamesByProduct(items)
        const rows = products.map((p) => ({ ...p, game: games.get(p.productId) }))
        setState({
          status: "ready",
          rows,
          liveCount: items.length,
          totalPlays: items.reduce((a, it) => a + it.plays, 0),
        })
      })
      .catch((e: unknown) => {
        if (alive) setState({ status: "error", message: e instanceof Error ? e.message : "Request failed" })
      })
    return () => {
      alive = false
    }
  }, [nonce])

  const retry = useCallback(() => {
    setState({ status: "loading" })
    reload()
  }, [reload])

  return { state, retry }
}
