// GamePlan validation + generation job queue. Shared by the chat MCP (draft/submit plan) and the game MCP
// (claim jobs, progress, register, preview, issues). OWNER: game worktree. Signatures are the contract between
// the chat and game worktrees: keep them; add more as needed.
//
// Persistence note: store() maps may be backed by SQLite, so a value read with .get() is a copy. Every mutation here
// writes the object back with .set().
import {
  GAME_PLAN_VERSION, gamePlanSchema,
  type BuildStage, type GamePlan, type GenerationJob, type PlanIssue,
} from '../contracts/game-plan'
import type { ProgressCard } from '../contracts/chat-cards'
import type { GamePackage, GameTemplate } from '../contracts/harness-types'
import { templates as TEMPLATE_IDS } from '../contracts/harness-types'
import type { TemplateDescriptor } from '../contracts/game-context'
import { buildGamePackage, TEMPLATE_META } from './fixtures'
import { getProductContext } from './seller-context'
import { defaultMaxScore, PG_ROUND_SECONDS, PG_SDK_URL, pgProductFrom, pgTemplateParams, type PgGame, type PgProduct } from '../game/pg'
import { emit, pushAction, pushGameEvent } from './bus'
import { newId, store } from './store'

export class JobError extends Error {}

/** A job as kept in store().jobs: the GenerationJob plus the built package once register_game ran. */
export interface StoredJob extends GenerationJob { gamePackage?: GamePackage }

export type StoredPlan = GamePlan & { planId: string }

/** Upper bound on value * quantity for one campaign (product currency units). */
export const MAX_REWARD_BUDGET = 10_000

// ---------- validation ----------

const REQUIRED_FIELDS = [
  'v', 'sessionId', 'productIds', 'intent', 'intent.goal', 'templateId', 'mechanicParams', 'mechanicParams.targetLabel',
  'difficulty', 'durationSeconds', 'reward', 'copy', 'copy.title', 'copy.cueText',
] as const

function at(obj: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), obj)
}
const absent = (v: unknown) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '')
  || (Array.isArray(v) && v.length === 0)

/** Zod-parse + business rules (template registered, product exists in session, reward within limits). */
export function validatePlan(input: unknown): { ok: boolean; plan?: GamePlan; issues: PlanIssue[]; missing: string[] } {
  const missing = REQUIRED_FIELDS.filter((f) => absent(at(input, f)))
  const issues: PlanIssue[] = []
  const add = (field: string, message: string, suggestion?: unknown, severity: PlanIssue['severity'] = 'error') => {
    if (!issues.some((i) => i.field === field && i.message === message)) issues.push({ field, message, severity, ...(suggestion !== undefined ? { suggestion } : {}) })
  }
  const st = store()
  const registered = [...st.templates.keys()]

  // Rules that give a better message (and a suggestion) than the zod default.
  const v = at(input, 'v')
  if (v !== undefined && v !== GAME_PLAN_VERSION) add('v', `Unsupported plan version ${String(v)}; expected ${GAME_PLAN_VERSION}`, GAME_PLAN_VERSION)
  const dur = at(input, 'durationSeconds')
  if (dur !== undefined && dur !== 15 && dur !== 20 && dur !== 30) add('durationSeconds', 'durationSeconds must be 15, 20 or 30', 20)

  const parsed = gamePlanSchema.safeParse(input)
  if (!parsed.success) {
    for (const zi of parsed.error.issues) {
      const field = zi.path.map(String).join('.') || '(root)'
      if (missing.includes(field as (typeof missing)[number])) continue // reported in `missing`
      if (field === 'v' || field === 'durationSeconds') continue        // reported above
      const suggestion = field === 'reward.value' ? 100 : field === 'difficulty' ? 'medium' : undefined
      add(field, zi.message, suggestion)
    }
  }
  for (const f of missing) add(f, `${f} is required`)

  const plan = parsed.success ? parsed.data : undefined
  if (plan) {
    if (!st.templates.has(plan.templateId)) add('templateId', `Template ${plan.templateId} is not registered`, registered[0])
    plan.productIds.forEach((id, i) => { if (!st.products.has(id)) add(`productIds.${i}`, `Unknown product ${id}`) })
    const target = plan.mechanicParams.targetLabel
    if (typeof target !== 'string' || !target.trim()) add('mechanicParams.targetLabel', 'mechanicParams.targetLabel must be a non-empty string')
    if (plan.reward.type === 'voucher') {
      const r = plan.reward
      if (r.value > 100) add('reward.value', 'Voucher value must be at most 100', 100)
      const total = r.value * r.quantity
      if (total > MAX_REWARD_BUDGET) {
        add('reward.quantity', `Total voucher budget ${total} exceeds ${MAX_REWARD_BUDGET}`, Math.max(1, Math.floor(MAX_REWARD_BUDGET / r.value)))
      }
      if (r.perBuyerCap > r.quantity) add('reward.perBuyerCap', 'perBuyerCap cannot exceed quantity', Math.min(r.quantity, 1))
    }
  }
  const ok = Boolean(plan) && missing.length === 0 && !issues.some((i) => i.severity === 'error')
  return { ok, plan: ok ? plan : undefined, issues, missing: [...missing] }
}

