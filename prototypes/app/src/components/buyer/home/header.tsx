import { Camera, MessageCircle, Search, ShoppingCart } from "lucide-react"

import { DEMO_BUYER_NAME } from "@/lib/mock-data"

import { StatusBar } from "../chrome"

function IconBadge({ label, count, children }: { label: string; count: number; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} className="relative flex size-9 items-center justify-center text-white">
      {children}
      <span className="absolute top-0.5 right-0 min-w-4 rounded-full border border-primary bg-white px-1 text-center text-[9px] leading-[14px] font-bold text-primary">
        {count}
      </span>
    </button>
  )
}

/** Shopee-style orange header: status bar, search bar with camera, cart and chat with counts. */
export function HomeHeader() {
  return (
    <div className="shrink-0 bg-primary">
      <StatusBar light />
      <div className="flex items-center gap-2 px-3 pb-2.5">
        <label className="flex h-9 flex-1 items-center gap-2 rounded-sm bg-white px-2.5">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <input
            readOnly
            placeholder="Insulated bottle 750ml"
            aria-label="Search in Shopee"
            className="min-w-0 flex-1 bg-transparent text-sm text-primary outline-none placeholder:text-primary/80"
          />
          <Camera className="size-4 shrink-0 text-muted-foreground" />
        </label>
        <IconBadge label="Cart" count={3}>
          <ShoppingCart className="size-6" />
        </IconBadge>
        <IconBadge label="Chats" count={8}>
          <MessageCircle className="size-6" />
        </IconBadge>
      </div>
      <p className="px-3 pb-2 text-[11px] text-white/90">Hi {DEMO_BUYER_NAME}, your 12.12 deals are waiting</p>
    </div>
  )
}
