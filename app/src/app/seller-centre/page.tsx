import Link from "next/link"
import {
  Bell,
  ChevronRight,
  Gamepad2,
  Home,
  Megaphone,
  MessageSquare,
  Package,
  Radio,
  Receipt,
  Settings,
  Store,
  Ticket,
  User,
  Wallet,
} from "lucide-react"

import { PhoneFrame } from "@/components/phone-frame"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { cn } from "@/lib/utils"

// Seller entry point: the seller's own back-office app, not the shopper app.
const tools = [
  { icon: Package, label: "My Products" },
  { icon: Receipt, label: "My Orders" },
  { icon: Megaphone, label: "Marketing" },
  { icon: Ticket, label: "Vouchers" },
  { icon: Radio, label: "Live" },
  { icon: Wallet, label: "Finance" },
  { icon: Gamepad2, label: "Game Studio", href: "/seller/library", isNew: true },
  { icon: Settings, label: "Shop Settings" },
]

export default function SellerCentrePage() {
  return (
    <PhoneFrame className="bg-slate-50">
      {/* Seller Centre chrome: dark slate, distinct from the orange shopper app */}
      <header className="bg-slate-900 px-4 pt-4 pb-14 text-white">
        <div className="flex items-center gap-2">
          <Store className="size-5 text-orange-400" />
          <span className="text-base font-bold">Seller Centre</span>
          <Badge className="ml-1 bg-white/10 text-[10px] text-slate-200">Seller app</Badge>
          <div className="ml-auto flex gap-1">
            <Button variant="ghost" size="icon" aria-label="Messages" className="text-white hover:bg-white/10 hover:text-white">
              <MessageSquare className="size-5" />
            </Button>
            <Button variant="ghost" size="icon" aria-label="Notifications" className="text-white hover:bg-white/10 hover:text-white">
              <Bell className="size-5" />
            </Button>
          </div>
        </div>
        <div className="mt-4 flex items-center gap-3">
          <Avatar className="size-11 border-2 border-white/30">
            <AvatarFallback className="bg-sky-600 font-bold text-white">HH</AvatarFallback>
          </Avatar>
          <div>
            <p className="font-semibold">HydroHaus Official</p>
            <p className="text-xs text-slate-300">Preferred seller · Kuala Lumpur</p>
          </div>
        </div>
      </header>

      <main className="no-scrollbar -mt-10 flex-1 space-y-4 overflow-y-auto px-4 pb-4">
        <Card className="gap-0 rounded-2xl py-3 shadow-md">
          <CardContent className="grid grid-cols-3 px-2 text-center">
            {[
              { k: "To ship", v: "12" },
              { k: "Sales today", v: "RM1,284" },
              { k: "Visitors", v: "3,410" },
            ].map((s, i) => (
              <div key={s.k} className={cn(i > 0 && "border-l")}>
                <p className="text-lg font-bold">{s.v}</p>
                <p className="text-xs text-muted-foreground">{s.k}</p>
              </div>
            ))}
          </CardContent>
        </Card>

        <Link href="/seller/library" className="block">
          <Card className="gap-0 overflow-hidden rounded-2xl border-primary/30 bg-gradient-to-r from-orange-50 to-amber-50 py-0">
            <CardContent className="flex items-center gap-3 p-4">
              <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                <Gamepad2 className="size-6" />
              </div>
              <div className="flex-1">
                <p className="flex items-center gap-1.5 font-bold">
                  Game Studio <Badge className="h-4 px-1.5 text-[9px]">NEW</Badge>
                </p>
                <p className="text-sm text-muted-foreground">Turn your products into playable shopping games with AI.</p>
              </div>
              <ChevronRight className="size-5 text-primary" />
            </CardContent>
          </Card>
        </Link>

        <section className="space-y-2">
          <h2 className="text-sm font-semibold">Seller tools</h2>
          <Card className="rounded-2xl py-3">
            <CardContent className="grid grid-cols-4 gap-y-4 px-2">
              {tools.map((t) => {
                const inner = (
                  <>
                    <span
                      className={cn(
                        "relative flex size-11 items-center justify-center rounded-xl",
                        t.isNew ? "bg-primary text-primary-foreground" : "bg-slate-100 text-slate-700"
                      )}
                    >
                      <t.icon className="size-5" />
                      {t.isNew && <span className="absolute -top-1 -right-1 size-2.5 rounded-full bg-red-500 ring-2 ring-white" />}
                    </span>
                    <span className={cn("text-[11px] leading-tight", t.isNew && "font-semibold text-primary")}>{t.label}</span>
                  </>
                )
                return t.href ? (
                  <Link key={t.label} href={t.href} className="flex flex-col items-center gap-1.5 text-center">
                    {inner}
                  </Link>
                ) : (
                  <button key={t.label} className="flex flex-col items-center gap-1.5 text-center">
                    {inner}
                  </button>
                )
              })}
            </CardContent>
          </Card>
        </section>

        <Card className="gap-1 rounded-2xl py-3">
          <CardContent className="space-y-1 px-4 text-sm">
            <p className="font-semibold">Shop health</p>
            <p className="text-muted-foreground">Chat response rate 96% · Late shipment 0.8%</p>
          </CardContent>
        </Card>
      </main>

      <nav className="grid grid-cols-4 border-t bg-background py-2 text-[11px]">
        {[
          { icon: Home, label: "Home", active: true },
          { icon: Package, label: "Products" },
          { icon: Receipt, label: "Orders" },
          { icon: User, label: "Me" },
        ].map((n) => (
          <button
            key={n.label}
            className={cn("flex flex-col items-center gap-0.5", n.active ? "text-slate-900" : "text-muted-foreground")}
          >
            <n.icon className="size-5" />
            {n.label}
          </button>
        ))}
      </nav>
    </PhoneFrame>
  )
}
