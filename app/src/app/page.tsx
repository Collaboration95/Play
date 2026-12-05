import Link from "next/link"
import { ChevronRight, Gamepad2, ShoppingBag, Store } from "lucide-react"

import { PhoneFrame } from "@/components/phone-frame"

// Entry point: two stacked doors in each app's own chrome colour.
// Seller = Seller Centre (dark slate), Buyer = the Shopee Play feed (shopper orange).
// Demo tools (engine status, reset, quick links) live on /demo.
const doors = [
  { href: "/seller-centre", label: "Seller", hint: "Seller Centre · make a game", icon: Store, className: "bg-slate-900 text-white" },
  { href: "/games", label: "Buyer", hint: "Play the feed · win vouchers", icon: ShoppingBag, className: "bg-primary text-primary-foreground" },
]

export default function Home() {
  return (
    <PhoneFrame>
      <header className="flex items-center justify-center gap-2 px-4 pt-6 pb-4">
        <Gamepad2 className="size-6 text-primary" />
        <h1 className="text-xl font-extrabold tracking-tight">Shopee Play</h1>
      </header>
      <main className="flex flex-1 flex-col gap-3 px-4">
        {doors.map(({ href, label, hint, icon: Icon, className }) => (
          <Link
            key={href}
            href={href}
            className={`group flex flex-1 flex-col justify-between rounded-3xl p-6 shadow-md transition-transform active:scale-[0.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/50 ${className}`}
          >
            <Icon className="size-10" />
            <span className="flex items-end justify-between">
              <span>
                <span className="block text-4xl font-bold">{label}</span>
                <span className="mt-1 block text-sm opacity-80">{hint}</span>
              </span>
              <ChevronRight className="size-7 transition-transform group-hover:translate-x-1" />
            </span>
          </Link>
        ))}
      </main>
      <footer className="py-3 text-center">
        <Link href="/demo" className="text-xs text-muted-foreground hover:text-foreground">Demo tools</Link>
      </footer>
    </PhoneFrame>
  )
}
