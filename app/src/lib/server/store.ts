// Demo state, persisted to SQLite (see ./db). store() returns plain Map-typed fields backed by PersistentMap: values
// are cached in memory and callers may mutate them in place; changes are written back (see db/persistent-map.ts).
// Lives on globalThis so it survives Next dev hot reload. Reset with resetStore() (wipes tables + reseeds).
// Long-poll waiters and the event bus stay in memory (bus.ts). engineSeen is in-memory only.
import type { GamePackage, SellerDraft } from '../contracts/harness-types'
import type { PlaySession, CompleteResponse } from '../contracts/game-context'
import type { StudioPhase } from '../contracts/studio'
import type { TemplateInfo, Voucher } from '../contracts/buyer'
import type { ProductItem } from '../contracts/harness-types'
import type { GamePlan, GenerationJob } from '../contracts/game-plan'
import type { CardAnswer, ChatCard } from '../contracts/chat-cards'
import type { ProductContext, SellerProfile } from '../contracts/seller-context'
import { db, tx } from './db/connection'
import { KV_TABLES, type KvTable } from './db/migrations'
import { PersistentMap } from './db/persistent-map'

/** A card shown by a blocking ask_* tool. requestId = cardId. */
export interface PendingAsk { requestId: string; sessionId: string; card: ChatCard; createdAt: number; answer?: CardAnswer; answeredAt?: number }

export interface StudioSession {
  sessionId: string
  productId: string
  sellerGoal: string
  draft: SellerDraft | null
  phase: StudioPhase
  transcript: { role: 'seller' | 'assistant'; text: string; at: number }[]
  engine: 'mock' | 'mcp' | 'harness'
  createdAt: number
  shopId?: string                         // logged-in seller; default the demo shop
}

export interface PlayRecord {
  session: PlaySession
  used: boolean
  buyerId?: string
  verdict?: CompleteResponse
  hints: { id: string; label: string; at: number }[]
}

/** Tries per (buyer, package). Key: attemptsKey(buyerId, packageId). */
/** used = completed (accepted) tries; reserved = plays issued but not completed yet. */
export interface Attempts { used: number; reserved: number; max: number; consolationTaken: boolean; won: boolean }
export const MAX_TRIES = 3
export const attemptsKey = (buyerId: string, packageId: string) => `${buyerId}::${packageId}`

export interface Budget { packageId: string; remaining: number; perBuyerCap: number }

export interface Store {
  products: Map<string, ProductItem & { emoji?: string; gradient?: string; seller?: string; stock?: number }>
  sessions: Map<string, StudioSession>
  packages: Map<string, { pkg: GamePackage; plays: number; publishedAt: number; seed: boolean }>
  templates: Map<string, TemplateInfo>
  plays: Map<string, PlayRecord>
  budgets: Map<string, Budget>
  vouchers: Map<string, Voucher[]>            // key: buyerId
  attempts: Map<string, Attempts>             // key: attemptsKey(buyerId, packageId)
  engineSeen: { chat: number; game: number }  // last time an MCP engine polled (ms epoch), 0 = never
  plans: Map<string, GamePlan & { planId: string }>   // key: planId
  jobs: Map<string, GenerationJob>                    // key: jobId
  asks: Map<string, PendingAsk>                       // key: requestId (= cardId)
  sellers: Map<string, SellerProfile>                 // key: shopId
  productContext: Map<string, ProductContext>         // key: productId (enriched metadata)
}

type MapField = Exclude<keyof Store, 'engineSeen'>
const TABLE_OF: Record<MapField, KvTable> = {
  products: 'products', sessions: 'sessions', packages: 'packages', templates: 'templates', plays: 'plays',
  budgets: 'budgets', vouchers: 'vouchers', attempts: 'attempts', plans: 'plans', jobs: 'jobs', asks: 'asks',
  sellers: 'sellers', productContext: 'product_context',
}

const g = globalThis as unknown as { __pcStore?: Store; __pcFlushTimer?: ReturnType<typeof setInterval>; __pcFlushQueued?: boolean }

const mapsOf = (s: Store) => Object.keys(TABLE_OF).map((k) => s[k as MapField] as unknown as PersistentMap<unknown>)

/** Write back in-place mutations of values handed out recently. force = re-check every value. */
export function flushStore(force = false) {
  g.__pcFlushQueued = false
  const s = g.__pcStore
  if (!s) return
  const maps = mapsOf(s).filter((m) => force || m.hasPending())
  if (!maps.length) return
  try {
    tx(() => { for (const m of maps) m.flushDirty(force) })
  } catch (e) {
    console.error('[store] flush failed', e)
  }
}

function queueFlush() {
  if (g.__pcFlushQueued) return
  g.__pcFlushQueued = true
  setImmediate(() => flushStore())
}

function installFlushTimers() {
  if (g.__pcFlushTimer) return
  g.__pcFlushTimer = setInterval(() => flushStore(), 500)
  g.__pcFlushTimer.unref?.()
  process.once('beforeExit', () => flushStore(true))
  process.once('exit', () => flushStore(true))
}

function load(): Store {
  db() // open + migrate
  const m = <V,>(field: MapField) => new PersistentMap<V>(TABLE_OF[field], queueFlush) as unknown as Map<string, V>
  installFlushTimers()
  return {
    products: m('products'), sessions: m('sessions'), packages: m('packages'), templates: m('templates'),
    plays: m('plays'), budgets: m('budgets'), vouchers: m('vouchers'), attempts: m('attempts'),
    engineSeen: { chat: 0, game: 0 },
    plans: m('plans'), jobs: m('jobs'), asks: m('asks'), sellers: m('sellers'), productContext: m('productContext'),
  } as Store
}

function runSeeds(s: Store, hooks: ((s: Store) => void)[]) {
  tx(() => hooks.forEach((fn) => fn(s)))
}

/** Seeders must be idempotent (fill only missing keys): they run on every process start against the persisted DB. */
export function store(): Store {
  if (!g.__pcStore) { g.__pcStore = load(); runSeeds(g.__pcStore, seedHooks) }
  return g.__pcStore
}

/** Seeders (fixtures) register here so store() and resetStore() both run them. */
const seedHooks: ((s: Store) => void)[] = []
export function registerSeed(fn: (s: Store) => void) { seedHooks.push(fn); if (g.__pcStore) runSeeds(g.__pcStore, [fn]) }

/** Wipe every table and reseed. Objects handed out before the reset are detached (no longer persisted). */
export function resetStore() {
  const conn = db()
  tx(() => { for (const t of KV_TABLES) conn.exec(`DELETE FROM ${t}`) })
  g.__pcStore = load()
  runSeeds(g.__pcStore, seedHooks)
}

export const newId = (prefix: string) => `${prefix}_${Math.random().toString(36).slice(2, 10)}`

/** An MCP engine counts as connected if it polled within this window. */
export const ENGINE_FRESH_MS = 30_000
export function engineConnected(kind: 'chat' | 'game') {
  return Date.now() - store().engineSeen[kind] < ENGINE_FRESH_MS
}
