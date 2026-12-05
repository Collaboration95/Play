// Playables (PG SDK) games inside the app: the package fields that mark one, and the score mapping.
// Pure and isomorphic: used by GameHost (browser), play.ts (/api/complete) and the playables bridge (server).
//
// A pg game is a normal GamePackage whose gameConfig.templateParams carry `runtime: 'pg'` plus the pg* keys below.
// GamePackage is vendored from the seller harness, so nothing is added to its type: templateParams is the open slot.
// gameTemplate stays one of the three harness templates (the plan's, else 'cap-toss'); it is ignored for pg games.
// Source format: origin/feat/playables@ad2a683 playables/GAME-CONTRACT.md and web/sdk/pg.js.
import type { GamePackage } from "../contracts/harness-types"
import type { ProductContext } from "../contracts/seller-context"

export const PG_RUNTIME = "pg" as const
/** pg.js: 3-2-1 countdown after 'start', then a fixed 20 s round. */
export const PG_COUNTDOWN_SECONDS = 3
export const PG_ROUND_SECONDS = 20
export const PG_SDK_URL = "/playables/sdk/pg.js"
export const PG_HOST_URL = "/playables/host.html"
/** Template ids of the vendored hand-made games: `pg:<slug>`. */
export const PG_TEMPLATE_PREFIX = "pg:"

/** window.PG_PRODUCT for pg.js (Guru's products.json shape; `image` is filled in by pg.js). */
export interface PgProduct {
  id: string
  title: string
  shop?: string
  price: number
  sold?: string
  color: string
  accent: string
  logoText: string
  variants: { name: string; color: string }[]
  photo?: string
  blurb?: string
}

export interface PgGame {
  slug: string
  scriptUrl: string   // same-origin path under /playables/
  sdkUrl: string
  target: number      // meta.target: beat it to win
  maxScore: number    // sanity cap for /api/complete (meta.maxScore ?? 3 * target)
  product: PgProduct
}

export const defaultMaxScore = (target: number) => Math.max(1, Math.round(target * 3))

/** templateParams for a pg package (merged over the plan's params; targetLabel is shown by the UI). */
export function pgTemplateParams(game: PgGame): Record<string, string | number | boolean> & { targetLabel: string } {
  return {
    targetLabel: `${game.target} pts`,
    runtime: PG_RUNTIME,
    pgSlug: game.slug,
    pgScriptUrl: game.scriptUrl,
    pgSdkUrl: game.sdkUrl,
    pgTarget: game.target,
    pgMaxScore: game.maxScore,
    pgProduct: JSON.stringify(game.product),
  }
}

/** The pg game of a package, or null for module (template) games. */
export function pgGameOf(pkg: Pick<GamePackage, "gameConfig">): PgGame | null {
  const p = pkg.gameConfig?.templateParams
  if (!p || p.runtime !== PG_RUNTIME) return null
  const target = Number(p.pgTarget)
  if (typeof p.pgSlug !== "string" || typeof p.pgScriptUrl !== "string" || !(target > 0)) return null
  let product: PgProduct
  try {
    product = JSON.parse(String(p.pgProduct ?? "{}")) as PgProduct
  } catch {
    product = {} as PgProduct
  }
  const max = Number(p.pgMaxScore)
  return {
    slug: p.pgSlug,
    scriptUrl: p.pgScriptUrl,
    sdkUrl: typeof p.pgSdkUrl === "string" ? p.pgSdkUrl : PG_SDK_URL,
    target,
    maxScore: max > 0 ? max : defaultMaxScore(target),
    product,
  }
}

/** Raw pg points -> the app's 0-100 score, piecewise linear so that raw >= target <=> score >= minScoreToWin:
 *  [0, target) -> [0, minScoreToWin - 1], [target, maxScore] -> [minScoreToWin, 100]. */
export function normalizePgScore(raw: number, game: Pick<PgGame, "target" | "maxScore">, minScoreToWin: number): number {
  const r = Math.max(0, Number.isFinite(raw) ? raw : 0)
  const m = Math.max(0, Math.min(100, Math.round(minScoreToWin)))
  if (r < game.target) return Math.min(Math.max(0, m - 1), Math.floor((m * r) / game.target))
  const span = Math.max(1, game.maxScore - game.target)
  return Math.min(100, m + Math.floor(((100 - m) * (r - game.target)) / span))
}

/** iframe src for the vendored host page. The product travels in the hash (never sent to a server). */
export function pgHostUrl(game: PgGame): string {
  const q = new URLSearchParams({ game: game.slug, src: game.scriptUrl, sdk: game.sdkUrl })
  return `${PG_HOST_URL}?${q.toString()}#p=${encodeURIComponent(JSON.stringify(game.product))}`
}

const HEX = /^#[0-9a-fA-F]{6}$/
const fmtSold = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k` : String(n))

/** Guru's product shape from the app's ProductContext. Missing generator fields get defaults: colour Shopee orange,
 *  accent ink, logoText = shop/title initial, variants from colorVariants (else none), photo = first image, blurb = features. */
export function pgProductFrom(ctx: ProductContext): PgProduct {
  const shop = ctx.shop ?? "Shopee seller"
  const photo = ctx.photo ?? ctx.images.find((u) => typeof u === "string" && u.length > 0)
  return {
    id: ctx.productId,
    title: ctx.title,
    shop,
    price: ctx.price,
    sold: fmtSold(ctx.sold ?? 0),
    color: ctx.color && HEX.test(ctx.color) ? ctx.color : "#ee4d2d",
    accent: ctx.accent && HEX.test(ctx.accent) ? ctx.accent : "#1b1b2f",
    logoText: (ctx.logoText ?? ((shop !== "Shopee seller" ? shop : ctx.title).match(/[A-Za-z]/)?.[0] ?? "").toUpperCase()).slice(0, 4),
    variants: (ctx.colorVariants ?? []).filter((v) => v && HEX.test(v.color)).slice(0, 6),
    ...(photo ? { photo } : {}),
    blurb: ctx.blurb ?? (ctx.features.slice(0, 2).join(". ") || ctx.title),
  }
}
