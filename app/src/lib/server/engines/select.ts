// Picks the chat engine for a new studio session. An MCP engine counts only if it polled within ENGINE_FRESH_MS (30s);
// otherwise we fall back to the built-in mock so the demo always works offline.
// The default (CHAT_ENGINE unset or =harness) runs the in-process harness bridge against HARNESS_URL; if /health fails we
// fall back to mock. CHAT_ENGINE=mock or =mcp pick those engines explicitly.
import { engineConnected } from '../store'

export type ChatEngineKind = 'mock' | 'mcp' | 'harness'

export function configuredChatEngine(): ChatEngineKind {
  const e = process.env.CHAT_ENGINE
  return e === 'mock' || e === 'mcp' ? e : 'harness'
}
export function configuredGameEngine(): 'mock' | 'mcp' { return process.env.GAME_ENGINE === 'mcp' ? 'mcp' : 'mock' }

export function harnessUrl() { return (process.env.HARNESS_URL || 'http://localhost:3001').replace(/\/$/, '') }

let healthCache: { at: number; ok: boolean } | undefined
let fallbackLogged = false
/** GET {HARNESS_URL}/health. A healthy result is cached for 30s; a failure only for 5s, so a harness that just started is picked up quickly. */
export async function harnessReachable(): Promise<boolean> {
  if (healthCache && Date.now() - healthCache.at < (healthCache.ok ? 30_000 : 5_000)) return healthCache.ok
  let ok = false
  try {
    const r = await fetch(`${harnessUrl()}/health`, { signal: AbortSignal.timeout(1_500), cache: 'no-store' })
    ok = r.ok && Boolean(((await r.json()) as { ok?: boolean }).ok)
  } catch { ok = false }
  healthCache = { at: Date.now(), ok }
  if (!ok && !fallbackLogged) console.warn(`[chat-engine] seller harness at ${harnessUrl()} is not reachable; falling back to the mock engine`)
  if (ok && fallbackLogged) console.info(`[chat-engine] seller harness at ${harnessUrl()} is reachable again`)
  fallbackLogged = !ok
  return ok
}

/** Engine for a new session, plus a note for the seller when the configured engine is unavailable. */
export async function selectChatEngine(): Promise<{ engine: ChatEngineKind; note?: string }> {
  const want = configuredChatEngine()
  if (want === 'harness') {
    if (await harnessReachable()) return { engine: 'harness' }
    return { engine: 'mock', note: `Heads up: the seller harness at ${harnessUrl()} is not reachable, so I'm using the built-in demo engine.` }
  }
  return { engine: want === 'mcp' && engineConnected('chat') ? 'mcp' : 'mock' }
}

/** Engine a new session would get right now (what selectChatEngine picks, without the note). */
export async function activeChatEngine(): Promise<ChatEngineKind> {
  return (await selectChatEngine()).engine
}
