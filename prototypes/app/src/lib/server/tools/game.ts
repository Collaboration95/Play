// Game tool functions. The game MCP server, mock engine and tests call these.
// OWNER: core agent (implements). MCP agent wraps them. Signatures are the contract; keep them.
// Generation-job and analytics entry points at the bottom wrap ../jobs.ts and ../analytics.ts (game worktree).
import type { TemplateDescriptor, GameContextSnapshot, CompleteResponse, InputEvent } from '../../contracts/game-context'
import type { GamePackage } from '../../contracts/harness-types'
import type { PgTemplateInfo, TemplateInfo } from '../../contracts/buyer'
import type { BuildStage, GenerationJob, PlanIssue } from '../../contracts/game-plan'
import { templates as TEMPLATE_IDS, type GameTemplate } from '../../contracts/harness-types'
import '../fixtures'
import { emit, pushGameEvent, waitForGameEvents as busWaitForGameEvents, type GameBusEvent } from '../bus'
import { newId, store } from '../store'
import { complete, getReplay, issuePlay } from '../play'
import { loadReplay } from '../replay-loader'
import { ToolError } from './chat'
import {
  failGeneration, getJob, registerGame, reportPlanIssues, setJobPreview, updateBuildProgress, waitForPlanJobs,
  type RegisterGameInput, type StoredJob,
} from '../jobs'
import { getPlayEvents as analyticsPlayEvents, getResults as analyticsResults } from '../analytics'
import { pgTemplates } from '../engines/playables-bridge'

function findPackage(packageId: string): GamePackage {
  const e = store().packages.get(packageId)
  if (e) return e.pkg
  for (const s of store().sessions.values()) {
    if (s.draft?.id === packageId && s.draft.gameTemplate && s.draft.gameConfig) return s.draft as GamePackage
  }
  throw new ToolError(`Unknown packageId ${packageId}`)
}

export async function registerTemplate(input: { descriptor: TemplateDescriptor; moduleUrl: string }): Promise<{ ok: true; template: TemplateInfo; replay: boolean }> {
  const d = input.descriptor
  // Modules under /games/ that export a pure replay() get server-side score verification.
  let replay = false
  try {
    replay = await loadReplay(d.id, input.moduleUrl)
  } catch (e) {
    console.warn(`[game] could not load replay from ${input.moduleUrl}: ${(e as Error).message}`)
  }
  const template: TemplateInfo = {
    id: d.id, version: d.version, mechanic: d.mechanic, moduleUrl: input.moduleUrl, deterministic: replay || d.deterministic, source: 'engine',
  }
  store().templates.set(d.id, template)
  store().engineSeen.game = Date.now()
  return { ok: true, template, replay }
}

/** Registered templates, plus the vendored Playables hand-made games (`pg:<slug>`, source 'playables') when
 *  GAME_ENGINE=playables. pg entries are not plan templateIds: pick one with mechanicParams.pgSlug. */
export function listTemplates(): (TemplateInfo | PgTemplateInfo)[] {
  return [...store().templates.values(), ...pgTemplates()]
}

export function getGameContext(input: { packageId?: string; playId?: string }): GameContextSnapshot {
  const rec = input.playId ? store().plays.get(input.playId) : undefined
  if (input.playId && !rec) throw new ToolError(`Unknown playId ${input.playId}`)
  const packageId = rec?.session.packageId ?? input.packageId
  if (!packageId) throw new ToolError('packageId or playId is required')
  const pkg = rec?.session.pkg ?? findPackage(packageId)
  const tpl = store().templates.get(pkg.gameTemplate)
  const snap: GameContextSnapshot = {
    v: 1,
    packageId,
    playId: rec?.session.playId,
    product: {
      productId: pkg.productId, productName: pkg.productName, productFeatures: pkg.productFeatures,
      price: pkg.price, currency: pkg.currency, storefrontUrl: pkg.storefrontUrl,
    },
    game: {
      template: pkg.gameTemplate, mechanic: tpl?.mechanic ?? '', cueText: pkg.gameConfig.cueText,
      targetLabel: pkg.gameConfig.templateParams.targetLabel, durationSeconds: pkg.gameConfig.durationSeconds,
      minScoreToWin: pkg.reward.minScoreToWin,
    },
    phase: !rec ? 'idle' : rec.used ? 'ended' : 'playing',
  }
  if (rec && !rec.used) snap.live = { elapsedMs: Date.now() - Date.parse(rec.session.issuedAt) }
  if (rec?.verdict) {
    snap.result = { claimedScore: rec.verdict.verifiedScore, verifiedScore: rec.verdict.verifiedScore, metrics: {} }
    const r = rec.verdict.reward
    snap.reward = { label: r?.label ?? pkg.reward.displayLabel, status: r?.status ?? 'none', simulated: true }
  }
  return snap
}

