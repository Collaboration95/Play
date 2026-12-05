// Seller studio wire types shared by the browser, the /api/seller/chat route, the chat MCP and engines.
import type { CardAnswer, ChatCard, ChatResponse } from './chat-cards'
import type { GamePackage, SellerDraft } from './harness-types'
import type { EngineEvent } from './game-plan'

export type StudioPhase = ChatResponse['phase']

/** Seller -> engine. Queued on the bus; engines drain it with wait_for_seller_action. */
export type SellerAction =
  | { type: 'start'; productId: string; sellerGoal: string }
  | { type: 'text'; text: string }
  | { type: 'card'; answer: CardAnswer }
  | { type: 'engine'; event: EngineEvent }   // from the game layer (plan issues, build progress, game ready); never from the browser

export interface QueuedSellerAction {
  sessionId: string; seq: number; at: number; action: SellerAction
  /** Set when a blocking ask_* tool (requestId = cardId) is waiting for this answer. wait_for_seller_action skips these by default. */
  awaitedBy?: string
}

/** Engine -> seller UI. Each becomes one part on the AI SDK UI message stream. */
export type StudioEvent =
  | { type: 'text'; text: string }
  | { type: 'card'; card: ChatCard }
  | { type: 'draft'; draft: SellerDraft; phase: StudioPhase }
  | { type: 'preview'; gamePackage: GamePackage }
  | { type: 'published'; packageId: string; feedPosition: number }
  | { type: 'end' }

/**
 * AI SDK data parts, keyed by name (the part type on the wire is `data-<name>`).
 * Use as: UIMessage<never, StudioDataParts>
 */
export type StudioDataParts = {
  card: ChatCard
  draft: { draft: SellerDraft; phase: StudioPhase }
  preview: GamePackage
  published: { packageId: string; feedPosition: number }
}

/** Body the studio page sends to POST /api/seller/chat (on top of AI SDK's {messages}). */
export interface StudioChatBody {
  sessionId: string
  action: SellerAction
}
