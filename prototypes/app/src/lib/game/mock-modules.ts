// Built-in mock GameModules, one per template. They implement contracts/game-context.ts exactly
// (in-process transport) so the host, feed and studio work before the game engine ships real modules.
// All randomness comes from the session seed, so the server could replay a play from (seed, params, inputs).
import { createElement } from "react"
import { createRoot, type Root } from "react-dom/client"

import { CASE_SLOT_OFFSETS } from "@/components/game-visual"
import type {
  GameEvent,
  GameModule,
  HostCommand,
  InputEvent,
  PlaySession,
  TemplateDescriptor,
} from "@/lib/contracts/game-context"
import type { Difficulty, GamePackage, GameTemplate } from "@/lib/contracts/harness-types"

import { MockGameView } from "./mock-game-view"

const VERSION = "0.1.0-mock"
const PROGRESS_EVERY_MS = 500

export function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const tri = (x: number) => {
  const p = ((x % 1) + 1) % 1
  return p < 0.5 ? p * 2 : 2 - p * 2
}
const clampScore = (n: number) => Math.max(0, Math.min(100, Math.round(n)))
const PERIOD: Record<Difficulty, number> = { easy: 4, medium: 3, hard: 2.2 }

type Ctx = { pkg: GamePackage; rand: () => number; period: number; phase0: number; target: number }

type Spec = {
  descriptor: TemplateDescriptor
  title: string
  checkpoint: string
  /** Pick the target for this session (seeded). */
  target(pkg: GamePackage, rand: () => number): number
  /** Moving value at time s (seconds since start, or since mount in attract mode). */
  value(s: number, ctx: Ctx): number
  /** Score a stop at value v. */
  score(v: number, ctx: Ctx): { score: number; metrics: Record<string, number>; label: string }
  label(v: number, ctx: Ctx): string
}

const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d)
const mlOf = (pkg: GamePackage) => {
  const m = /([\d.]+)/.exec(pkg.gameConfig.templateParams.targetLabel ?? "")
  return m ? Number(m[1]) : 750
}

const perfectFill: Spec = {
  descriptor: {
    id: "perfect-fill",
    version: VERSION,
    mechanic: "Tap to stop the water at the target line",
    inputs: ["tap"],
    scoring: "100 - 2.5 x percent error between the stopped fill and the target fill",
    deterministic: true,
  },
  title: "Perfect Fill",
  checkpoint: "fill",
  target: (pkg) => Math.max(20, Math.min(90, num(pkg.gameConfig.templateParams.targetPct, 75))),
  value: (s, c) => 4 + tri(s / c.period + c.phase0) * 96,
  score(v, c) {
    const targetValue = mlOf(c.pkg)
    const stopValue = Math.round((v / c.target) * targetValue)
    const errorPct = (Math.abs(stopValue - targetValue) / targetValue) * 100
    return {
      score: clampScore(100 - errorPct * 2.5),
      metrics: { stopValue, targetValue, errorPct: Math.round(errorPct * 100) / 100 },
      label: `${stopValue}${unitOf(c.pkg)}`,
    }
  },
  label: (v, c) => `${Math.round((v / c.target) * mlOf(c.pkg))}${unitOf(c.pkg)}`,
}

function unitOf(pkg: GamePackage) {
  const m = /[\d.]+\s*([a-zA-Z]+)/.exec(pkg.gameConfig.templateParams.targetLabel ?? "")
  return m ? m[1] : "ml"
}

const capToss: Spec = {
  descriptor: {
    id: "cap-toss",
    version: VERSION,
    mechanic: "Tap to toss the cap onto the matching moving character",
    inputs: ["tap"],
    scoring: "100 - 4 x horizontal miss (percent of width) between the cap and the matching character",
    deterministic: true,
  },
  title: "Cap Toss",
  checkpoint: "aim",
  target: (_pkg, r) => Math.floor(r() * 3),
  value: (s, c) => (tri(s / c.period + c.phase0) - 0.5) * 90, // row offset, -45..45 %
  score(v, c) {
    const errorPct = Math.abs((c.target - 1) * 33.33 + v)
    return {
      score: clampScore(100 - errorPct * 4),
      metrics: { offsetPct: Math.round(v * 10) / 10, targetIndex: c.target, errorPct: Math.round(errorPct * 10) / 10 },
      label: `${Math.round(errorPct)}% off`,
    }
  },
  label: (v) => `${Math.round(v)}%`,
}

const caseMatch: Spec = {
  descriptor: {
    id: "case-match",
    version: VERSION,
    mechanic: "Drop the phone into the case that fits before time runs out",
    inputs: ["tap"],
    scoring: "100 - 1.25 x pixel miss between the phone and the fitting case",
    deterministic: true,
  },
  title: "Case Match",
  checkpoint: "drop",
  target: (_pkg, r) => Math.floor(r() * 3),
  value: (s, c) => (tri(s / c.period + c.phase0) - 0.5) * 220, // phone offset, -110..110 px
  score(v, c) {
    const errorPx = Math.abs(v - CASE_SLOT_OFFSETS[c.target])
    return {
      score: clampScore(100 - errorPx * 1.25),
      metrics: { offsetPx: Math.round(v), fitIndex: c.target, errorPx: Math.round(errorPx) },
      label: `${Math.round(errorPx)}px off`,
    }
  },
  label: (v) => `${Math.round(v)}px`,
}

