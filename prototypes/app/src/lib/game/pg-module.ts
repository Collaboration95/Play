// PG iframe adapter: runs one Playables (PG SDK) game in a sandboxed iframe and speaks the app's v:1 GameModule
// contract to GameHost, so /api/play, events, /api/complete and the result UI stay unchanged.
//
// game -> host (pg.js parent.postMessage {source:'pg', type, slug, ...}):
//   ready -> game.ready, start -> game.started, score -> game.progress (<= 4/s), end -> game.ended, error -> game.error.
//   swipe {dir: 1 up | -1 down} (vertical swipe on the tap-to-play, countdown or result screen) -> opts.onNavigate(dir);
//   tap (after the round, embedded) is ignored.
// host -> game (iframe.postMessage {source:'pg-host', type}): host.start -> autostart, host.pause/resume -> pause/resume,
//   host.reset -> reset (+ a fresh game.ready). host.hint has no pg equivalent and is dropped.
// Messages are accepted only from this iframe's window (event.source) with source 'pg' and the expected slug. The
// sandboxed frame has an opaque origin ("null"), so event.origin cannot identify it; event.source can.
// game.ended carries the RAW pg score (e.g. 350) as `score` and {rawScore, target} in metrics; the server maps it to
// 0-100 (lib/game/pg.ts normalizePgScore). Inputs are not logged: pg games have no replay.
import type { GameEvent, GameModule, HostCommand, PlaySession } from "../contracts/game-context"
import { pgHostUrl, type PgGame } from "./pg"
import { z } from "zod"

const PROGRESS_MIN_MS = 250

/** Messages from the frame are untrusted (generated game code runs there): parse strictly, drop anything else. */
const pgMessageSchema = z.object({
  source: z.literal("pg"),
  slug: z.string().max(200),
  type: z.enum(["ready", "start", "score", "end", "swipe", "tap", "error"]),
  score: z.number().finite().optional(),
  message: z.string().transform((v) => v.slice(0, 500)).optional(),
  fatal: z.boolean().optional(),
  dir: z.number().optional(),
})

export interface PgModuleOptions {
  /** Vertical swipe inside the game frame outside play (feed scroll gesture): 1 = up/next, -1 = down/previous. */
  onNavigate?: (dir: 1 | -1) => void
}

export function createPgModule(game: PgGame, opts: PgModuleOptions = {}): GameModule {
  return {
    descriptor: {
      id: "cap-toss", // GameModule.descriptor needs a GameTemplate; pg games are identified by templateParams.pgSlug
      version: `pg-${game.slug}`,
      mechanic: `Playables game ${game.slug}`,
      inputs: ["tap", "drag"],
      scoring: `raw points vs target ${game.target}, mapped to 0-100 by the server`,
      deterministic: false,
    },
    mount(el, emit) {
      const iframe = document.createElement("iframe")
      iframe.src = pgHostUrl(game)
      iframe.setAttribute("sandbox", "allow-scripts")
      iframe.setAttribute("allow", "autoplay")
      iframe.setAttribute("referrerpolicy", "no-referrer")
      iframe.title = game.product.title || game.slug
      iframe.style.cssText = "position:absolute;inset:0;width:100%;height:100%;border:0;display:block;background:#1b1b2f"
      el.appendChild(iframe)

      let session: PlaySession | null = null
      let seq = 0
      let frameReady = false   // pg posted 'ready' for the current page
      let readySent = false    // game.ready emitted for the current session
      let startedAt = 0        // performance.now() at 'start', 0 = not started
      let ended = false
      let lastProgress = 0

      const fire = (type: GameEvent["type"], payload: unknown) => {
        if (!session) return
        const t = startedAt ? Math.round(performance.now() - startedAt) : 0
        emit({ v: 1, type, playId: session.playId, seq: seq++, t, payload } as GameEvent)
      }
      const sendReady = () => {
        if (!session || readySent || !frameReady) return
        readySent = true
        fire("game.ready", { template: session.pkg.gameTemplate, templateVersion: `pg-${game.slug}` })
      }
      const post = (type: string) => {
        try {
          iframe.contentWindow?.postMessage({ source: "pg-host", type }, "*")
        } catch {
          /* frame gone */
        }
      }

      const onMessage = (e: MessageEvent) => {
        if (!iframe.contentWindow || e.source !== iframe.contentWindow) return
        const parsed = pgMessageSchema.safeParse(e.data)
        if (!parsed.success || parsed.data.slug !== game.slug) return
        const m = parsed.data
        switch (m.type) {
          case "ready":
            frameReady = true
            sendReady()
            break
          case "start":
            if (!session || !readySent || startedAt || ended) return
            startedAt = performance.now()
            fire("game.started", {})
            break
          case "score": {
            if (!startedAt || ended) return
            const now = performance.now()
            if (now - lastProgress < PROGRESS_MIN_MS) return
            lastProgress = now
            const value = Math.round(Number(m.score) || 0)
            fire("game.progress", { checkpoint: "score", value, label: `${value} pts` })
            break
          }
          case "end": {
            if (!startedAt || ended) return
            ended = true
            const raw = Math.max(0, Math.round(Number(m.score) || 0))
            fire("game.ended", {
              outcome: "completed",
              score: raw,
              metrics: { rawScore: raw, target: game.target },
              inputs: [],
              durationMs: Math.round(performance.now() - startedAt),
            })
            break
          }
          case "swipe":
            if (m.dir === 1 || m.dir === -1) opts.onNavigate?.(m.dir)
            break
          case "error":
            fire("game.error", {
              code: "pg_error",
              message: String(m.message ?? "Game error").slice(0, 200),
              fatal: m.fatal === true,
            })
            break
        }
      }
      window.addEventListener("message", onMessage)

      const reset = (s: PlaySession) => {
        session = s
        seq = 0
        readySent = false
        startedAt = 0
        ended = false
        lastProgress = 0
      }

      return {
        send(cmd: HostCommand) {
          switch (cmd.type) {
            case "host.init":
              reset(cmd.session)
              sendReady()
              break
            case "host.reset":
              reset(cmd.session)
              post("reset") // pg.js goes back to its tap-to-play screen; it does not re-post 'ready'
              sendReady()
              break
            case "host.start":
              post("autostart")
              break
            case "host.pause":
              post("pause")
              break
            case "host.resume":
              post("resume")
              break
            case "host.destroy":
              window.removeEventListener("message", onMessage)
              session = null
              iframe.remove()
              break
            case "host.hint":
              break
          }
        },
      }
    },
  }
}