/** Validate and store as a draft (assigns planId). Does not enqueue. */
export function draftPlan(input: unknown): { ok: boolean; plan?: GamePlan & { planId: string }; issues: PlanIssue[]; missing: string[] } {
  const r = validatePlan(input)
  if (!r.ok || !r.plan) return { ok: false, issues: r.issues, missing: r.missing }
  const plan: StoredPlan = { ...r.plan, planId: r.plan.planId ?? newId('plan') }
  store().plans.set(plan.planId, plan)
  return { ok: true, plan, issues: r.issues, missing: [] }
}

// ---------- queue plumbing (globalThis so it survives hot reload) ----------

type Waiter = () => void
const g = globalThis as unknown as {
  __pcJobWaiters?: Set<Waiter>
  __pcJobHooks?: Set<(job: GenerationJob) => void>
  __pcPlanPollAt?: number
}
const waiters = () => (g.__pcJobWaiters ??= new Set())
const hooks = () => (g.__pcJobHooks ??= new Set())
function wake() { const ws = [...waiters()]; waiters().clear(); ws.forEach((w) => w()) }

/** In-process engines subscribe to newly queued jobs. Returns unsubscribe. */
export function onJobQueued(fn: (job: GenerationJob) => void): () => void {
  hooks().add(fn)
  return () => { hooks().delete(fn) }
}

/** Last time an external engine long-polled wait_for_game_plan (ms epoch, 0 = never). */
export function lastPlanPollAt() { return g.__pcPlanPollAt ?? 0 }

// ---------- jobs ----------

function cardStatus(job: GenerationJob): NonNullable<ProgressCard['status']> {
  if (job.status === 'ready') return 'ready'
  if (job.status === 'failed') return 'failed'
  if (job.status === 'needs_changes') return 'needs_changes'
  return 'running'
}

/** (Re-)emit the build-progress card. Same cardId every time, so the UI replaces it in place. */
function emitProgressCard(job: GenerationJob) {
  const card: ProgressCard = {
    cardId: job.progressCardId,
    kind: 'progress',
    title: job.plan.copy?.title ? `Building "${job.plan.copy.title}"` : 'Building your game',
    body: job.message,
    required: false,
    steps: [],
    jobId: job.jobId,
    stage: job.stage,
    pct: job.pct,
    message: job.message,
    status: cardStatus(job),
  }
  emit(job.sessionId, { type: 'card', card })
}

function saveJob(job: StoredJob) {
  job.updatedAt = Date.now()
  store().jobs.set(job.jobId, job)
  return job
}

/** Validate, store, enqueue a GenerationJob, emit the build-progress card in the seller chat.
 *  replacesJobId: resubmission after plan issues (old job -> superseded, same progress card reused). */
