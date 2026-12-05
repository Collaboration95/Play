"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { Hand, Timer } from "lucide-react"

import { BottleFill, GameStage } from "@/components/game-visual"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export function PlayablePreview({ duration, className }: { duration: number; className?: string }) {
  const TARGET = 75
  const [level, setLevel] = useState(0)
  const [state, setState] = useState<"idle" | "filling" | "stopped">("idle")
  const [score, setScore] = useState(0)
  const raf = useRef(0)
  const levelRef = useRef(0)

  const stop = useCallback(() => {
    cancelAnimationFrame(raf.current)
    setState("stopped")
    setScore(Math.round(Math.max(0, 100 - Math.abs(levelRef.current - TARGET) * 4)))
  }, [])

  useEffect(() => {
    if (state !== "filling") return
    const start = performance.now()
    const tick = (t: number) => {
      const next = Math.min(100, ((t - start) / 2600) * 100)
      levelRef.current = next
      setLevel(next)
      if (next >= 100) return stop()
      raf.current = requestAnimationFrame(tick)
    }
    raf.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf.current)
  }, [state, stop])

  const onTap = () => {
    if (state === "idle") setState("filling")
    else if (state === "filling") stop()
    else {
      setLevel(0)
      setScore(0)
      setState("idle")
    }
  }

  return (
    <GameStage className={cn("h-[380px] rounded-2xl", className)}>
      <div className="flex items-center justify-between p-3">
        <Badge className="h-8 rounded-full bg-sky-900/75 px-3 text-sm">Score <b className="ml-1 text-base">{score}</b></Badge>
        <Badge className="h-8 gap-1 rounded-full bg-sky-900/75 px-3 text-sm"><Timer className="size-4" /> {duration}s</Badge>
      </div>
      <div className="flex justify-center pt-2">
        <BottleFill level={level} target={TARGET} />
      </div>
      <Button
        onClick={onTap}
        size="lg"
        className="absolute bottom-4 left-1/2 h-12 -translate-x-1/2 rounded-full border-4 border-white bg-sky-700 px-6 text-base font-bold shadow-lg hover:bg-sky-800"
      >
        <Hand className="size-5" />
        {state === "idle" ? "Tap to start" : state === "filling" ? "Tap to stop!" : "Play again"}
      </Button>
    </GameStage>
  )
}

