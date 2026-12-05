import Link from "next/link"
import { ShoppingBag, Store } from "lucide-react"

// Entry point: two doors. Seller home = Seller Centre, buyer home = the Shopee Play feed.
// Demo tools (engine status, reset, quick links) live on /demo.
const doors = [
  { href: "/seller-centre", label: "Seller", icon: Store, className: "bg-white text-primary" },
  { href: "/games", label: "Buyer", icon: ShoppingBag, className: "bg-white/15 text-white ring-2 ring-white/70" },
]

export default function Home() {
  return (
    <main className="flex min-h-dvh flex-col bg-primary text-primary-foreground">
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-10 px-6 py-12">
        <h1 className="text-center text-4xl font-extrabold tracking-tight sm:text-5xl">Shopee Play</h1>
        <div className="grid gap-4 sm:grid-cols-2">
          {doors.map(({ href, label, icon: Icon, className }) => (
            <Link
              key={href}
              href={href}
              className={`flex min-h-44 flex-col items-center justify-center gap-3 rounded-3xl text-3xl font-bold shadow-lg transition-transform hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white sm:min-h-64 ${className}`}
            >
              <Icon className="size-12" />
              {label}
            </Link>
          ))}
        </div>
      </div>
      <footer className="pb-4 text-center">
        <Link href="/demo" className="text-xs text-white/60 hover:text-white/90">Demo tools</Link>
      </footer>
    </main>
  )
}
