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

/** A Playables (PG SDK) hand-made game, listed next to the templates when GAME_ENGINE=playables. Not a plan templateId:
 *  build one with any registered templateId plus mechanicParams.pgSlug = slug. Runs in the PG iframe adapter. */
export interface PgTemplateInfo {
  id: `pg:${string}`
  version: string               // 'feat/playables@<sha>'
  mechanic: string
  moduleUrl: null
  deterministic: false          // no replay; /api/complete applies score + timing caps instead
  source: 'playables'
  pg: { slug: string; title: string; howTo?: string; mechanic?: string; music?: string; target: number; productId?: string; scriptUrl: string }
}