/** Re-mounts the studio preview with new params; emits a studio 'preview' event and a game 'preview' bus event. */
export function setGamePreview(input: { sessionId: string; packageId?: string; gamePackage?: GamePackage; templateParams?: Record<string, string | number | boolean> }): { ok: true } {
  const s = store().sessions.get(input.sessionId)
  if (!s) throw new ToolError(`Unknown sessionId ${input.sessionId}`)
  let pkg: GamePackage | undefined = input.gamePackage
  if (!pkg && input.packageId) pkg = findPackage(input.packageId)
  if (!pkg && s.draft?.gameTemplate && s.draft.gameConfig) pkg = s.draft as GamePackage
  if (!pkg) throw new ToolError('No package to preview: pass gamePackage or packageId')
  if (input.templateParams) {
    pkg = {
      ...pkg,
      gameConfig: {
        ...pkg.gameConfig,
        templateParams: { ...pkg.gameConfig.templateParams, ...input.templateParams } as GamePackage['gameConfig']['templateParams'],
      },
    }
  }
  if (!store().templates.has(pkg.gameTemplate)) throw new ToolError(`Template ${pkg.gameTemplate} is not registered`)
  s.phase = 'preview'
  emit(s.sessionId, { type: 'preview', gamePackage: pkg })
  pushGameEvent({ playId: '', packageId: pkg.id, type: 'preview', data: { sessionId: s.sessionId, templateParams: pkg.gameConfig.templateParams } })
  return { ok: true }
}

export async function waitForGameEvents(input: { packageId?: string; playId?: string; since?: number; types?: GameBusEvent['type'][]; timeoutMs?: number }): Promise<{ events: GameBusEvent[]; cursor: number }> {
  store().engineSeen.game = Date.now()
  const r = await busWaitForGameEvents({
    scope: { packageId: input.packageId, playId: input.playId }, since: input.since ?? 0, types: input.types, timeoutMs: input.timeoutMs ?? 20_000,
  })
  store().engineSeen.game = Date.now()
  return r
}

/** Fire-and-forget. Stored on the play; delivered to GameHost on its next events POST. */
export function sendHint(input: { playId: string; hint: { id: string; label: string } }): { ok: true; delivered: 'queued' } {
  const rec = store().plays.get(input.playId)
  if (!rec) throw new ToolError(`Unknown playId ${input.playId}`)
  rec.hints.push({ ...input.hint, at: Date.now() })
  return { ok: true, delivered: 'queued' }
}

export function validatePackage(input: { gamePackage: GamePackage; inputs?: InputEvent[] }): { ok: boolean; score: number; deterministic: boolean; errors: string[] } {
  const p = input.gamePackage
  const errors: string[] = []
  const tpl = store().templates.get(p.gameTemplate)
  if (!tpl) errors.push(`Template ${p.gameTemplate} is not registered`)
  const c = p.gameConfig
  if (!c) errors.push('gameConfig is missing')
  else {
    if (![15, 20, 30].includes(c.durationSeconds)) errors.push('durationSeconds must be 15, 20 or 30')
    if (!['easy', 'medium', 'hard'].includes(c.difficulty)) errors.push('difficulty must be easy, medium or hard')
    if (!c.templateParams?.targetLabel) errors.push('templateParams.targetLabel is required')
    if (!c.cueText) errors.push('cueText is required')
  }
  const r = p.reward
  if (!r) errors.push('reward is missing')
  else if (r.type === 'voucher') {
    if (!(r.value > 0 && r.value <= 100)) errors.push('reward.value must be between 1 and 100')
    if (!(r.quantity > 0 && r.quantity <= 10_000)) errors.push('reward.quantity must be between 1 and 10000')
    if (!(r.minScoreToWin >= 0 && r.minScoreToWin <= 100)) errors.push('reward.minScoreToWin must be 0-100')
    if (r.maxSubsidy < r.value * r.quantity) errors.push('reward.maxSubsidy must cover value * quantity')
  }
  const replay = getReplay(p.gameTemplate)
  let score = 100
  if (replay && input.inputs) {
    try {
      score = Math.round(replay({ seed: 1, pkg: p, inputs: input.inputs, durationMs: (c?.durationSeconds ?? 20) * 1000 }).score)
    } catch (e) {
      errors.push(`replay failed: ${(e as Error).message}`)
      score = 0
    }
  }
  return { ok: errors.length === 0, score, deterministic: Boolean(replay && tpl?.deterministic), errors }
}

