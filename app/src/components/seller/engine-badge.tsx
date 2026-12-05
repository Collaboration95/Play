"use client"

import { useEffect, useState } from "react"

import type { DemoStatusResponse } from "@/lib/contracts/api"
import { cn } from "@/lib/utils"

// Ported from Raqmi's harness status badge, but read through the app's /api/demo/status
// (the browser never calls the harness directly).
const ENGINE_LABEL: Record<DemoStatusResponse["chatEngine"], string> = {
  harness: "Live AI",
  mcp: "MCP engine",
  mock: "Sample engine",
}

export function EngineBadge() {
  const [s, setS] = useState<DemoStatusResponse | null | undefined>(undefined)
  useEffect(() => {
    let alive = true
    fetch("/api/demo/status")
      .then((r) => (r.ok ? (r.json() as Promise<DemoStatusResponse>) : Promise.reject(r.status)))
      .then((v) => alive && setS(v))
      .catch(() => alive && setS(null))
    return () => {
      alive = false
    }
  }, [])

  if (s === undefined) return null
  const ok = !!s?.chatEngineConnected
  const text = !s ? "Status unknown" : ok ? ENGINE_LABEL[s.chatEngine] : "Engine offline"
  return (
    <span
      title={s?.chatEngineError ?? undefined}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
        ok ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"
      )}
    >
      <span className={cn("size-1.5 rounded-full", ok ? "bg-emerald-500" : "bg-amber-500")} />
      {text}
    </span>
  )
}
