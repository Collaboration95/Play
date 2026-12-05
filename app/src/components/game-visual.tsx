import type { TemplateId } from "@/lib/mock-data"
import { cn } from "@/lib/utils"

// Visual stand-ins for the real game modules (game engine workstream swaps these out).

export function BottleFill({
  level,
  target = 75,
  size = "md",
  targetLabel = "750ml",
}: {
  level: number
  target?: number
  size?: "xs" | "sm" | "md"
  targetLabel?: string
}) {
  const h = { xs: 52, sm: 150, md: 250 }[size]
  const w = { xs: 26, sm: 66, md: 110 }[size]
  return (
    <div className="relative" style={{ width: w }}>
      <div className={cn("mx-auto w-[38%] rounded-t-md bg-sky-700", size === "xs" ? "h-1.5" : "h-3")} />
      <div className={cn("mx-auto w-[46%] bg-sky-200/90", size === "xs" ? "h-1" : "h-2")} />
      <div
        className={cn("relative overflow-hidden rounded-[38%_38%_22%_22%/18%_18%_8%_8%] border-white bg-white/35 shadow-lg backdrop-blur-sm", size === "xs" ? "border-2" : "border-[3px]")}
        style={{ height: h }}
      >
        <div
          className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-sky-600 to-sky-400"
          style={{ height: `${level}%` }}
        >
          <span className="absolute top-[20%] left-[25%] size-2 rounded-full bg-white/60" />
          <span className="absolute top-[45%] left-[60%] size-1.5 rounded-full bg-white/60" />
          <span className="absolute top-[70%] left-[35%] size-2.5 rounded-full bg-white/50" />
        </div>
        <div className="absolute inset-y-3 left-[18%] w-[8%] rounded-full bg-white/50" />
        <div
          className="absolute -inset-x-1 border-t-[3px] border-dashed border-emerald-500"
          style={{ bottom: `${target}%` }}
        />
      </div>
      {size !== "xs" && <span
        className={cn(
          "absolute left-full ml-2 translate-y-1/2 rounded-full bg-white px-2 py-0.5 font-bold whitespace-nowrap text-emerald-600 shadow",
          size === "sm" ? "text-[10px]" : "text-sm"
        )}
        style={{ bottom: `${(target / 100) * h}px` }}
      >
        {targetLabel}
      </span>}
    </div>
  )
}

export const CAP_COLOURS = ["Red", "Blue", "Green"] as const

// offset: horizontal shift of the character row in % of its width (play mode moves it).
export function CapToss({ offset = 0, target }: { offset?: number; target?: number }) {
  const colours = ["bg-red-500", "bg-blue-500", "bg-emerald-500"]
  return (
    <div className="flex w-full flex-col items-center gap-10">
      <div className="flex w-full justify-around" style={offset ? { transform: `translateX(${offset}%)` } : undefined}>
        {colours.map((c, i) => (
          <div
            key={c}
            className={cn(
              "flex flex-col items-center gap-1",
              i === 1 && "translate-y-3",
              target === i && "drop-shadow-[0_0_10px_rgba(255,255,255,0.95)]"
            )}
          >
            <div className={cn("h-3 w-10 rounded-t-full", c)} />
            <div className="size-12 rounded-full border-2 border-white bg-amber-100" />
            <div className={cn("h-10 w-14 rounded-t-xl border-2 border-white", c)} />
          </div>
        ))}
      </div>
      <div className="text-6xl drop-shadow-lg">🧢</div>
    </div>
  )
}

// Centre of each case slot in px from the middle of the row (widths 48/64/40, gap 12).
export const CASE_SLOT_OFFSETS = [-64, 4, 68] as const

// phoneOffset: when set (play mode), the phone slides horizontally (px from centre) instead of bouncing.
// fit: index of the case that fits (highlighted ring).
export function CaseMatch({ phoneOffset, fit = 0 }: { phoneOffset?: number; fit?: number }) {
  return (
    <div className="flex w-full flex-col items-center gap-8">
      {phoneOffset === undefined ? (
        <div className="h-28 w-14 animate-bounce rounded-xl border-4 border-white bg-neutral-900 shadow-lg" />
      ) : (
        <div className="relative h-28 w-full">
          <div
            className="absolute top-0 h-28 w-14 -translate-x-1/2 rounded-xl border-4 border-white bg-neutral-900 shadow-lg"
            style={{ left: `calc(50% + ${phoneOffset}px)` }}
          />
        </div>
      )}
      <div className="flex gap-3">
        {["w-12", "w-16", "w-10"].map((w, i) => (
          <div
            key={w}
            className={cn(
              "h-24 rounded-xl border-4 border-dashed border-white bg-white/30",
              w,
              i === fit && "ring-4 ring-white/70"
            )}
          />
        ))}
      </div>
    </div>
  )
}

export function GameVisual({
  template,
  level = 45,
  size = "md",
}: {
  template: TemplateId
  level?: number
  size?: "sm" | "md"
}) {
  if (template === "perfect-fill") return <BottleFill level={level} size={size} />
  if (template === "cap-toss") return <CapToss />
  return <CaseMatch />
}

// Sky backdrop with soft clouds and grass, shared by previews and the feed.
export function GameStage({
  className,
  tone = "sky",
  children,
}: {
  className?: string
  tone?: "sky" | "sunset" | "lilac"
  children: React.ReactNode
}) {
  const bg = {
    sky: "from-sky-300 via-sky-200 to-sky-100",
    sunset: "from-orange-300 via-amber-200 to-amber-100",
    lilac: "from-violet-300 via-fuchsia-200 to-pink-100",
  }[tone]
  return (
    <div className={cn("relative overflow-hidden bg-gradient-to-b", bg, className)}>
      <div className="absolute top-10 -left-6 h-8 w-28 rounded-full bg-white/70" />
      <div className="absolute top-24 -right-4 h-6 w-20 rounded-full bg-white/60" />
      <div className="absolute -bottom-10 -left-10 h-28 w-40 rounded-full bg-emerald-400/70" />
      <div className="absolute -right-12 -bottom-12 h-32 w-44 rounded-full bg-emerald-500/60" />
      <div className="relative h-full">{children}</div>
    </div>
  )
}
