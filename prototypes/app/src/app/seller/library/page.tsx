"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { AlertTriangle, Gamepad2, PackageOpen, Play, Plus, RotateCw, Search, Sparkles, Upload } from "lucide-react"

import { BottleFill } from "@/components/game-visual"
import { PhoneFrame } from "@/components/phone-frame"
import { useLiveGames, type LibraryRow } from "@/components/seller-centre/use-live-games"
import { StudioHeader } from "@/components/studio-chrome"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemSeparator,
  ItemTitle,
} from "@/components/ui/item"
import { cn } from "@/lib/utils"

type Filter = "all" | "live" | "none"

const studioHref = (productId: string) => `/seller/studio?productId=${encodeURIComponent(productId)}`
const feedHref = (packageId: string) => `/games?start=${encodeURIComponent(packageId)}`

function Thumb({ row }: { row: LibraryRow }) {
  if (row.productId === "bottle-001") return <BottleFill level={70} size="xs" />
  if (row.imageUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={row.imageUrl} alt="" className="size-full object-cover" />
  }
  return <span className="text-3xl">{row.emoji ?? "📦"}</span>
}

function SkeletonRows() {
  return (
    <div className="rounded-2xl border" aria-busy="true" aria-label="Loading products">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className={cn("flex items-center gap-3 px-3 py-3", i > 0 && "border-t")}>
          <div className="size-16 shrink-0 animate-pulse rounded-xl bg-muted" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 w-3/4 animate-pulse rounded bg-muted" />
            <div className="h-3.5 w-1/3 animate-pulse rounded bg-muted" />
            <div className="h-3 w-1/2 animate-pulse rounded bg-muted" />
          </div>
          <div className="h-8 w-20 animate-pulse rounded-full bg-muted" />
        </div>
      ))}
    </div>
  )
}

function Notice({
  icon: Icon,
  title,
  body,
  action,
  tone = "muted",
}: {
  icon: React.ComponentType<{ className?: string }>
  title: string
  body: string
  action?: React.ReactNode
  tone?: "muted" | "error"
}) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed px-6 py-10 text-center">
      <span
        className={cn(
          "flex size-12 items-center justify-center rounded-full",
          tone === "error" ? "bg-red-50 text-red-600" : "bg-orange-50 text-primary"
        )}
      >
        <Icon className="size-6" />
      </span>
      <p className="font-semibold">{title}</p>
      <p className="text-sm text-muted-foreground">{body}</p>
      {action && <div className="pt-2">{action}</div>}
    </div>
  )
}

function ProductRow({ row }: { row: LibraryRow }) {
  const g = row.game
  return (
    <Item size="sm" className="px-3 py-3" data-testid={`library-row-${row.productId}`}>
      <ItemMedia
        variant="image"
        className="size-16 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-b from-sky-50 to-orange-50"
      >
        <Thumb row={row} />
      </ItemMedia>
      <ItemContent className="min-w-0">
        <ItemTitle className="w-full truncate">{row.productName}</ItemTitle>
        <p className="text-sm font-semibold text-primary">RM{row.price.toFixed(2)}</p>
        {g ? (
          <>
            <ItemDescription className="flex items-center gap-1.5 text-xs">
              <Badge variant="secondary" className="bg-emerald-50 px-1.5 text-[10px] text-emerald-700">
                <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" />
                Live
              </Badge>
              <span className="truncate font-medium text-foreground">
                {g.title}
                {g.count > 1 && ` +${g.count - 1}`}
              </span>
            </ItemDescription>
            <ItemDescription className="truncate text-xs whitespace-nowrap">
              {g.plays.toLocaleString()} plays
              {g.rewardRemaining !== null && ` · ${g.rewardRemaining} rewards left`}
            </ItemDescription>
          </>
        ) : (
          <ItemDescription className="flex items-center gap-1.5 text-xs">
            <Badge variant="secondary" className="bg-muted px-1.5 text-[10px] text-muted-foreground">
              No game yet
            </Badge>
            <span className="truncate">{row.stock !== undefined ? `${row.stock} in stock` : "Ready to gamify"}</span>
          </ItemDescription>
        )}
      </ItemContent>
      <ItemActions>
        {g ? (
          <Button asChild size="sm" variant="outline" className="h-8 rounded-full px-3 text-xs">
            <Link href={feedHref(g.packageId)}>
              <Play /> View in feed
            </Link>
          </Button>
        ) : (
          <Button asChild size="sm" className="h-8 rounded-full px-3 text-xs">
            <Link href={studioHref(row.productId)}>
              <Sparkles /> Create game
            </Link>
          </Button>
        )}
      </ItemActions>
    </Item>
  )
}

