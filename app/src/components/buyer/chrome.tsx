import { DEMO_BUYER_NAME } from "@/lib/mock-data"
import { cn } from "@/lib/utils"

export function StatusBar({ light = false }: { light?: boolean }) {
  return (
    <div
      className={cn(
        "flex h-9 shrink-0 items-center justify-between px-6 text-[13px] font-semibold",
        light ? "text-white" : "text-foreground"
      )}
    >
      <span>9:41</span>
      <span className="flex items-center gap-1">
        <span className="flex items-end gap-px">
          {[2, 3, 4, 5].map((h) => (
            <span key={h} className="w-[3px] rounded-sm bg-current" style={{ height: h * 2 }} />
          ))}
        </span>
        <span className="ml-1 h-[11px] w-[22px] rounded-[3px] border border-current p-px">
          <span className="block h-full w-3/4 rounded-[1px] bg-current" />
        </span>
      </span>
    </div>
  )
}

export function ShopLogo() {
  return (
    <div className="flex items-center gap-1.5 text-primary">
      <span className="flex size-7 items-center justify-center rounded-md bg-primary text-sm font-black text-primary-foreground">
        S
      </span>
      <span className="text-xl font-semibold tracking-tight">Shopee</span>
      <span className="ml-1 text-sm font-medium text-muted-foreground">Hi, {DEMO_BUYER_NAME}</span>
    </div>
  )
}
