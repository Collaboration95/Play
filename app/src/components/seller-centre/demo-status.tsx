"use client"

import { useCallback, useEffect, useState } from "react"
import { Cpu, Gamepad2, Loader2, RotateCcw } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import type { DemoStatusResponse } from "@/lib/contracts/api"
import { cn } from "@/lib/utils"

type Health = "checking" | "connected" | "standby" | "offline" | "unknown"

const healthDot: Record<Health, string> = {
  checking: "animate-pulse bg-muted-foreground/40",
  connected: "bg-emerald-500",
  standby: "bg-amber-400",
  offline: "bg-red-500",
  unknown: "bg-red-500",
}

// The mock engine runs in-process and starts on demand, so "not seen recently" means standby, not down.
function health(error: boolean, mode: string | undefined, ok: boolean | null): Health {
  if (error) return "unknown"
  if (ok === null) return "checking"
  if (ok) return "connected"
  return mode === "mock" ? "standby" : "offline"
}

// Engine status from GET /api/demo/status plus a Reset demo button (POST /api/demo/reset).
export function DemoStatus() {
  const [status, setStatus] = useState<DemoStatusResponse | null>(null)
  const [error, setError] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [note, setNote] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/demo/status", { cache: "no-store" })
      if (!r.ok) throw new Error(String(r.status))
      setStatus((await r.json()) as DemoStatusResponse)
      setError(false)
    } catch {
      setError(true)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
    const t = setInterval(load, 5000)
    return () => clearInterval(t)
  }, [load])

  async function reset() {
    setResetting(true)
    setNote(null)
    try {
      const r = await fetch("/api/demo/reset", { method: "POST" })
      if (!r.ok) throw new Error(String(r.status))
      await load()
      setNote("Demo reset. Seed games restored.")
    } catch {
      setNote("Reset failed. Try again.")
    } finally {
      setResetting(false)
    }
  }

  const engines = [
    {
      icon: Cpu,
      label: "Chat engine",
      mode: status?.chatEngine,
      ok: status ? status.chatEngineConnected : null,
      hint: status?.chatEngine === "harness" ? status.harnessUrl : undefined,
    },
    {
      icon: Gamepad2,
      label: "Game engine",
      mode: status?.gameEngine,
      ok: status ? status.gameEngineConnected : null,
    },
  ]

  return (
    <section className="space-y-3 rounded-2xl border bg-card p-4" data-testid="demo-status">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Demo status</h2>
        {error && <Badge variant="destructive">Status unavailable</Badge>}
      </div>
      <ul className="space-y-2 text-sm">
        {engines.map((e) => (
          <li key={e.label} className="flex items-center gap-2">
            <e.icon className="size-4 text-muted-foreground" />
            <span className="flex-1">{e.label}</span>
            {e.mode && (
              <Badge variant="secondary" className="font-mono text-[11px] uppercase">
                {e.mode}
              </Badge>
            )}
            <span className={cn("size-2 shrink-0 rounded-full", healthDot[health(error, e.mode, e.ok)])} />
            <span className="w-20 text-right text-xs text-muted-foreground">{health(error, e.mode, e.ok)}</span>
          </li>
        ))}
      </ul>
      {status && (
        <p className="text-xs text-muted-foreground">
          {status.packages} game packages · {status.plays.toLocaleString()} plays
        </p>
      )}
      <div className="flex items-center gap-3 pt-1">
        <Button variant="outline" size="sm" className="rounded-full" onClick={reset} disabled={resetting}>
          {resetting ? <Loader2 className="animate-spin" /> : <RotateCcw />} Reset demo
        </Button>
        {note && <span className="text-xs text-muted-foreground">{note}</span>}
      </div>
    </section>
  )
}
