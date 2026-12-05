// Picks the chat engine for a studio session. No mock fallback: if the configured engine is unavailable the seller
// gets an error (HTTP 503 from /api/seller/chat) and retries.
// CHAT_ENGINE unset or =harness: in-process harness bridge against HARNESS_URL (must answer GET /health).
// CHAT_ENGINE=mcp: an external engine polling /api/mcp/chat (counts if it polled within ENGINE_FRESH_MS, 30s).
// CHAT_ENGINE=mock: the built-in scripted engine, only when set explicitly.
import { engineConnected } from '../store'

export type ChatEngineKind = 'mock' | 'mcp' | 'harness'

export function configuredChatEngine(): ChatEngineKind {
  const e = process.env.CHAT_ENGINE
  return e === 'mock' || e === 'mcp' ? e : 'harness'
}
export type GameEngineKind = 'mock' | 'mcp' | 'playables'
/** GAME_ENGINE: unset/mock = in-process builder (defers to an MCP engine that polls wait_for_game_plan), mcp = same,
 *  reported as mcp, playables = in-process bridge to Guru's playables server at PLAYABLES_URL (no mock fallback). */
export function configuredGameEngine(): GameEngineKind {
  const e = process.env.GAME_ENGINE
  return e === 'mcp' || e === 'playables' ? e : 'mock'
}

export function playablesUrl() { return (process.env.PLAYABLES_URL || 'http://localhost:5130').replace(/\/$/, '') }

let pgHealth: { at: number; ok: boolean } | undefined
/** GET {PLAYABLES_URL}/api/health ({ ok: true }). Healthy cached 15s, failure 3s. fresh = skip the cache. */
export async function playablesReachable(fresh = false): Promise<boolean> {
  if (!fresh && pgHealth && Date.now() - pgHealth.at < (pgHealth.ok ? 15_000 : 3_000)) return pgHealth.ok
  let ok = false
  try {
    const r = await fetch(`${playablesUrl()}/api/health`, { signal: AbortSignal.timeout(1_500), cache: 'no-store' })
    ok = r.ok && Boolean(((await r.json()) as { ok?: boolean }).ok)
  } catch { ok = false }
  if (pgHealth?.ok !== ok) console[ok ? 'info' : 'warn'](`[game-engine] playables server at ${playablesUrl()} is ${ok ? '' : 'not '}reachable`)
  pgHealth = { at: Date.now(), ok }
  return ok
}

export function harnessUrl() { return (process.env.HARNESS_URL || 'http://localhost:3001').replace(/\/$/, '') }

let healthCache: { at: number; ok: boolean } | undefined
let downLogged = false
/** GET {HARNESS_URL}/health. A healthy result is cached for 30s; a failure only for 5s, so a harness that just started is picked up quickly. */
export async function harnessReachable(): Promise<boolean> {
  if (healthCache && Date.now() - healthCache.at < (healthCache.ok ? 30_000 : 5_000)) return healthCache.ok
  let ok = false
  try {
    const r = await fetch(`${harnessUrl()}/health`, { signal: AbortSignal.timeout(1_500), cache: 'no-store' })
    ok = r.ok && Boolean(((await r.json()) as { ok?: boolean }).ok)
  } catch { ok = false }
  healthCache = { at: Date.now(), ok }
  if (!ok && !downLogged) console.warn(`[chat-engine] seller harness at ${harnessUrl()} is not reachable`)
  if (ok && downLogged) console.info(`[chat-engine] seller harness at ${harnessUrl()} is reachable again`)
  downLogged = !ok
  return ok
}

export const harnessUnreachableError = () =>
  `Chat engine unreachable at ${harnessUrl()}. Start seller-harness (npm start in seller-harness) and retry.`
export const MCP_ENGINE_WAITING_ERROR = 'Waiting for the chat engine: no MCP engine is polling /api/mcp/chat.'

/** null when `kind` can serve a turn right now, else the seller-facing error. */
export async function chatEngineError(kind: ChatEngineKind): Promise<string | null> {
  if (kind === 'harness') return (await harnessReachable()) ? null : harnessUnreachableError()
  if (kind === 'mcp') return engineConnected('chat') ? null : MCP_ENGINE_WAITING_ERROR
  return null
}

/** Engine for a new session: the configured one, or {engine: null, error} if it is unavailable. Never falls back to mock. */
export async function selectChatEngine(): Promise<{ engine: ChatEngineKind; error?: undefined } | { engine: null; error: string }> {
  const want = configuredChatEngine()
  const error = await chatEngineError(want)
  return error ? { engine: null, error } : { engine: want }
}
