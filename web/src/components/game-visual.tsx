import type { TemplateId } from "@/lib/mock-data"
import { cn } from "@/lib/utils"

// Static/lightly-animated stand-ins for the real game modules.
// The game engine workstream replaces these with the actual runtime.

export function BottleFill({ level, target = 75 }: { level: number; target?: number }) {
  return (
    <div className="relative">
      <div className="mx-auto h-4 w-10 rounded-t-md bg-white/80" />
      <div className="relative h-60 w-28 overflow-hidden rounded-[2.25rem] border-4 border-white/85 bg-white/10 backdrop-blur-sm">
        <div
          className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-white/90 to-white/60"
          style={{ height: `${level}%` }}
        />
        <div
          className="absolute inset-x-0 border-t-2 border-dashed border-white"
          style={{ bottom: `${target}%` }}
        />
      </div>
      <span
        className="absolute -right-12 translate-y-1/2 rounded bg-white px-1.5 py-0.5 text-[10px] font-bold text-sky-700"
        style={{ bottom: `${(target / 100) * 240}px` }}
      >
        750ml
      </span>
    </div>
  )
}

function CapToss() {
  const colours = ["bg-red-500", "bg-blue-500", "bg-emerald-500"]
  return (
    <div className="flex w-full flex-col items-center gap-10">
      <div className="flex w-full justify-around">
        {colours.map((c, i) => (
          <div key={c} className={cn("flex flex-col items-center gap-1", i === 1 && "translate-y-3")}>
            <div className={cn("h-3 w-10 rounded-t-full", c)} />
            <div className="size-12 rounded-full bg-amber-100" />
            <div className={cn("h-10 w-14 rounded-t-xl", c, "opacity-80")} />
          </div>
        ))}
      </div>
      <div className="text-6xl drop-shadow-lg">🧢</div>
    </div>
  )
}

function CaseMatch() {
  return (
    <div className="flex w-full flex-col items-center gap-8">
      <div className="h-28 w-14 animate-bounce rounded-xl border-4 border-white bg-neutral-900" />
      <div className="flex gap-3">
        {["w-12", "w-16", "w-10"].map((w, i) => (
          <div
            key={w}
            className={cn(
              "h-24 rounded-xl border-4 border-dashed border-white/80 bg-white/15",
              w,
              i === 0 && "ring-4 ring-white/60"
            )}
          />
        ))}
      </div>
    </div>
  )
}

export function GameVisual({ template, level = 45 }: { template: TemplateId; level?: number }) {
  if (template === "perfect-fill") return <BottleFill level={level} />
  if (template === "cap-toss") return <CapToss />
  return <CaseMatch />
}
