// Play sessions and the server verdict (the only source of truth for rewards).
import type { CompleteRequest, CompleteResponse, InputEvent, PlaySession } from '../contracts/game-context'
import type { GamePackage, GameTemplate } from '../contracts/harness-types'
import type { Voucher } from '../contracts/buyer'
import './fixtures'
import { pushGameEvent } from './bus'
import { attemptsKey, MAX_TRIES, newId, store, type Attempts } from './store'

export class PlayError extends Error {
  constructor(message: string, public status = 400) { super(message) }
}

/** Server-side replay: recompute the score from seed + params + inputs. Engines register these. */
export type ReplayFn = (args: { seed: number; pkg: GamePackage; inputs: InputEvent[]; durationMs: number }) => { score: number }

const g = globalThis as unknown as { __pcReplays?: Map<GameTemplate, ReplayFn> }
const replays = () => (g.__pcReplays ??= new Map())
export function registerReplay(template: GameTemplate, fn: ReplayFn) { replays().set(template, fn) }
export function getReplay(template: GameTemplate) { return replays().get(template) }

const MIN_PLAY_MS = 3000
const REPLAY_TOLERANCE = 5

// ---------- Tries + consolation (per buyer + package) ----------

export const CONSOLATION_VALUE = 1
/** Consolation voucher codes start with this (won vouchers start with "PC-"). */
export const CONSOLATION_PREFIX = 'PCC-'

function attempts(buyerId: string, packageId: string): Attempts {
  const st = store()
  const key = attemptsKey(buyerId, packageId)
  let a = st.attempts.get(key)
  if (!a) st.attempts.set(key, (a = { used: 0, reserved: 0, max: MAX_TRIES, consolationTaken: false, won: false }))
  return a
}

const triesOf = (a: Attempts) => ({ used: a.used, max: a.max, left: a.consolationTaken || a.won ? 0 : Math.max(0, a.max - a.used - a.reserved) })

function consolationOf(a: Attempts, pkg: GamePackage) {
  return {
    available: pkg.reward.type === 'voucher' && a.used > 0 && !a.won && !a.consolationTaken,
    label: currencyLabel(CONSOLATION_VALUE, pkg.currency),
    value: CONSOLATION_VALUE,
  }
}

export function playStatus(packageId: string, buyerId: string) {
  const entry = store().packages.get(packageId)
  if (!entry) throw new PlayError(`Unknown packageId ${packageId}`, 404)
  const a = attempts(buyerId, packageId)
  return { tries: triesOf(a), consolation: consolationOf(a, entry.pkg), won: a.won }
}