export function submitPlan(input: unknown, opts?: { replacesJobId?: string }):
  | { ok: true; jobId: string; planId: string; progressCardId: string }
  | { ok: false; issues: PlanIssue[]; missing: string[] } {
  const r = validatePlan(input)
  if (!r.ok || !r.plan) return { ok: false, issues: r.issues, missing: r.missing }
  const st = store()
  const plan: StoredPlan = { ...r.plan, planId: r.plan.planId ?? newId('plan') }
  st.plans.set(plan.planId, plan)

  const jobId = newId('job')
  let progressCardId = `build_${jobId}`
  if (opts?.replacesJobId) {
    const old = st.jobs.get(opts.replacesJobId) as StoredJob | undefined
    if (!old) throw new JobError(`Unknown replacesJobId ${opts.replacesJobId}`)
    progressCardId = old.progressCardId
    saveJob({ ...old, status: 'superseded', message: `Superseded by ${jobId}` })
  }
  const now = Date.now()
  const job: StoredJob = {
    jobId, planId: plan.planId, sessionId: plan.sessionId, plan, status: 'queued', stage: 'queued', pct: 0,
    message: 'Queued for the game engine', progressCardId, issues: [], createdAt: now, updatedAt: now,
  }
  st.jobs.set(jobId, job)
  emitProgressCard(job)
  wake()
  for (const fn of hooks()) {
    try { fn(job) } catch (e) { console.warn(`[jobs] onJobQueued hook failed: ${(e as Error).message}`) }
  }
  return { ok: true, jobId, planId: plan.planId, progressCardId }
}

export function getJob(jobId: string): GenerationJob {
  const job = store().jobs.get(jobId)
  if (!job) throw new JobError(`Unknown jobId ${jobId}`)
  return job
}
export function getPlan(planId: string): GamePlan & { planId: string } {
  const plan = store().plans.get(planId)
  if (!plan) throw new JobError(`Unknown planId ${planId}`)
  return plan
}

/** The GamePackage built for a job by register_game (for the chat engine's publish_game(jobId)). */
export function getJobPackage(jobId: string): GamePackage {
  const job = getJob(jobId) as StoredJob
  if (!job.gamePackage) throw new JobError(`Job ${jobId} has no game yet (status ${job.status})`)
  return job.gamePackage
}

/** Claim one queued job for `by`. Returns the claimed job, or null if it is no longer queued. */
export function claimJob(jobId: string, by: 'mock' | 'mcp'): GenerationJob | null {
  const job = store().jobs.get(jobId) as StoredJob | undefined
  if (!job || job.status !== 'queued') return null
  return saveJob({ ...job, status: 'building', claimedBy: by, message: by === 'mock' ? 'Built-in engine picked up the plan' : 'Game engine picked up the plan' })
}

const queuedJobs = () => [...store().jobs.values()].filter((j) => j.status === 'queued').sort((a, b) => a.createdAt - b.createdAt)

/** Long-poll queued jobs; claims them for `by`.
 *  Every queued job is returned (claiming removes it from the queue), so `since` never hides a job; it only echoes back as
 *  a cursor floor. The cursor is the newest returned job's createdAt. */
export async function waitForPlanJobs(opts: { since?: number; timeoutMs?: number; by: 'mock' | 'mcp' }): Promise<{ jobs: GenerationJob[]; cursor: number }> {
  const mark = () => {
    if (opts.by !== 'mcp') return
    store().engineSeen.game = Date.now()
    g.__pcPlanPollAt = Date.now()
  }
  mark()
  const deadline = Date.now() + Math.max(0, Math.min(opts.timeoutMs ?? 20_000, 25_000))
  let claimed: GenerationJob[] = []
  for (;;) {
    claimed = queuedJobs().map((j) => claimJob(j.jobId, opts.by)).filter((j): j is GenerationJob => Boolean(j))
    if (claimed.length || Date.now() >= deadline) break
    await new Promise<void>((resolve) => {
      const done = () => { clearTimeout(t); waiters().delete(done); resolve() }
      const t = setTimeout(done, Math.max(0, deadline - Date.now()))
      waiters().add(done)
    })
    mark()
  }
  mark()
  claimed.forEach((j) => { if (j.status === 'building') emitProgressCard(j) })
  const cursor = claimed.length ? Math.max(...claimed.map((j) => j.createdAt)) : Math.max(opts.since ?? 0, 0)
  return { jobs: claimed, cursor }
}