/** Full /api/play + /api/complete round trip without a browser. */
export async function simulatePlay(input: { packageId: string; inputs: InputEvent[]; claimedScore?: number; buyerId?: string }): Promise<CompleteResponse> {
  const session = issuePlay(input.packageId)
  const lastT = input.inputs.length ? input.inputs[input.inputs.length - 1].t : 0
  return complete({
    playId: session.playId,
    ended: {
      outcome: 'completed', score: input.claimedScore ?? 100, metrics: {}, inputs: input.inputs,
      durationMs: Math.max(lastT, 5000),
    },
  }, input.buyerId ?? newId('sim'))
}

export function getPlayStats(input: { packageId: string }): { plays: number; wins: number; avgScore: number; vouchersLeft: number } {
  const st = store()
  const entry = st.packages.get(input.packageId)
  const verdicts = [...st.plays.values()].filter((p) => p.session.packageId === input.packageId && p.verdict).map((p) => p.verdict!)
  const scored = verdicts.filter((v) => v.verifiedOutcome !== 'rejected')
  return {
    plays: entry?.plays ?? verdicts.length,
    wins: verdicts.filter((v) => v.verifiedOutcome === 'win').length,
    avgScore: scored.length ? Math.round(scored.reduce((a, v) => a + v.verifiedScore, 0) / scored.length) : 0,
    vouchersLeft: st.budgets.get(input.packageId)?.remaining ?? 0,
  }
}

// ---------- Generation jobs (GamePlan -> game). Logic lives in ../jobs.ts; these are the game MCP entry points. ----------

/** Long-poll queued GenerationJobs and claim them for the external engine. Marks the game engine connected. */
export async function waitForGamePlan(input: { since?: number; timeoutMs?: number }): Promise<{ jobs: GenerationJob[]; cursor: number }> {
  return waitForPlanJobs({ since: input.since, timeoutMs: input.timeoutMs, by: 'mcp' })
}

/** Everything an engine needs to build a job: the job, its plan, the featured product(s) and the template. */
export function getGamePlan(input: { jobId: string }) {
  const { gamePackage, ...job } = getJob(input.jobId) as StoredJob
  const st = store()
  return {
    job,
    plan: job.plan,
    products: job.plan.productIds.map((id) => st.products.get(id)).filter(Boolean),
    template: st.templates.get(job.plan.templateId) ?? null,
    gamePackage: gamePackage ?? null,
  }
}

export function updateGameBuildProgress(input: { jobId: string; stage: BuildStage; pct: number; message?: string }) {
  store().engineSeen.game = Date.now()
  return updateBuildProgress(input)
}

/** Register the generated game for a job: optional new module version + the GamePackage (built from the plan unless given). */
export async function registerGeneratedGame(input: { jobId: string } & RegisterGameInput) {
  store().engineSeen.game = Date.now()
  const r = await registerGame(input.jobId, { kind: input.kind, pg: input.pg, moduleUrl: input.moduleUrl, gamePackage: input.gamePackage, meta: input.meta })
  const check = validatePackage({ gamePackage: r.gamePackage })
  return { ...r, validation: check }
}

/** Finish a job: ready, preview mounted in the seller studio, game_ready sent to the chat engine. */
export function setJobGamePreview(input: { jobId: string; previewUrl?: string }) {
  return setJobPreview(input.jobId, input.previewUrl)
}

export function reportGamePlanIssues(input: { jobId: string; issues: PlanIssue[] }) {
  return reportPlanIssues(input)
}

export function failGameGeneration(input: { jobId: string; reason: string }) {
  return failGeneration(input)
}

/** Load a module's replay() for server-side score checks. slugAtVersion: "perfect-fill@0.2.0" (template = part before @). */
export async function registerReplayModule(input: { slugAtVersion: string; moduleUrl?: string }): Promise<{ ok: boolean; templateId: GameTemplate; version: string; moduleUrl: string; replay: boolean }> {
  const [slug, version = ''] = input.slugAtVersion.split('@')
  if (!(TEMPLATE_IDS as readonly string[]).includes(slug)) throw new ToolError(`Unknown template ${slug}; expected one of ${TEMPLATE_IDS.join(', ')}`)
  const templateId = slug as GameTemplate
  const moduleUrl = input.moduleUrl ?? `/games/${input.slugAtVersion}.js`
  const replay = await loadReplay(templateId, moduleUrl)
  if (!replay) throw new ToolError(`${moduleUrl} has no replay() export or is not a /games/*.js file`)
  const tpl = store().templates.get(templateId)
  if (tpl && tpl.moduleUrl === moduleUrl && !tpl.deterministic) store().templates.set(templateId, { ...tpl, deterministic: true })
  store().engineSeen.game = Date.now()
  return { ok: true, templateId, version, moduleUrl, replay }
}

export function getPlayEvents(input: { packageId?: string; templateId?: string; since?: number; limit?: number }) {
  return analyticsPlayEvents(input)
}

export function getResults(input: { packageId?: string; templateId?: string }) {
  return analyticsResults(input)
}
