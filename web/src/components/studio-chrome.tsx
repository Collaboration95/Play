import Link from "next/link"
import { ArrowLeft, Check, MoreHorizontal } from "lucide-react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export function StudioHeader({ onBack, backHref }: { onBack?: () => void; backHref?: string }) {
  return (
    <header className="flex items-center gap-1 px-2 pt-3">
      {backHref ? (
        <Button variant="ghost" size="icon" asChild className="text-primary hover:text-primary">
          <Link href={backHref} aria-label="Back">
            <ArrowLeft className="size-5" />
          </Link>
        </Button>
      ) : (
        <Button variant="ghost" size="icon" aria-label="Back" onClick={onBack} className="text-primary hover:text-primary">
          <ArrowLeft className="size-5" />
        </Button>
      )}
      <h1 className="flex-1 text-base font-semibold">Game Studio</h1>
      <Button variant="ghost" size="icon" aria-label="More">
        <MoreHorizontal className="size-5" />
      </Button>
    </header>
  )
}

export function Stepper({ steps, current }: { steps: readonly string[]; current: number }) {
  return (
    <ol className="flex items-center gap-1.5 px-4 py-3">
      {steps.map((label, i) => {
        const done = i < current
        const active = i === current
        return (
          <li key={label} className={cn("flex items-center", active && "flex-1")}>
            <div
              className={cn(
                "flex h-7 items-center gap-1.5 rounded-full text-xs font-semibold",
                active && "bg-accent pr-3"
              )}
            >
              <span
                className={cn(
                  "flex size-7 items-center justify-center rounded-full border text-xs",
                  active && "border-primary bg-primary text-primary-foreground",
                  done && "border-primary/50 text-primary",
                  !active && !done && "border-border text-muted-foreground"
                )}
              >
                {done ? <Check className="size-3.5" /> : i + 1}
              </span>
              {active && <span className="text-primary">{label}</span>}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
