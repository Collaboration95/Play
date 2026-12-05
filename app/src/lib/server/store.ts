// In-memory demo state. Lives on globalThis so it survives Next dev hot reload. Reset with resetStore().
import type { GamePackage, SellerDraft } from '../contracts/harness-types'
import type { PlaySession, CompleteResponse } from '../contracts/game-context'
import type { StudioPhase } from '../contracts/studio'
import type { TemplateInfo, Voucher } from '../contracts/buyer'
import type { ProductItem } from '../contracts/harness-types'
import type { GamePlan, GenerationJob } from '../contracts/game-plan'
import type { CardAnswer, ChatCard } from '../contracts/chat-cards'
import type { ProductContext, SellerProfile } from '../contracts/seller-context'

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

const g = globalThis as unknown as { __pcStore?: Store }

function empty(): Store {
  return {
    products: new Map(), sessions: new Map(), packages: new Map(), templates: new Map(), plays: new Map(),
    budgets: new Map(), vouchers: new Map(), attempts: new Map(), engineSeen: { chat: 0, game: 0 },
    plans: new Map(), jobs: new Map(), asks: new Map(), sellers: new Map(), productContext: new Map(),
  }
}

export function store(): Store {
  if (!g.__pcStore) { g.__pcStore = empty(); seedHooks.forEach((fn) => fn(g.__pcStore!)) }
  return g.__pcStore
}

/** Seeders (fixtures) register here so store() and resetStore() both run them. */
const seedHooks: ((s: Store) => void)[] = []
export function registerSeed(fn: (s: Store) => void) { seedHooks.push(fn); if (g.__pcStore) fn(g.__pcStore) }

export function resetStore() { g.__pcStore = empty(); seedHooks.forEach((fn) => fn(g.__pcStore!)) }

export const newId = (prefix: string) => `${prefix}_${Math.random().toString(36).slice(2, 10)}`

/** An MCP engine counts as connected if it polled within this window. */
export const ENGINE_FRESH_MS = 30_000
export function engineConnected(kind: 'chat' | 'game') {
  return Date.now() - store().engineSeen[kind] < ENGINE_FRESH_MS
}
