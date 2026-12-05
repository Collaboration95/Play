import { Sparkles } from "lucide-react"

import { cn } from "@/lib/utils"

export function Ai({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className="flex items-start gap-2">
      <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-primary">
        <Sparkles className="size-4" />
      </div>
      <div
        className={cn(
          "max-w-[85%] rounded-2xl rounded-tl-sm bg-background px-3 py-2 text-sm shadow-xs ring-1 ring-border",
          className
        )}
      >
        {children}
      </div>
    </div>
  )
}

export function Me({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex justify-end">
      <div className="max-w-[80%] rounded-2xl rounded-tr-sm bg-primary px-3 py-2 text-sm text-primary-foreground">
        {children}
      </div>
    </div>
  )
}

export function CardShell({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("ml-10", className)}>{children}</div>
}

export function Typing() {
  return (
    <Ai>
      <span className="flex h-5 items-center gap-1" aria-label="Game Studio AI is typing">
        {[0, 150, 300].map((d) => (
          <span
            key={d}
            className="size-1.5 animate-bounce rounded-full bg-muted-foreground/60"
            style={{ animationDelay: `${d}ms` }}
          />
        ))}
      </span>
    </Ai>
  )
}