const ACTIVE = new Set<GenerationJob['status']>(['queued', 'building'])
function activeJob(jobId: string): StoredJob {
  const job = getJob(jobId) as StoredJob
  if (!ACTIVE.has(job.status)) throw new JobError(`Job ${jobId} is ${job.status}; it cannot change any more`)
  return job
}

export function updateBuildProgress(input: { jobId: string; stage: BuildStage; pct: number; message?: string }): { ok: true } {
  const prev = activeJob(input.jobId)
  const pct = Math.max(0, Math.min(100, Math.round(Number.isFinite(input.pct) ? input.pct : 0)))
  const job = saveJob({
    ...prev, status: 'building', claimedBy: prev.claimedBy ?? 'mcp', stage: input.stage, pct,
    message: input.message ?? prev.message,
  })
  emitProgressCard(job)
  pushAction(job.sessionId, { type: 'engine', event: { kind: 'build_progress', jobId: job.jobId, stage: job.stage, pct, message: input.message } })
  return { ok: true }
}

export function reportPlanIssues(input: { jobId: string; issues: PlanIssue[] }): { ok: true } {
  const prev = activeJob(input.jobId)
  if (!input.issues.length) throw new JobError('issues must not be empty')
  const issues = input.issues.map((i) => ({ ...i, severity: i.severity ?? 'error' }))
  const job = saveJob({
    ...prev, status: 'needs_changes', issues,
    message: `Plan needs changes: ${issues.map((i) => `${i.field}: ${i.message}`).join('; ')}`.slice(0, 300),
  })
  emitProgressCard(job)
  pushAction(job.sessionId, { type: 'engine', event: { kind: 'plan_issues', jobId: job.jobId, planId: job.planId, issues } })
  return { ok: true }
}

export function failGeneration(input: { jobId: string; reason: string }): { ok: true } {
  const prev = activeJob(input.jobId)
  const job = saveJob({ ...prev, status: 'failed', error: input.reason, message: `Generation failed: ${input.reason}` })
  emitProgressCard(job)
  pushAction(job.sessionId, { type: 'engine', event: { kind: 'generation_failed', jobId: job.jobId, planId: job.planId, reason: input.reason } })
  return { ok: true }
}

// ---------- generated game registration ----------

export interface RegisterGameInput {
  /** 'module' (default): an ESM GameModule template. 'pg': a Playables (PG SDK) game script, see `pg`. */
  kind?: 'module' | 'pg'
  moduleUrl?: string
  gamePackage?: GamePackage
  meta: { slug: string; version: string; target?: string }
  /** kind 'pg': the game script (served under /playables/) and its meta.json fields. The package is built from the plan;
   *  templateParams get runtime 'pg' + pg* keys (lib/game/pg.ts). target: meta.target ?? plan.target (raw points). */
  pg?: {
    slug: string
    scriptUrl: string
    sdkUrl?: string
    meta: { title?: string; howTo?: string; target?: number; maxScore?: number; mechanic?: string; music?: string }
    product?: PgProduct
  }
}

/** Same rule as public/playables/host.html: vendored /playables/... or generated /api/play/pg/... scripts, same origin. */
const PG_PATH = /^\/(playables|api\/play\/pg)\/[\w\-./]+\.js$/

const isTemplateId = (s: string): s is GameTemplate => (TEMPLATE_IDS as readonly string[]).includes(s)

/** Build the GamePackage for a job from its plan (or take the engine's package), optionally registering a new module
 *  version first. Stores the package on the job (job.gamePackage) and sets job.game. Does not change the job status. */
