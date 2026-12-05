// Browser <-> app HTTP API. Route handlers in src/app/api/** implement exactly these shapes.
import type { ProductItem, GamePackage } from './harness-types'
import type { PlaySession, CompleteRequest, CompleteResponse, HostCommand } from './game-context'
import type { FeedItem, PgTemplateInfo, TemplateInfo, Voucher } from './buyer'

export type UIProduct = ProductItem & { emoji?: string; gradient?: string; seller?: string; stock?: number }

// GET /api/products
export type ProductsResponse = UIProduct[]

// GET /api/feed
export interface FeedResponse { items: FeedItem[] }

// GET /api/templates (pg:<slug> entries only when GAME_ENGINE=playables)
export type TemplatesResponse = (TemplateInfo | PgTemplateInfo)[]

// POST /api/play
export interface PlayRequest { packageId: string }
export type PlayResponse = PlaySession

// POST /api/play/[playId]/events   (sampled summaries, max 1/s; only needed when a game engine listens)
export interface PlayEventsRequest {
  events: { type: 'ready' | 'started' | 'checkpoint'; data?: Record<string, unknown> }[]
}
export interface PlayEventsResponse { hints: Extract<HostCommand, { type: 'host.hint' }>['hint'][] }

// POST /api/play -> 409 { error: 'no_tries_left' } when the buyer used all tries, took the consolation or already won.
// GET  /api/play/status?packageId=   (tries for this buyer + package)
export interface PlayStatusResponse {
  tries: NonNullable<CompleteResponse['tries']>
  consolation: NonNullable<CompleteResponse['consolation']>
  won: boolean
}

// POST /api/complete
export type { CompleteRequest, CompleteResponse }

// POST /api/consolation   (RM1 off, simulated, 7 day expiry; ends the buyer's tries for the package; 409 if not eligible)
export interface ConsolationRequest { packageId: string }
export interface ConsolationResponse { voucher: Voucher }

// GET /api/vouchers?productId=   (buyer = cookie "pc_buyer", set by the route if missing)
export interface VouchersResponse { vouchers: Voucher[] }

// POST /api/demo/reset -> { ok: true }
// GET  /api/demo/status
export interface DemoStatusResponse {
  chatEngine: 'mock' | 'mcp' | 'harness'            // CHAT_ENGINE (default harness). No mock fallback.
  chatEngineConnected: boolean                       // the configured engine can serve a turn now
  harnessUrl?: string; harnessReachable?: boolean   // set when chatEngine is 'harness'
  chatEngineError?: string                           // seller-facing reason when not connected (same text as the 503)
  gameEngine: 'mock' | 'mcp' | 'playables'; gameEngineConnected: boolean  // GAME_ENGINE (default mock = in-process builder)
  playablesUrl?: string; playablesReachable?: boolean  // set when gameEngine is 'playables' (GET {PLAYABLES_URL}/api/health)
  packages: number; plays: number
}

// POST /api/seller/chat
// AI SDK useChat (DefaultChatTransport) request: { messages, ...StudioChatBody } where StudioChatBody = { sessionId, action }.
// The first action of a session is { type: 'start', productId, sellerGoal }.
// Response: AI SDK UI message stream (createUIMessageStreamResponse). One assistant message per turn containing:
//   text parts (assistant copy) and data parts: data-card (ChatCard), data-draft ({draft, phase}),
//   data-preview (GamePackage), data-published ({packageId, feedPosition}). See StudioDataParts in ./studio.
// The stream closes when the engine calls end_turn (ask_* tools end the turn after their card), or after 60 s.
// 503 { error, code: 'chat_engine_unreachable', retryable: true } when the session's chat engine is unavailable
// (harness /health failing, or no MCP engine polled in 30 s). There is no mock fallback; retry later.
export type { StudioChatBody, StudioDataParts, SellerAction } from './studio'
export type { GamePackage }
