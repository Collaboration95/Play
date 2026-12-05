"use client"

import { useState } from "react"
import Link from "next/link"
import { Gamepad2, Plus, Search, Sparkles, Upload } from "lucide-react"

import { BottleFill } from "@/components/game-visual"
import { PhoneFrame } from "@/components/phone-frame"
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"

type GameStatus = "live" | "draft" | "none"

// Sample catalogue (GET /api/products) plus mock game status per product.
const library: {
  id: string
  name: string
  price: number
  stock: number
  status: GameStatus
  game?: string
  stat?: string
  thumb: React.ReactNode
}[] = [
  {
    id: "bottle-001",
    name: "750ml Water Bottle",
    price: 30,
    stock: 240,
    status: "none",
    thumb: <BottleFill level={70} size="xs" />,
  },
  {
    id: "cap-001",
    name: "Classic Baseball Cap",
    price: 25,
    stock: 120,
    status: "live",
    game: "Cap Toss",
    stat: "907 plays · 49 vouchers claimed",
    thumb: <span className="text-3xl">🧢</span>,
  },
  {
    id: "case-001",
    name: "Shockproof Phone Case",
    price: 39,
    stock: 85,
    status: "draft",
    game: "Case Match",
    stat: "Draft · not published",
    thumb: <span className="text-3xl">📱</span>,
  },
  {
    id: "tote-001",
    name: "Canvas Tote Bag",
    price: 19,
    stock: 300,
    status: "none",
    thumb: <span className="text-3xl">👜</span>,
  },
  {
    id: "mug-001",
    name: "Insulated Coffee Mug",
    price: 35,
    stock: 64,
    status: "none",
    thumb: <span className="text-3xl">☕</span>,
  },
]

const statusBadge: Record<GameStatus, { label: string; className: string }> = {
  live: { label: "Live game", className: "bg-emerald-50 text-emerald-700" },
  draft: { label: "Draft", className: "bg-amber-50 text-amber-700" },
  none: { label: "No game yet", className: "bg-muted text-muted-foreground" },
}

export default function ProductLibraryPage() {
  const [tab, setTab] = useState("all")
  const [q, setQ] = useState("")
  const rows = library.filter(
    (p) =>
      (tab === "all" || (tab === "games" ? p.status !== "none" : p.status === "none")) &&
      p.name.toLowerCase().includes(q.toLowerCase())
  )

  return (
    <PhoneFrame>
      <StudioHeader backHref="/seller-centre" />
      <main className="no-scrollbar flex-1 space-y-4 overflow-y-auto px-4 pt-2 pb-4">
        <div>
          <h2 className="text-xl font-bold">Product library</h2>
          <p className="text-sm text-muted-foreground">Pick a product to turn into a playable game.</p>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {[
            { k: "Products", v: library.length },
            { k: "Live games", v: library.filter((p) => p.status === "live").length },
            { k: "Plays (7d)", v: "907" },
          ].map((s) => (
            <div key={s.k} className="rounded-xl border bg-card px-3 py-2">
              <p className="text-lg font-bold">{s.v}</p>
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

        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="w-full">
            <TabsTrigger value="all">All</TabsTrigger>
            <TabsTrigger value="games">With game</TabsTrigger>
            <TabsTrigger value="none">No game</TabsTrigger>
          </TabsList>
        </Tabs>

        <ItemGroup className="rounded-2xl border">
          {rows.map((p, i) => (
            <div key={p.id}>
              {i > 0 && <ItemSeparator />}
              <Item size="sm" className="px-3 py-3">
                <ItemMedia
                  variant="image"
                  className="size-16 items-center justify-center rounded-xl bg-gradient-to-b from-sky-50 to-orange-50"
                >
                  {p.thumb}
                </ItemMedia>
                <ItemContent className="min-w-0">
                  <ItemTitle className="truncate">{p.name}</ItemTitle>
                  <p className="text-sm font-semibold text-primary">RM{p.price.toFixed(2)}</p>
                  <ItemDescription className="flex items-center gap-1.5 text-xs">
                    <Badge variant="secondary" className={cn("px-1.5 text-[10px]", statusBadge[p.status].className)}>
                      {p.status === "live" && <Gamepad2 className="size-3" />}
                      {statusBadge[p.status].label}
                    </Badge>
                    <span className="truncate">{p.stat ?? `${p.stock} in stock`}</span>
                  </ItemDescription>
                </ItemContent>
                <ItemActions>
                  {p.status === "none" ? (
                    <Button asChild size="sm" className="rounded-full">
                      <Link href={`/seller?product=${p.id}`}>
                        <Sparkles /> Create
                      </Link>
                    </Button>
                  ) : (
                    <Button asChild size="sm" variant="outline" className="rounded-full">
                      <Link href={`/seller?product=${p.id}`}>{p.status === "live" ? "Manage" : "Continue"}</Link>
                    </Button>
                  )}
                </ItemActions>
              </Item>
            </div>
          ))}
        </ItemGroup>

        <Button variant="outline" className="w-full rounded-xl border-dashed">
          <Upload /> Upload a new product
        </Button>
      </main>

      <footer className="px-4 pt-2 pb-4">
        <Button asChild size="lg" className="h-12 w-full rounded-xl text-base">
          <Link href="/seller">
            <Plus /> Create a new game
          </Link>
        </Button>
      </footer>
    </PhoneFrame>
  )
}
