import type { GamePackage } from './harness-types'

/** One slide in GET /api/feed. */
export interface FeedItem {
  pkg: GamePackage
  plays: number                 // social proof
  rewardRemaining: number | null // null = no reward
  seed?: boolean                // seeded demo game, not seller-published this session
}

export interface Voucher {
  code: string
  packageId: string
  productId: string
  label: string                 // e.g. "RM5 off"
  value: number
  currency: string
  expiresAt: string             // ISO
  simulated: true
}

export interface TemplateInfo {
  id: import('./harness-types').GameTemplate
  version: string
  mechanic: string
  moduleUrl: string | null      // null = built-in mock module
  deterministic: boolean
  source: 'mock' | 'engine'
}