export async function registerGame(jobId: string, input: RegisterGameInput): Promise<{ ok: true; packageId: string; gamePackage: GamePackage; replay?: boolean }> {
  const job = activeJob(jobId)
  const plan = job.plan
  const st = store()
  if (input.kind === 'pg' || input.pg) return registerPgGame(job, input)
  const templateId = isTemplateId(input.meta.slug) ? input.meta.slug : plan.templateId
  if (!isTemplateId(templateId)) throw new JobError(`Unknown template ${templateId}; expected one of ${TEMPLATE_IDS.join(', ')}`)

  let replay: boolean | undefined
  if (input.moduleUrl) {
    const existing = st.templates.get(templateId)
    const descriptor: TemplateDescriptor = {
      id: templateId, version: input.meta.version,
      mechanic: existing?.mechanic || TEMPLATE_META[templateId]?.mechanic || templateId,
      inputs: ['tap'], scoring: '0-100 score from the module replay()', deterministic: existing?.deterministic ?? false,
    }
    // Lazy import: tools/game.ts imports this module.
    const { registerTemplate } = await import('./tools/game')
    replay = (await registerTemplate({ descriptor, moduleUrl: input.moduleUrl })).replay
  }
  const tpl = st.templates.get(templateId)
  if (!tpl) throw new JobError(`Template ${templateId} is not registered; pass moduleUrl or register_template first`)

  const target = input.meta.target ?? String(plan.mechanicParams.targetLabel ?? '')
  let pkg: GamePackage
  if (input.gamePackage) {
    pkg = { ...input.gamePackage, gameTemplate: templateId }
  } else {
    pkg = planPackage(plan, templateId, target)
  }
  pkg = { ...pkg, id: newId('pkg'), status: 'validated', approvedBySeller: false }

  const moduleUrl = input.moduleUrl ?? tpl.moduleUrl ?? undefined
  saveJob({
    ...job, gamePackage: pkg,
    game: { moduleUrl, slug: input.meta.slug, version: input.meta.version, target: target || undefined, packageId: pkg.id },
  })
  return { ok: true, packageId: pkg.id, gamePackage: pkg, ...(replay !== undefined ? { replay } : {}) }
}

/** Package for a job built from its plan (shared by template and pg games). */
function planPackage(plan: GamePlan, templateId: GameTemplate, target: string): GamePackage {
  const product = store().products.get(plan.productIds[0])
  if (!product) throw new JobError(`Unknown product ${plan.productIds[0]}`)
  const r = plan.reward
  const pkg = buildGamePackage({
    product, template: templateId, sellerGoal: plan.intent.goal, durationSeconds: plan.durationSeconds, difficulty: plan.difficulty,
    reward: r.type === 'voucher' ? { type: 'voucher', value: r.value, quantity: r.quantity, minScoreToWin: r.minScoreToWin } : { type: 'none' },
    highlight: plan.intent.productHighlight, targetLabel: target || undefined,
  })
  const { forceIssue: _forceIssue, ...params } = plan.mechanicParams
  void _forceIssue
  pkg.gameConfig = {
    ...pkg.gameConfig,
    cueText: plan.copy.cueText,
    theme: { accentColor: plan.brand?.accentColor ?? pkg.gameConfig.theme.accentColor, mood: plan.brand?.mood ?? pkg.gameConfig.theme.mood },
    templateParams: { ...pkg.gameConfig.templateParams, ...params, targetLabel: target || pkg.gameConfig.templateParams.targetLabel },
  }
  pkg.editablePrompt = `${plan.copy.title}: ${plan.copy.cueText}`
  return pkg
}

/** register_game kind 'pg': a Playables game script. No module/template registration and no replay; /api/complete
 *  verifies pg plays with score + timing caps (play.ts). gameTemplate keeps the plan's template (else 'cap-toss'). */
