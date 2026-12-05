"use client"

import { motion, useReducedMotion } from "motion/react"
import { Sparkles } from "lucide-react"

import { cn } from "@/lib/utils"

/** Gentle entry for every bubble and card: fade + lift. */
export function Appear({
  children,
  className,
  from = "left",
  delay = 0,
}: {
  children: React.ReactNode
  className?: string
  from?: "left" | "right" | "up"
  delay?: number
}) {
  const reduce = useReducedMotion()
  const x = reduce ? 0 : from === "left" ? -6 : from === "right" ? 6 : 0
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: reduce ? 0 : 10, x, scale: reduce ? 1 : 0.98 }}
      animate={{ opacity: 1, y: 0, x: 0, scale: 1 }}
      transition={{ type: "spring", stiffness: 420, damping: 34, mass: 0.7, delay }}
      style={{ transformOrigin: from === "right" ? "100% 0%" : "0% 0%" }}
    >
      {children}
    </motion.div>
  )
}

export function AiAvatar() {
  return (
    <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-primary">
      <Sparkles className="size-4" />
    </div>
  )
}

export function Ai({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <Appear className="flex items-start gap-2">
      <AiAvatar />
      <div
        className={cn(
          "max-w-[85%] rounded-2xl rounded-tl-sm bg-background px-3 py-2 text-sm leading-relaxed shadow-xs ring-1 ring-border",
          className
        )}
      >
        {children}
      </div>
    </Appear>
  )
}

export function Me({ children }: { children: React.ReactNode }) {
  return (
    <Appear from="right" className="flex justify-end">
      <div className="max-w-[80%] rounded-2xl rounded-tr-sm bg-primary px-3 py-2 text-sm text-primary-foreground shadow-xs">
        {children}
      </div>
    </Appear>
  )
}

export function CardShell({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <Appear from="up" delay={0.05} className={cn("ml-10", className)}>
      {children}
    </Appear>
  )
}

export function Typing({ label }: { label?: string }) {
  return (
    <Ai className="py-2.5">
      <span className="flex items-center gap-2" aria-live="polite" aria-label="Game Studio AI is typing">
        <span className="flex h-4 items-center gap-1">
          {[0, 1, 2].map((i) => (
            <motion.span
              key={i}
              className="size-1.5 rounded-full bg-primary/60"
              animate={{ y: [0, -4, 0], opacity: [0.5, 1, 0.5] }}
              transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15, ease: "easeInOut" }}
            />
          ))}
        </span>
        {label && <span className="text-xs text-muted-foreground">{label}</span>}
      </span>
    </Ai>
  )
}