function createMockModule(spec: Spec): GameModule {
  return {
    descriptor: spec.descriptor,
    mount(el: HTMLElement, emit: (e: GameEvent) => void) {
      const root: Root = createRoot(el)
      const mountedAt = performance.now()
      let session: PlaySession | null = null
      let ctx: Ctx | null = null
      let seq = 0
      let started = false
      let paused = false
      let ended = false
      let destroyed = false
      let startAt = 0
      let pausedAt = 0
      let pausedTotal = 0
      let lastProgress = -Infinity
      let value = 0
      let raf = 0
      let inputs: InputEvent[] = []
      let hint: string | null = null
      let hintTimer: ReturnType<typeof setTimeout> | undefined

      const elapsedMs = () => {
        if (!started) return 0
        const now = paused ? pausedAt : performance.now()
        return Math.max(0, now - startAt - pausedTotal)
      }
      const duration = () => (session?.pkg.gameConfig.durationSeconds ?? 20) * 1000

      function fire<T extends GameEvent["type"]>(type: T, payload: Extract<GameEvent, { type: T }>["payload"]) {
        if (!session || destroyed) return
        emit({ v: 1, type, playId: session.playId, seq: seq++, t: Math.round(elapsedMs()), payload } as GameEvent)
      }

      function render() {
        if (destroyed || !ctx || !session) return
        const pkg = session.pkg
        root.render(
          createElement(MockGameView, {
            template: spec.descriptor.id,
            started,
            paused,
            ended,
            title: spec.title,
            cue: pkg.gameConfig.cueText,
            targetLabel: pkg.gameConfig.templateParams.targetLabel ?? "",
            value,
            target: ctx.target,
            timeLeft: Math.max(0, (duration() - elapsedMs()) / 1000),
            duration: duration() / 1000,
            hint,
            onTap: tap,
          })
        )
      }

      function finish(outcome: "completed" | "timeout" | "quit", stop: number | null) {
        if (ended || !ctx) return
        ended = true
        cancelAnimationFrame(raf)
        const durationMs = Math.round(Math.min(elapsedMs(), duration()))
        const scored = stop === null ? null : spec.score(stop, ctx)
        render()
        fire("game.ended", {
          outcome,
          score: scored?.score ?? 0,
          metrics: scored?.metrics ?? { errorPct: 100 },
          inputs,
          durationMs,
        })
      }

      function tap(x: number, y: number) {
        if (!started || paused || ended) return
        const t = Math.round(elapsedMs())
        inputs.push({ t, kind: "tap", x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000 })
        // Freeze on the exact value of this frame so the replay matches the log.
        value = spec.value(t / 1000, ctx!)
        finish("completed", value)
      }

      function frame() {
        if (destroyed || ended || paused || !ctx) return
        if (started) {
          const ms = elapsedMs()
          value = spec.value(ms / 1000, ctx)
          if (ms - lastProgress >= PROGRESS_EVERY_MS) {
            lastProgress = ms
            fire("game.progress", { checkpoint: spec.checkpoint, value: Math.round(value), label: spec.label(value, ctx) })
          }
          if (ms >= duration()) return finish("timeout", null)
        } else {
          // Attract loop: slower, purely cosmetic.
          value = spec.value((performance.now() - mountedAt) / 1000 / 1.6, ctx)
        }
        render()
        raf = requestAnimationFrame(frame)
      }

      function init(s: PlaySession) {
        cancelAnimationFrame(raf)
        session = s
        const rand = mulberry32(s.seed)
        const period = PERIOD[s.pkg.gameConfig.difficulty] ?? 3
        const phase0 = rand()
        ctx = { pkg: s.pkg, rand, period, phase0, target: 0 }
        ctx.target = spec.target(s.pkg, rand)
        seq = 0
        started = ended = paused = false
        pausedTotal = 0
        lastProgress = -Infinity
        inputs = []
        hint = null
        value = spec.value(0, ctx)
        fire("game.ready", { template: spec.descriptor.id, templateVersion: spec.descriptor.version })
        raf = requestAnimationFrame(frame)
      }

      function send(cmd: HostCommand) {
        if (destroyed || cmd.v !== 1) return
        switch (cmd.type) {
          case "host.init":
          case "host.reset":
            return init(cmd.session)
          case "host.start":
            if (!session || started || ended) return
            started = true
            paused = false
            startAt = performance.now()
            pausedTotal = 0
            fire("game.started", {})
            cancelAnimationFrame(raf)
            raf = requestAnimationFrame(frame)
            return
          case "host.pause":
            if (paused || ended) return
            paused = true
            pausedAt = performance.now()
            cancelAnimationFrame(raf)
            if (started) fire("game.paused", { reason: "host" })
            render()
            return
          case "host.resume":
            if (!paused || ended) return
            paused = false
            if (started) {
              pausedTotal += performance.now() - pausedAt
              fire("game.resumed", {})
            }
            raf = requestAnimationFrame(frame)
            return
          case "host.hint":
            hint = cmd.hint.label
            clearTimeout(hintTimer)
            hintTimer = setTimeout(() => {
              hint = null
              render()
            }, 3000)
            render()
            return
          case "host.destroy":
            destroyed = true
            cancelAnimationFrame(raf)
            clearTimeout(hintTimer)
            // Unmount outside React's commit phase (destroy usually arrives from an effect cleanup).
            setTimeout(() => root.unmount(), 0)
            return
        }
      }

      return { send }
    },
  }
}

export const mockModules: Record<GameTemplate, GameModule> = {
  "perfect-fill": createMockModule(perfectFill),
  "cap-toss": createMockModule(capToss),
  "case-match": createMockModule(caseMatch),
}
