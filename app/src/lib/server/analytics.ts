// Game analytics for the game MCP (get_play_events, get_results). Reads the play store and the game bus history.
import type { CompleteResponse } from '../contracts/game-context'
import { waitForGameEvents, type GameBusEvent } from './bus'
import { CONSOLATION_PREFIX } from './play'
import { store } from './store'

export interface Scope { packageId?: string; templateId?: string }

/** Package ids covered by a scope: one package, or every package (published or played) of a template. */
function packagesIn(scope: Scope): Set<string> {
  if (!scope.packageId && !scope.templateId) throw new Error('packageId or templateId is required')
  if (scope.packageId) return new Set([scope.packageId])
  const st = store()
  const ids = new Set<string>()
  for (const [id, e] of st.packages) if (e.pkg.gameTemplate === scope.templateId) ids.add(id)
  for (const p of st.plays.values()) if (p.session.pkg.gameTemplate === scope.templateId) ids.add(p.session.packageId)
  return ids
}

export interface PlayVerdict {
  playId: string; packageId: string; buyerId?: string; issuedAt: string
  verifiedOutcome: CompleteResponse['verifiedOutcome']; verifiedScore: number
  rejectReason?: CompleteResponse['rejectReason']; reward?: CompleteResponse['reward']
}

/** Game bus events (ready/started/checkpoint/ended/verdict/preview) after `since`, oldest first, at most `limit`,
 *  plus the stored server verdicts for the same scope (verdicts survive bus trimming). */
export async function getPlayEvents(input: Scope & { since?: number; limit?: number }): Promise<{ events: GameBusEvent[]; cursor: number; verdicts: PlayVerdict[] }> {
  const ids = packagesIn(input)
  const limit = Math.max(1, Math.min(input.limit ?? 100, 1000))
  const since = input.since ?? 0
  const { events: all } = await waitForGameEvents({
    scope: input.packageId ? { packageId: input.packageId } : {}, since, timeoutMs: 0,
  })
  const events = all.filter((e) => ids.has(e.packageId)).slice(0, limit)
  const cursor = events.length ? events[events.length - 1].seq : since
  const verdicts: PlayVerdict[] = []
  for (const p of store().plays.values()) {
    if (!p.verdict || !ids.has(p.session.packageId)) continue
    const v = p.verdict
    verdicts.push({
      playId: p.session.playId, packageId: p.session.packageId, buyerId: p.buyerId, issuedAt: p.session.issuedAt,
      verifiedOutcome: v.verifiedOutcome, verifiedScore: v.verifiedScore, rejectReason: v.rejectReason, reward: v.reward,
    })
  }
  verdicts.sort((a, b) => Date.parse(a.issuedAt) - Date.parse(b.issuedAt))
  return { events, cursor, verdicts: verdicts.slice(-limit) }
}

export interface Results {
  scope: Scope & { packageIds: string[] }
  plays: number              // plays with a server verdict
  started: number            // plays issued (including abandoned ones)
  uniqueBuyers: number
  wins: number
  losses: number
  rejected: number
  avgScore: number           // over accepted (non-rejected) verdicts
  scoreHistogram: { from: number; to: number; count: number }[]  // 10 buckets: 0-9 ... 90-100
  consolationsTaken: number
  vouchersIssued: number     // won vouchers (consolation vouchers counted in consolationsTaken)
  vouchersRemaining: number  // sum of remaining budget
}

export function getResults(input: Scope): Results {
  const ids = packagesIn(input)
  const st = store()
  const buyers = new Set<string>()
  const histogram = Array.from({ length: 10 }, (_, i) => ({ from: i * 10, to: i === 9 ? 100 : i * 10 + 9, count: 0 }))
  let started = 0, plays = 0, wins = 0, losses = 0, rejected = 0, scoreSum = 0, scored = 0
  for (const p of st.plays.values()) {
    if (!ids.has(p.session.packageId)) continue
    started += 1
    if (p.buyerId) buyers.add(p.buyerId)
    const v = p.verdict
    if (!v) continue
    plays += 1
    if (v.verifiedOutcome === 'rejected') { rejected += 1; continue }
    if (v.verifiedOutcome === 'win') wins += 1
    else losses += 1
    const s = Math.max(0, Math.min(100, Math.round(v.verifiedScore)))
    scoreSum += s
    scored += 1
    histogram[Math.min(9, Math.floor(s / 10))].count += 1
  }
  let consolationsTaken = 0
  for (const [key, a] of st.attempts) {
    const pkgId = key.slice(key.indexOf('::') + 2)
    if (ids.has(pkgId) && a.consolationTaken) consolationsTaken += 1
  }
  let vouchersIssued = 0
  for (const list of st.vouchers.values()) {
    for (const v of list) if (ids.has(v.packageId) && !v.code.startsWith(CONSOLATION_PREFIX)) vouchersIssued += 1
  }
  let vouchersRemaining = 0
  for (const id of ids) vouchersRemaining += st.budgets.get(id)?.remaining ?? 0
  return {
    scope: { ...input, packageIds: [...ids] },
    plays, started, uniqueBuyers: buyers.size, wins, losses, rejected,
    avgScore: scored ? Math.round(scoreSum / scored) : 0,
    scoreHistogram: histogram, consolationsTaken, vouchersIssued, vouchersRemaining,
  }
}
