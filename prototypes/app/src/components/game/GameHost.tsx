"use client"

// Hosts one GameModule (contracts/game-context.ts) for one GamePackage.
// - 'play': POST /api/play for a server PlaySession (lazily, the first time the host is active),
//   samples events to POST /api/play/{playId}/events (max 1/s, hints come back as host.hint),
//   and on game.ended POSTs /api/complete. The server verdict is the only result; the host never decides a win.
// - 'preview': local PlaySession ('preview-...'), no server calls, shows a local preview result.
// Playables (PG SDK) packages (templateParams.runtime 'pg', see lib/game/pg.ts) mount through the PG iframe adapter
// (lib/game/pg-module.ts) instead of the template registry; everything else is the same.
import { useCallback, useEffect, useRef, useState } from "react"
import { Loader2, RotateCcw } from "lucide-react"

import type { PlayEventsRequest } from "@/lib/contracts/api"
import type { CompleteResponse, GameEvent, HostCommand, PlaySession } from "@/lib/contracts/game-context"
import type { GamePackage } from "@/lib/contracts/harness-types"
import { api, ApiError } from "@/lib/game/api"
import { normalizePgScore, pgGameOf } from "@/lib/game/pg"
import { createPgModule } from "@/lib/game/pg-module"
import { resolveGameModule } from "@/lib/game/registry"
import { cn } from "@/lib/utils"

export type GameHostProps = {
  pkg: GamePackage
  mode: "preview" | "play"
  autoStartMs?: number
  active?: boolean
  onResult?: (r: CompleteResponse) => void
  onEvent?: (e: GameEvent) => void
  /** Playables games only: vertical swipe inside the game frame outside play (1 = next, -1 = previous). The frame
   *  swallows touch events, so a feed that scrolls by swipe needs this to move on. */
  onNavigate?: (dir: 1 | -1) => void
  className?: string
}

type Phase = "loading" | "attract" | "playing" | "verifying" | "done" | "error"
type Handle = { send(cmd: HostCommand): void }
type Sample = PlayEventsRequest["events"][number]

const SAMPLE_INTERVAL_MS = 1000

function previewSession(pkg: GamePackage): PlaySession {
  const now = Date.now()
  return {
    playId: `preview-${Math.random().toString(36).slice(2, 10)}`,
    packageId: pkg.id,
    seed: Math.floor(Math.random() * 2 ** 31),
    issuedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + (pkg.gameConfig.durationSeconds + 60) * 1000).toISOString(),
    pkg,
  }
}

function errorMessage(err: unknown) {
  if (err instanceof ApiError) {
    const b = err.body as { error?: string; message?: string } | null
    return b?.message ?? b?.error ?? `Could not start (HTTP ${err.status})`
  }
  return "Could not start the game. Check your connection."
}