async function registerPgGame(job: StoredJob, input: RegisterGameInput): Promise<{ ok: true; packageId: string; gamePackage: GamePackage }> {
  const pg = input.pg
  if (!pg) throw new JobError("kind 'pg' needs pg: { slug, scriptUrl, meta }")
  if (!/^[\w-]{1,80}$/.test(pg.slug)) throw new JobError(`Bad pg slug ${pg.slug}`)
  const sdkUrl = pg.sdkUrl ?? PG_SDK_URL
  for (const u of [pg.scriptUrl, sdkUrl]) if (!PG_PATH.test(u) || u.includes('..')) throw new JobError(`pg script ${u} must be a same-origin .js path under /playables/ or /api/play/pg/`)
  const plan = job.plan
  const target = Math.round(Number(pg.meta.target ?? plan.target))
  if (!(target > 0)) throw new JobError('pg game needs meta.target (or plan.target) > 0')
  const maxScore = Math.round(Number(pg.meta.maxScore ?? defaultMaxScore(target)))
  if (!(maxScore > target)) throw new JobError(`pg maxScore ${maxScore} must be above target ${target}`)
  const templateId: GameTemplate = isTemplateId(plan.templateId) ? plan.templateId : 'cap-toss'
  const product = pg.product ?? pgProductFrom(getProductContext(plan.productIds[0]))
  const game: PgGame = { slug: pg.slug, scriptUrl: pg.scriptUrl, sdkUrl, target, maxScore, product }
  let pkg = planPackage(plan, templateId, `${target} pts`)
  pkg.gameConfig = {
    ...pkg.gameConfig,
    cueText: (pg.meta.howTo || plan.copy.cueText).slice(0, 120),
    templateParams: { ...pkg.gameConfig.templateParams, ...pgTemplateParams(game) },
  }
  pkg.editablePrompt = `${pg.meta.title ?? plan.copy.title}: ${pkg.gameConfig.cueText}`
  pkg.rationale = `Playables game "${pg.meta.title ?? pg.slug}"${pg.meta.mechanic ? ` (${pg.meta.mechanic})` : ''}: beat ${target} points in ${PG_ROUND_SECONDS}s to win.`
  pkg.acceptanceChecks = [`Round lasts ${PG_ROUND_SECONDS}s (PG SDK)`, `Cue shows "${pkg.gameConfig.cueText}"`,
    pkg.reward.type === 'voucher' ? `${target}+ points wins ${pkg.reward.displayLabel}` : 'No reward attached']
  pkg = { ...pkg, id: newId('pkg'), status: 'validated', approvedBySeller: false }
  saveJob({
    ...job, gamePackage: pkg,
    game: { moduleUrl: pg.scriptUrl, slug: pg.slug, version: input.meta.version, target: String(target), packageId: pkg.id },
  })
  return { ok: true, packageId: pkg.id, gamePackage: pkg }
}

/** Finish a job: ready + 100%, mount the preview in the seller studio, tell the chat engine (game_ready). */
export function setJobPreview(jobId: string, previewUrl?: string): { ok: true; packageId: string; previewUrl?: string } {
  const prev = activeJob(jobId)
  if (!prev.gamePackage || !prev.game) throw new JobError(`Job ${jobId} has no game yet: call register_game first`)
  const job = saveJob({ ...prev, status: 'ready', stage: 'ready', pct: 100, previewUrl, message: 'Your game is ready to try' })
  const pkg = job.gamePackage!
  emitProgressCard(job)
  const st = store()
  const s = st.sessions.get(job.sessionId)
  if (s) st.sessions.set(s.sessionId, { ...s, phase: 'preview' })
  emit(job.sessionId, { type: 'preview', gamePackage: pkg })
  pushGameEvent({ playId: '', packageId: pkg.id, type: 'preview', data: { sessionId: job.sessionId, jobId, templateParams: pkg.gameConfig.templateParams } })
  pushAction(job.sessionId, { type: 'engine', event: { kind: 'game_ready', jobId, planId: job.planId, packageId: pkg.id, previewUrl } })
  return { ok: true, packageId: pkg.id, previewUrl }
}
