// Browser <-> app HTTP API. Route handlers in src/app/api/** implement exactly these shapes.
import type { ProductItem, GamePackage } from './harness-types'
import type { PlaySession, CompleteRequest, CompleteResponse, HostCommand } from './game-context'
import type { FeedItem, TemplateInfo, Voucher } from './buyer'

export type UIProduct = ProductItem & { emoji?: string; gradient?: string; seller?: string; stock?: number }

// GET /api/products
export type ProductsResponse = UIProduct[]

// GET /api/feed
export interface FeedResponse { items: FeedItem[] }

// GET /api/templates
export type TemplatesResponse = TemplateInfo[]

// POST /api/play
export interface PlayRequest { packageId: string }
export type PlayResponse = PlaySession

// POST /api/play/[playId]/events   (sampled summaries, max 1/s; only needed when a game engine listens)
export interface PlayEventsRequest {
  events: { type: 'ready' | 'started' | 'checkpoint'; data?: Record<string, unknown> }[]
}
export interface PlayEventsResponse { hints: Extract<HostCommand, { type: 'host.hint' }>['hint'][] }

// POST /api/complete
export type { CompleteRequest, CompleteResponse }

// GET /api/vouchers?productId=   (buyer = cookie "pc_buyer", set by the route if missing)
export interface VouchersResponse { vouchers: Voucher[] }

// POST /api/demo/reset -> { ok: true }
// GET  /api/demo/status
export interface DemoStatusResponse {
  chatEngine: 'mock' | 'mcp'; chatEngineConnected: boolean
  gameEngine: 'mock' | 'mcp'; gameEngineConnected: boolean
  packages: number; plays: number
}

// POST /api/seller/chat
// AI SDK useChat (DefaultChatTransport) request: { messages, ...StudioChatBody } where StudioChatBody = { sessionId, action }.
// The first action of a session is { type: 'start', productId, sellerGoal }.
// Response: AI SDK UI message stream (createUIMessageStreamResponse). One assistant message per turn containing:
//   text parts (assistant copy) and data parts: data-card (ChatCard), data-draft ({draft, phase}),
//   data-preview (GamePackage), data-published ({packageId, feedPosition}). See StudioDataParts in ./studio.
// The stream closes when the engine calls end_turn, or after 60 s.
export type { StudioChatBody, StudioDataParts, SellerAction } from './studio'
export type { GamePackage }
