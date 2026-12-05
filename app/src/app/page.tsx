import Link from "next/link"
import { ArrowRight, Gamepad2, ShoppingBag, Store } from "lucide-react"

// Entry point: two doors in each app's own chrome colour.
// Seller = Seller Centre (dark slate), Buyer = the Shopee Play feed (shopper orange).
// Demo tools (engine status, reset, quick links) live on /demo.
const doors = [
  {
    href: "/seller-centre",
    label: "Seller",
    hint: "Create a game for your product",
    icon: Store,
    className: "bg-slate-900 text-white shadow-slate-900/25 hover:bg-slate-800",
    chip: "bg-white/10",
  },
  {
    href: "/games",
    label: "Buyer",
    hint: "Play and win vouchers",
    icon: ShoppingBag,
    className: "bg-primary text-primary-foreground shadow-primary/30 hover:brightness-105",
    chip: "bg-white/20",
  },
]

export default function Home() {
  return (
    <main className="relative flex min-h-dvh flex-col overflow-hidden bg-[#fff8f5]">
      {/* Soft orange glow behind the brand, nothing louder. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 left-1/2 size-[36rem] -translate-x-1/2 rounded-full bg-primary/15 blur-3xl"
      />

      <div className="relative mx-auto flex w-full max-w-md flex-1 flex-col px-6 pt-16 pb-6 sm:justify-center sm:pt-6">
        <header className="flex flex-col items-center text-center">
          <span className="relative flex size-16 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-primary/30">
            <ShoppingBag className="size-8" strokeWidth={2.25} />
            <span className="absolute -right-2 -bottom-2 flex size-8 items-center justify-center rounded-full bg-white text-primary shadow-md ring-2 ring-[#fff8f5]">
              <Gamepad2 className="size-4.5" strokeWidth={2.5} />
            </span>
          </span>
          <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-slate-900">
            Shopee <span className="text-primary">Play</span>
          </h1>
          <p className="mt-2 max-w-xs text-[15px] leading-snug text-slate-500">
            Turn any product into a 20-second game shoppers play to win vouchers.
          </p>
        </header>

        <nav aria-label="Choose your side" className="mt-10 flex flex-1 flex-col gap-4 sm:flex-none">
          {doors.map(({ href, label, hint, icon: Icon, className, chip }) => (
            <Link
              key={href}
              href={href}
              className={`group flex min-h-36 flex-1 flex-col justify-between rounded-[28px] p-6 shadow-xl transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/40 sm:h-44 sm:flex-none ${className}`}
            >
              <span className={`flex size-12 items-center justify-center rounded-2xl ${chip}`}>
                <Icon className="size-6" />
              </span>
              <span className="flex items-end justify-between gap-4">
                <span>
                  <span className="block text-3xl font-bold tracking-tight">{label}</span>
                  <span className="mt-1 block text-sm opacity-80">{hint}</span>
                </span>
                <span className={`flex size-10 shrink-0 items-center justify-center rounded-full transition-transform group-hover:translate-x-1 ${chip}`}>
                  <ArrowRight className="size-5" />
                </span>
              </span>
            </Link>
          ))}
        </nav>

        <footer className="mt-8 text-center">
          <Link href="/demo" className="text-xs text-slate-400 transition-colors hover:text-slate-600">
            Demo tools
          </Link>
        </footer>
      </div>
    </main>
  )
}