export function GameHost({
  pkg,
  mode,
  autoStartMs = 5000,
  active = true,
  onResult,
  onEvent,
  onNavigate,
  className,
}: GameHostProps) {
  const mountEl = useRef<HTMLDivElement>(null)
  const handle = useRef<Handle | null>(null)
  const session = useRef<PlaySession | null>(null)
  const expectedSeq = useRef(0)
  const startedRef = useRef(false)
  const pausedRef = useRef(false)
  const seenHints = useRef(new Set<string>())
  const sampler = useRef<{ buf: Sample[]; last: number; timer?: ReturnType<typeof setTimeout> }>({ buf: [], last: 0 })
  const cbs = useRef({ onResult, onEvent, onNavigate })
  useEffect(() => {
    cbs.current = { onResult, onEvent, onNavigate }
  })

  const [moduleReady, setModuleReady] = useState(false)
  const [initialized, setInitialized] = useState(false)
  const [phase, setPhase] = useState<Phase>("loading")
  const [error, setError] = useState<string | null>(null)
  const [preview, setPreview] = useState<CompleteResponse | null>(null)
  const [retry, setRetry] = useState(0)

  const send = useCallback((cmd: HostCommand) => handle.current?.send(cmd), [])

  // ---- sampled events -> POST /api/play/{playId}/events, hints -> host.hint ----
  const flush = useCallback(() => {
    const s = sampler.current
    clearTimeout(s.timer)
    s.timer = undefined
    const sess = session.current
    if (!sess || mode !== "play" || !s.buf.length) return
    const events = s.buf
    s.buf = []
    s.last = Date.now()
    api
      .playEvents(sess.playId, { events })
      .then((res) => {
        if (session.current?.playId !== sess.playId) return
        for (const hint of res?.hints ?? []) {
          if (seenHints.current.has(hint.id)) continue
          seenHints.current.add(hint.id)
          send({ v: 1, type: "host.hint", hint })
        }
      })
      .catch(() => {}) // optional channel; never break play
  }, [mode, send])

  const sample = useCallback(
    (ev: Sample) => {
      const s = sampler.current
      // Keep only the latest checkpoint; ready/started are always kept.
      if (ev.type === "checkpoint") s.buf = s.buf.filter((x) => x.type !== "checkpoint")
      s.buf.push(ev)
      const wait = SAMPLE_INTERVAL_MS - (Date.now() - s.last)
      if (wait <= 0) flush()
      else if (!s.timer) s.timer = setTimeout(flush, wait)
    },
    [flush]
  )

  const complete = useCallback(
    async (ended: Extract<GameEvent, { type: "game.ended" }>["payload"]) => {
      const sess = session.current
      if (!sess) return
      clearTimeout(sampler.current.timer)
      sampler.current.buf = []
      if (mode === "preview") {
        const min = sess.pkg.reward.minScoreToWin
        const pg = pgGameOf(sess.pkg)
        // pg games end with raw points; map them like the server does (raw >= target <=> score >= min).
        const score = pg ? normalizePgScore(ended.score, pg, min) : ended.score
        const local: CompleteResponse = {
          playId: sess.playId,
          verifiedOutcome: ended.outcome === "completed" && score >= min ? "win" : "lose",
          verifiedScore: score,
          reward: { status: "none", label: sess.pkg.reward.displayLabel, simulated: true },
        }
        setPreview(local)
        setPhase("done")
        cbs.current.onResult?.(local)
        return
      }
      setPhase("verifying")
      let verdict: CompleteResponse
      try {
        verdict = await api.complete({ playId: sess.playId, ended })
      } catch (err) {
        console.warn("[GameHost] /api/complete failed", err)
        const body = err instanceof ApiError ? (err.body as Partial<CompleteResponse> | null) : null
        verdict = body?.verifiedOutcome
          ? (body as CompleteResponse)
          : { playId: sess.playId, verifiedOutcome: "rejected", verifiedScore: 0 }
      }
      if (session.current?.playId !== sess.playId) return
      setPhase("done")
      cbs.current.onResult?.(verdict)
    },
    [mode]
  )

  const onEmit = useCallback(
    (e: GameEvent) => {
      const sess = session.current
      if (!sess || e?.v !== 1 || e.playId !== sess.playId) return
      if (e.seq !== expectedSeq.current) {
        console.warn(`[GameHost] dropped ${e.type}: seq ${e.seq}, expected ${expectedSeq.current}`)
        return
      }
      expectedSeq.current++
      cbs.current.onEvent?.(e)
      switch (e.type) {
        case "game.ready":
          setPhase("attract")
          sample({ type: "ready", data: { ...e.payload } })
          break
        case "game.started":
          startedRef.current = true
          setPhase("playing")
          sample({ type: "started" })
          break
        case "game.progress":
          sample({ type: "checkpoint", data: { ...e.payload, t: e.t } })
          break
        case "game.ended":
          void complete(e.payload)
          break
        case "game.error":
          if (e.payload.fatal) {
            setError(e.payload.message)
            setPhase("error")
          }
          break
      }
    },
    [complete, sample]
  )

  const initWith = useCallback(
    (s: PlaySession, reset = false) => {
      session.current = s
      expectedSeq.current = 0
      startedRef.current = false
      pausedRef.current = false
      seenHints.current.clear()
      sampler.current = { buf: [], last: 0 }
      setPreview(null)
      send(reset ? { v: 1, type: "host.reset", session: s } : { v: 1, type: "host.init", session: s })
      setInitialized(true)
    },
    [send]
  )

  // ---- 1. resolve + mount the module ----
  useEffect(() => {
    let cancelled = false
    const el = mountEl.current
    if (!el) return
    setPhase("loading")
    const pg = pgGameOf(pkg)
    ;(pg ? Promise.resolve(createPgModule(pg, { onNavigate: (dir) => cbs.current.onNavigate?.(dir) })) : resolveGameModule(pkg.gameTemplate))
      .then((mod) => {
        if (cancelled) return
        const inner = document.createElement("div")
        inner.style.cssText = "position:absolute;inset:0"
        el.appendChild(inner)
        handle.current = mod.mount(inner, (ev) => onEmit(ev))
        setModuleReady(true)
      })
      .catch((err) => {
        if (cancelled) return
        console.error("[GameHost] could not load game module", err)
        setError("This game could not be loaded.")
        setPhase("error")
      })
    return () => {
      cancelled = true
      handle.current?.send({ v: 1, type: "host.destroy" })
      handle.current = null
      session.current = null
      clearTimeout(sampler.current.timer)
      setModuleReady(false)
      setInitialized(false)
      const children = Array.from(el.children)
      setTimeout(() => children.forEach((c) => c.remove()), 0)
    }
    // pkg.id + template identify the game; a new package object with the same id keeps the module.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pkg.id, pkg.gameTemplate, mode, onEmit])

  // ---- 2. session + host.init (play: lazily on first activation) ----
  useEffect(() => {
    if (!moduleReady || initialized || session.current) return
    if (mode === "preview") return initWith(previewSession(pkg))
    if (!active) return
    let cancelled = false
    setError(null)
    api
      .play({ packageId: pkg.id })
      .then((s) => !cancelled && initWith(s))
      .catch((err) => {
        if (cancelled) return
        setError(errorMessage(err))
        setPhase("error")
      })
    return () => {
      cancelled = true
    }
  }, [moduleReady, initialized, mode, active, pkg, initWith, retry])

  // ---- 3. auto-start once active ----
  useEffect(() => {
    if (!initialized || !active || phase !== "attract" || startedRef.current) return
    const t = setTimeout(() => send({ v: 1, type: "host.start" }), Math.max(0, autoStartMs))
    return () => clearTimeout(t)
  }, [initialized, active, phase, autoStartMs, send])

  // ---- 4. pause when not active ----
  useEffect(() => {
    if (!initialized) return
    if (!active && !pausedRef.current) {
      pausedRef.current = true
      send({ v: 1, type: "host.pause" })
    } else if (active && pausedRef.current) {
      pausedRef.current = false
      send({ v: 1, type: "host.resume" })
    }
  }, [active, initialized, send])

  const replayPreview = () => initWith(previewSession(pkg), true)

  return (
    <div
      className={cn("relative aspect-[9/16] w-full overflow-hidden", className)}
      data-slot="game-host"
      data-phase={phase}
    >
      <div ref={mountEl} className="absolute inset-0" />

      {phase === "loading" && mode === "preview" && (
        <div className="absolute inset-0 flex items-center justify-center text-white/80">
          <Loader2 className="size-6 animate-spin" />
        </div>
      )}

      {phase === "verifying" && (
        <div className="absolute inset-x-0 top-1/2 flex justify-center">
          <span className="flex items-center gap-2 rounded-full bg-black/60 px-4 py-2 text-sm font-semibold text-white">
            <Loader2 className="size-4 animate-spin" /> Checking your score...
          </span>
        </div>
      )}

      {phase === "error" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/40 p-6 text-center text-white">
          <p className="text-sm font-semibold">{error}</p>
          <button
            className="flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-semibold text-foreground"
            onClick={() => {
              setPhase("loading")
              setError(null)
              setRetry((r) => r + 1)
            }}
          >
            <RotateCcw className="size-4" /> Try again
          </button>
        </div>
      )}

      {mode === "preview" && preview && (
        <div className="absolute inset-x-4 bottom-6 rounded-2xl bg-white/95 p-4 text-center text-foreground shadow-xl">
          <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Preview result</p>
          <p className="text-2xl font-black">{preview.verifiedScore}/100</p>
          <p className="text-sm text-muted-foreground">
            {preview.verifiedOutcome === "win" ? "Would win" : "Would miss"} (needs {pkg.reward.minScoreToWin}+). Not
            sent to the server.
          </p>
          <button
            className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
            onClick={replayPreview}
          >
            <RotateCcw className="size-4" /> Replay
          </button>
        </div>
      )}
    </div>
  )
}

export default GameHost
