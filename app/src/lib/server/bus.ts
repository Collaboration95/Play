// Per-session queues. Actions flow seller -> engine (long-poll), events flow engine -> browser (subscribe).
import type { QueuedSellerAction, SellerAction, StudioEvent } from '../contracts/studio'

export interface GameBusEvent {
  seq: number
  at: number
  playId: string
  packageId: string
  type: 'ready' | 'started' | 'checkpoint' | 'ended' | 'verdict' | 'preview'
  data: Record<string, unknown>
}

type Waiter = () => void
interface Bus {
  actionSeq: number
  actions: QueuedSellerAction[]
  actionWaiters: Set<Waiter>
  listeners: Map<string, Set<(e: StudioEvent) => void>>
  backlog: Map<string, StudioEvent[]>   // events emitted while no browser stream was open
  gameSeq: number
  game: GameBusEvent[]
  gameWaiters: Set<Waiter>
}
const g = globalThis as unknown as { __pcBus?: Bus }
function bus(): Bus {
  return (g.__pcBus ??= {
    actionSeq: 0, actions: [], actionWaiters: new Set(), listeners: new Map(), backlog: new Map(),
    gameSeq: 0, game: [], gameWaiters: new Set(),
  })
}
export function resetBus() { g.__pcBus = undefined }

function wake(set: Set<Waiter>) { const ws = [...set]; set.clear(); ws.forEach((w) => w()) }
function waitOn(set: Set<Waiter>, timeoutMs: number) {
  return new Promise<void>((resolve) => {
    const done = () => { clearTimeout(t); set.delete(done); resolve() }
    const t = setTimeout(done, timeoutMs)
    set.add(done)
  })
}

// ---------- seller actions (browser -> engine) ----------

export function pushAction(sessionId: string, action: SellerAction): QueuedSellerAction {
  const b = bus()
  const q = { sessionId, seq: ++b.actionSeq, at: Date.now(), action }
  b.actions.push(q)
  if (b.actions.length > 500) b.actions.splice(0, b.actions.length - 500)
  wake(b.actionWaiters)
  return q
}

/** Long-poll: actions with seq > since, optionally for one session. Resolves early when any arrive. */
export async function waitForActions(opts: { sessionId?: string; since: number; timeoutMs: number }) {
  const b = bus()
  const pick = () => b.actions.filter((a) => a.seq > opts.since && (!opts.sessionId || a.sessionId === opts.sessionId))
  let found = pick()
  const deadline = Date.now() + Math.min(opts.timeoutMs, 25_000)
  while (!found.length && Date.now() < deadline) {
    await waitOn(b.actionWaiters, deadline - Date.now())
    found = pick()
  }
  return { actions: found, cursor: found.length ? found[found.length - 1].seq : Math.max(opts.since, 0) }
}

/** In-process engines (mock) subscribe instead of polling. */
export function onAction(fn: (a: QueuedSellerAction) => void) {
  const b = bus()
  let since = b.actionSeq
  const w = () => { b.actions.filter((a) => a.seq > since).forEach((a) => { since = a.seq; fn(a) }); b.actionWaiters.add(w) }
  b.actionWaiters.add(w)
  return () => b.actionWaiters.delete(w)
}

// ---------- studio events (engine -> browser) ----------

export function emit(sessionId: string, e: StudioEvent) {
  const b = bus()
  const ls = b.listeners.get(sessionId)
  if (ls && ls.size) ls.forEach((fn) => fn(e))
  else if (e.type !== 'end') {
    const q = b.backlog.get(sessionId) ?? []
    q.push(e)
    b.backlog.set(sessionId, q)
  }
}

/** Subscribe a browser stream. Flushes any backlog first. Returns unsubscribe. */
export function subscribe(sessionId: string, fn: (e: StudioEvent) => void) {
  const b = bus()
  const pending = b.backlog.get(sessionId) ?? []
  b.backlog.delete(sessionId)
  pending.forEach(fn)
  const set = b.listeners.get(sessionId) ?? new Set()
  set.add(fn)
  b.listeners.set(sessionId, set)
  return () => { set.delete(fn) }
}

// ---------- game events (browser/app -> game engine) ----------

export function pushGameEvent(e: Omit<GameBusEvent, 'seq' | 'at'>) {
  const b = bus()
  b.game.push({ ...e, seq: ++b.gameSeq, at: Date.now() })
  if (b.game.length > 1000) b.game.splice(0, b.game.length - 1000)
  wake(b.gameWaiters)
}

export async function waitForGameEvents(opts: {
  scope: { packageId?: string; playId?: string }; since: number; types?: GameBusEvent['type'][]; timeoutMs: number
}) {
  const b = bus()
  const pick = () => b.game.filter((e) => e.seq > opts.since
    && (!opts.scope.packageId || e.packageId === opts.scope.packageId)
    && (!opts.scope.playId || e.playId === opts.scope.playId)
    && (!opts.types?.length || opts.types.includes(e.type)))
  let found = pick()
  const deadline = Date.now() + Math.min(opts.timeoutMs, 25_000)
  while (!found.length && Date.now() < deadline) {
    await waitOn(b.gameWaiters, deadline - Date.now())
    found = pick()
  }
  return { events: found, cursor: found.length ? found[found.length - 1].seq : Math.max(opts.since, 0) }
}