/** RM1 off voucher after a miss. Marks the consolation taken, which ends the buyer's tries. */
export function takeConsolation(packageId: string, buyerId: string): Voucher {
  const st = store()
  const entry = st.packages.get(packageId)
  if (!entry) throw new PlayError(`Unknown packageId ${packageId}`, 404)
  const a = attempts(buyerId, packageId)
  if (!consolationOf(a, entry.pkg).available) throw new PlayError('not_eligible', 409)
  a.consolationTaken = true
  const pkg = entry.pkg
  const voucher: Voucher = {
    code: `${CONSOLATION_PREFIX}${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    packageId: pkg.id, productId: pkg.productId, label: currencyLabel(CONSOLATION_VALUE, pkg.currency), value: CONSOLATION_VALUE,
    currency: pkg.currency, expiresAt: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString(), simulated: true,
  }
  st.vouchers.set(buyerId, [...(st.vouchers.get(buyerId) ?? []), voucher])
  return voucher
}

/** buyerId is optional for server-side simulations (no tries limit then). */
export function issuePlay(packageId: string, buyerId?: string): PlaySession {
  const entry = store().packages.get(packageId)
  if (!entry) throw new PlayError(`Unknown packageId ${packageId}`, 404)
  if (buyerId) {
    const a = attempts(buyerId, packageId)
    if (a.used + a.reserved >= a.max || a.consolationTaken || a.won) throw new PlayError('no_tries_left', 409)
    a.reserved += 1 // the try is held from the moment the play starts
  }
  const now = Date.now()
  const session: PlaySession = {
    playId: newId('play'),
    packageId,
    seed: Math.floor(Math.random() * 2 ** 31),
    issuedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + entry.pkg.gameConfig.durationSeconds * 1000 + 60_000).toISOString(),
    pkg: entry.pkg,
  }
  store().plays.set(session.playId, { session, used: false, buyerId, hints: [] })
  return session
}

const clampScore = (n: number) => Math.max(0, Math.min(100, Math.round(Number.isFinite(n) ? n : 0)))

function currencyLabel(value: number, currency: string) {
  return `${currency === 'MYR' ? 'RM' : `${currency} `}${value} off`
}

export function complete(req: CompleteRequest, buyerId: string): CompleteResponse {
  const st = store()
  const rec = st.plays.get(req.playId)
  if (!rec) throw new PlayError(`Unknown playId ${req.playId}`, 404)
  const { session } = rec
  const pkg = session.pkg
  const ended = req.ended
  const reject = (rejectReason: NonNullable<CompleteResponse['rejectReason']>, score = 0): CompleteResponse =>
    ({ playId: req.playId, verifiedOutcome: 'rejected', verifiedScore: score, rejectReason, reward: { status: 'none', simulated: true } })

  if (rec.used) return reject('play_used')
  rec.used = true
  const a = attempts(rec.buyerId ?? buyerId, pkg.id)
  if (rec.buyerId) a.reserved = Math.max(0, a.reserved - 1)

  let verdict: CompleteResponse
  if (Date.now() > Date.parse(session.expiresAt)) verdict = reject('play_expired')
  else if (ended.outcome === 'completed' && ended.durationMs < MIN_PLAY_MS) verdict = reject('too_fast')
  else {
    const claimed = clampScore(ended.score)
    const replay = getReplay(pkg.gameTemplate)
    let score = claimed
    let mismatch = false
    if (replay) {
      score = clampScore(replay({ seed: session.seed, pkg, inputs: ended.inputs ?? [], durationMs: ended.durationMs }).score)
      mismatch = claimed > score + REPLAY_TOLERANCE
    }
    if (mismatch) verdict = reject('replay_mismatch', score)
    else {
      const win = ended.outcome === 'completed' && pkg.reward.type === 'voucher' && score >= pkg.reward.minScoreToWin
      verdict = { playId: req.playId, verifiedOutcome: win ? 'win' : 'lose', verifiedScore: score, reward: { status: 'none', simulated: true } }
      if (win && (a.won || a.consolationTaken)) verdict.rejectReason = 'already_rewarded'
      else if (win) {
        const budget = st.budgets.get(pkg.id)
        const mine = (st.vouchers.get(buyerId) ?? []).filter((v) => v.packageId === pkg.id).length
        if (!budget || budget.remaining <= 0) verdict.rejectReason = 'budget_exhausted'
        else if (mine >= budget.perBuyerCap) verdict.rejectReason = 'already_rewarded'
        else {
          budget.remaining -= 1
          const label = currencyLabel(pkg.reward.value, pkg.currency)
          const voucher: Voucher = {
            code: `PC-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
            packageId: pkg.id, productId: pkg.productId, label, value: pkg.reward.value, currency: pkg.currency,
            expiresAt: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString(), simulated: true,
          }
          st.vouchers.set(buyerId, [...(st.vouchers.get(buyerId) ?? []), voucher])
          verdict.reward = { status: 'issued', voucherCode: voucher.code, label, simulated: true }
        }
      }
    }
  }

  // The reservation becomes a used try only when the verdict is accepted (win or lose); rejected plays refund it.
  if (verdict.verifiedOutcome !== 'rejected') {
    a.used += 1
    if (verdict.verifiedOutcome === 'win') a.won = true
  }
  verdict.tries = triesOf(a)
  verdict.consolation = consolationOf(a, pkg)
  rec.verdict = verdict
  const entry = st.packages.get(pkg.id)
  if (entry) entry.plays += 1
  pushGameEvent({
    playId: req.playId, packageId: pkg.id, type: 'ended',
    data: { outcome: ended.outcome, score: ended.score, metrics: ended.metrics, durationMs: ended.durationMs, inputCount: ended.inputs?.length ?? 0 },
  })
  pushGameEvent({ playId: req.playId, packageId: pkg.id, type: 'verdict', data: { ...verdict } })
  return verdict
}