export default function ProductLibraryPage() {
  const { state, retry } = useLiveGames()
  const [filter, setFilter] = useState<Filter>("all")
  const [q, setQ] = useState("")

  const all = useMemo(() => (state.status === "ready" ? state.rows : []), [state])
  const rows = all.filter(
    (p) =>
      (filter === "all" || (filter === "live" ? !!p.game : !p.game)) &&
      p.productName.toLowerCase().includes(q.trim().toLowerCase())
  )
  const withGame = all.filter((p) => p.game).length
  const chips: { id: Filter; label: string; n: number }[] = [
    { id: "all", label: "All", n: all.length },
    { id: "live", label: "Live game", n: withGame },
    { id: "none", label: "No game", n: all.length - withGame },
  ]
  const firstWithout = all.find((p) => !p.game) ?? all[0]

  return (
    <PhoneFrame>
      <StudioHeader backHref="/seller-centre" />
      <main className="no-scrollbar flex-1 space-y-4 overflow-y-auto px-4 pt-2 pb-4">
        <div>
          <h2 className="text-xl font-bold">Product library</h2>
          <p className="text-sm text-muted-foreground">Pick a product to turn into a playable game.</p>
        </div>

        {/* Live games summary */}
        <div className="grid grid-cols-3 gap-2" data-testid="live-summary">
          {[
            { k: "Products", v: state.status === "ready" ? all.length : null },
            { k: "Live games", v: state.status === "ready" ? state.liveCount : null, live: true },
            { k: "Total plays", v: state.status === "ready" ? state.totalPlays.toLocaleString() : null },
          ].map((s) => (
            <div key={s.k} className="rounded-xl border bg-card px-3 py-2">
              {s.v === null ? (
                <div className="my-1 h-5 w-10 animate-pulse rounded bg-muted" />
              ) : (
                <p className="flex items-center gap-1.5 text-lg font-bold">
                  {s.v}
                  {s.live && Number(s.v) > 0 && <span className="size-2 animate-pulse rounded-full bg-emerald-500" />}
                </p>
              )}
              <p className="text-xs text-muted-foreground">{s.k}</p>
            </div>
          ))}
        </div>

        <InputGroup className="h-10 rounded-full">
          <InputGroupAddon>
            <Search />
          </InputGroupAddon>
          <InputGroupInput placeholder="Search my products" value={q} onChange={(e) => setQ(e.target.value)} />
        </InputGroup>

        <div className="no-scrollbar flex gap-2 overflow-x-auto" role="tablist">
          {chips.map((c) => (
            <button
              key={c.id}
              role="tab"
              aria-selected={filter === c.id}
              onClick={() => setFilter(c.id)}
              className={cn(
                "flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-medium transition-colors",
                filter === c.id
                  ? "border-primary bg-orange-50 text-primary"
                  : "bg-background text-muted-foreground hover:text-foreground"
              )}
            >
              {c.id === "live" && <Gamepad2 className="size-3.5" />}
              {c.label}
              {state.status === "ready" && <span className="text-xs opacity-70">{c.n}</span>}
            </button>
          ))}
        </div>

        {state.status === "loading" && <SkeletonRows />}

        {state.status === "error" && (
          <Notice
            icon={AlertTriangle}
            tone="error"
            title="Couldn't load your products"
            body="Check your connection and try again."
            action={
              <Button variant="outline" className="rounded-full" onClick={retry}>
                <RotateCw /> Retry
              </Button>
            }
          />
        )}

        {state.status === "ready" && all.length === 0 && (
          <Notice
            icon={PackageOpen}
            title="No products yet"
            body="Upload a product to your shop, then turn it into a game."
          />
        )}

        {state.status === "ready" && all.length > 0 && rows.length === 0 && (
          <Notice
            icon={Search}
            title="No matches"
            body={filter === "live" && !q ? "None of your products has a live game yet." : "Try another search or filter."}
            action={
              <Button
                variant="outline"
                className="rounded-full"
                onClick={() => {
                  setQ("")
                  setFilter("all")
                }}
              >
                Clear filters
              </Button>
            }
          />
        )}

        {rows.length > 0 && (
          <ItemGroup className="rounded-2xl border">
            {rows.map((p, i) => (
              <div key={p.productId}>
                {i > 0 && <ItemSeparator />}
                <ProductRow row={p} />
              </div>
            ))}
          </ItemGroup>
        )}

        <Button variant="outline" className="w-full rounded-xl border-dashed">
          <Upload /> Upload a new product
        </Button>
      </main>

      <footer className="px-4 pt-2 pb-4">
        <Button asChild size="lg" className="h-12 w-full rounded-xl text-base" disabled={!firstWithout}>
          <Link href={studioHref(firstWithout?.productId ?? "bottle-001")}>
            <Plus /> Create a new game
          </Link>
        </Button>
      </footer>
    </PhoneFrame>
  )
}
