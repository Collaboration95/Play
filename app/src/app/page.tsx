import Link from "next/link"
import { ArrowRight, ShoppingBag, Store } from "lucide-react"

import { DemoStatus } from "@/components/seller-centre/demo-status"
import { Badge } from "@/components/ui/badge"

const entries = [
  {
    href: "/seller-centre",
    eyebrow: "Seller",
    title: "Seller Centre",
    description: "Open Game Studio, pick a product and let AI build and publish a playable game.",
    icon: Store,
    className: "bg-slate-900 text-white",
    iconClass: "bg-white/10 text-orange-400",
    descClass: "text-slate-300",
  },
  {
    href: "/shop",
    eyebrow: "Buyer",
    title: "Shopee app",
    description: "Browse the shop, play product games in the feed and win vouchers.",
    icon: ShoppingBag,
    className: "bg-primary text-primary-foreground",
    iconClass: "bg-white/15 text-white",
    descClass: "text-white/80",
  },
]

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-6 px-5 py-10">
      <div className="space-y-2">
        <Badge variant="secondary">Hackathon demo</Badge>
        <h1 className="text-3xl font-bold tracking-tight">Playable Commerce</h1>
        <p className="text-muted-foreground">Turn every product into a playable shopping game.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {entries.map(({ href, eyebrow, title, description, icon: Icon, className, iconClass, descClass }) => (
          <Link
            key={href}
            href={href}
            className={`group flex min-h-40 flex-col justify-between rounded-2xl p-5 shadow-sm transition-transform hover:-translate-y-0.5 ${className}`}
          >
            <div className="flex items-center justify-between">
              <span className={`flex size-11 items-center justify-center rounded-xl ${iconClass}`}>
                <Icon className="size-6" />
              </span>
              <span className="text-xs font-semibold tracking-wider uppercase opacity-80">{eyebrow}</span>
            </div>
            <div className="space-y-1 pt-4">
              <p className="flex items-center gap-2 text-xl font-bold">
                {title}
                <ArrowRight className="size-5 transition-transform group-hover:translate-x-1" />
              </p>
              <p className={`text-sm ${descClass}`}>{description}</p>
            </div>
          </Link>
        ))}
      </div>

      <DemoStatus />
    </main>
  )
}
