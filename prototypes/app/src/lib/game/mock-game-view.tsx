"use client"

// Rendering for the built-in mock GameModules (mock-modules.ts). Pure view: all state comes from the module.
import { Clock } from "lucide-react"

import { BottleFill, CapToss, CaseMatch, CAP_COLOURS } from "@/components/game-visual"
import type { GameTemplate } from "@/lib/contracts/harness-types"
import { cn } from "@/lib/utils"

export type MockViewProps = {
  template: GameTemplate
  started: boolean
  paused: boolean
  ended: boolean
  title: string
  cue: string
  targetLabel: string
  value: number // perfect-fill: level %, cap-toss: row offset %, case-match: phone offset px
  target: number // perfect-fill: target level %, cap-toss: colour index, case-match: fitting slot index
  timeLeft: number
  duration: number
  hint: string | null
  onTap: (x: number, y: number) => void
}

const ACTION: Record<GameTemplate, string> = {
  "perfect-fill": "👆 Tap to stop!",
  "cap-toss": "🧢 Tap to toss!",
  "case-match": "📱 Tap to drop!",
}

function Visual({ p, size }: { p: MockViewProps; size: "sm" | "md" }) {
  if (p.template === "perfect-fill")
    return <BottleFill level={p.value} target={p.target} size={size} targetLabel={p.targetLabel} />
  if (p.template === "cap-toss") return <CapToss offset={p.started ? p.value : 0} target={p.started ? p.target : undefined} />
  return <CaseMatch phoneOffset={p.started ? p.value : undefined} fit={p.target} />
}

export function MockGameView(p: MockViewProps) {
  if (!p.started) {
    // Attract mode: the first frame of the game, animating on its own.
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-3 select-none">
        <p className="text-center text-3xl font-black tracking-tight text-white italic drop-shadow-[0_2px_0_rgba(15,23,42,0.45)]">
          {p.title}
        </p>
        <p className="rounded-full bg-black/25 px-3 py-1 text-sm font-semibold text-white backdrop-blur">{p.cue}</p>
        <div className="pointer-events-none w-full max-w-[260px] px-2 [&>*]:mx-auto">
          <Visual p={p} size="sm" />
        </div>
      </div>
    )
  }

  const tap = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    p.onTap((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height)
  }

  return (
    <div
      onPointerDown={tap}
      className={cn("relative flex h-full w-full touch-none flex-col text-white select-none", p.paused && "opacity-60")}
      role="button"
      aria-label={ACTION[p.template]}
    >
      <div className="h-[76px] shrink-0" />
      <div className="relative mt-2 flex flex-col items-center gap-2 px-6">
        <h1 className="text-4xl font-black tracking-tight text-amber-300 italic drop-shadow-[0_3px_0_rgba(30,64,175,0.9)]">
          {p.title}
        </h1>
        <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-sky-900/70 px-3 text-base font-bold text-white">
          <Clock className="size-4" /> {Math.ceil(p.timeLeft)}s
        </span>
        <div className="h-1.5 w-40 overflow-hidden rounded-full bg-white/30">
          <div className="h-full bg-white" style={{ width: `${(p.timeLeft / p.duration) * 100}%` }} />
        </div>
        {p.hint && (
          <span className="pointer-events-none absolute top-full mt-3 rounded-full bg-amber-300 px-3 py-1 text-xs font-bold text-amber-950 shadow">
            {p.hint}
          </span>
        )}
        {p.template !== "perfect-fill" && (
          <span className="rounded-full bg-black/25 px-3 py-1 text-sm font-semibold backdrop-blur">
            {p.template === "cap-toss" ? `Hit the ${CAP_COLOURS[p.target] ?? "matching"} one` : p.cue}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col items-center justify-center px-4">
        <Visual p={p} size="md" />
      </div>

      <div className="px-6 pb-8">
        <div className="flex h-14 w-full items-center justify-center rounded-full border-4 border-white bg-sky-600 text-lg font-extrabold text-white shadow-lg">
          {ACTION[p.template]}
        </div>
      </div>

    </div>
  )
}
