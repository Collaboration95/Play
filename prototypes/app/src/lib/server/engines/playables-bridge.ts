// In-process bridge to Guru's Playables server (origin/feat/playables@ad2a683 playables/server.js), active when
// GAME_ENGINE=playables. It fulfils queued GenerationJobs with the same jobs.ts calls an MCP game engine makes:
//   claim -> GET {PLAYABLES_URL}/api/health -> POST /api/generate {productId, prompt, product} -> poll GET /api/jobs/:id
//   (each new step -> update_build_progress) -> fetch the draft game.js -> register_game(kind 'pg') -> set_preview(jobId).
// A plan with mechanicParams.pgSlug naming a vendored hand-made game (public/playables/games/<slug>) skips generation.
// No silent fallback: if the server is unreachable when a job arrives the job fails with
// "Game engine unreachable at <PLAYABLES_URL>"; generation errors -> fail_generation, a rejected prompt -> report_plan_issues.
//
// Mismatch handled here: his /api/generate only accepts a productId from HIS data/products.json. We send the closest
// catalogue product by word overlap (else his first product) plus our product in his shape as `product` (ignored by
// ad2a683; used as soon as his server prefers body.product). In-game, pg.js draws OUR product (PG_PRODUCT from the package).
// Generated scripts are copied out of his drafts into <data dir>/playables/<file>.js and served by GET /api/play/pg/<file>.js,
// so buyers never load anything from PLAYABLES_URL.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { GenerationJob, PlanIssue } from '../../contracts/game-plan'
import type { PgTemplateInfo } from '../../contracts/buyer'
import {
  claimJob, failGeneration, getJob, onJobQueued, registerGame, reportPlanIssues, setJobPreview, updateBuildProgress,
} from '../jobs'
import { store } from '../store'
import { getProductContext } from '../seller-context'
import { databasePath } from '../db/connection'
import { configuredGameEngine, playablesReachable, playablesUrl } from './select'
import { PG_SDK_URL, PG_TEMPLATE_PREFIX, pgHostUrl, pgProductFrom, defaultMaxScore, type PgProduct } from '../../game/pg'
import type { BuildStage } from '../../contracts/game-plan'

export const PLAYABLES_SOURCE = 'feat/playables@ad2a683'
const POLL_MS = 1_000
const TIMEOUT_MS = Number(process.env.PLAYABLES_TIMEOUT_MS) || 5 * 60_000
const BUSY_RETRIES = 10   // his server answers 429 while two games are building

const g = globalThis as unknown as {
  __pcPlayables?: { unsubscribe: () => void; active: Set<string> }
  __pcPgCatalogue?: { at: number; items: HisProduct[] }
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** His products.json entry. */
interface HisProduct extends PgProduct { id: string }
/** His GET /api/jobs/:id. */
interface HisJob {
  id: string
  status: 'running' | 'done' | 'error'
  steps: { kind: 'step' | 'progress' | 'done' | 'error'; stage?: string; text?: string; ok?: boolean; at: number }[]
  draftId: string | null
  meta?: HisMeta
}
interface HisMeta {
  slug?: string; productId?: string; title?: string; howTo?: string; mechanic?: string; target?: number; maxScore?: number
  music?: string; fallback?: boolean
}

// ---------- vendored hand-made games (public/playables/games/<slug>/meta.json) ----------

let vendored: (PgTemplateInfo & { meta: HisMeta })[] | undefined
function vendoredGames() {
  if (vendored) return vendored
  const dir = join(process.cwd(), 'public', 'playables', 'games')
  const out: (PgTemplateInfo & { meta: HisMeta })[] = []
  for (const slug of existsSync(dir) ? readdirSync(dir) : []) {
    try {
      const meta = JSON.parse(readFileSync(join(dir, slug, 'meta.json'), 'utf8')) as HisMeta & { hidden?: boolean; order?: number }
      if (meta.hidden || !existsSync(join(dir, slug, 'game.js')) || !(Number(meta.target) > 0)) continue
      out.push({
        id: `${PG_TEMPLATE_PREFIX}${slug}`, version: PLAYABLES_SOURCE, mechanic: meta.howTo ?? meta.mechanic ?? slug,
        moduleUrl: null, deterministic: false, source: 'playables', meta,
        pg: {
          slug, title: meta.title ?? slug, howTo: meta.howTo, mechanic: meta.mechanic, music: meta.music, target: Number(meta.target),
          productId: meta.productId, scriptUrl: `/playables/games/${slug}/game.js`,
        },
      })
    } catch (e) {
      console.warn(`[playables] skipping vendored game ${slug}: ${(e as Error).message}`)
    }
  }
  out.sort((a, b) => ((a.meta as { order?: number }).order ?? 99) - ((b.meta as { order?: number }).order ?? 99))
  return (vendored = out)
}

/** Hand-made games listed with the templates (GET /api/templates, list_templates) when GAME_ENGINE=playables. */
export function pgTemplates(): PgTemplateInfo[] {
  if (configuredGameEngine() !== 'playables') return []
  return vendoredGames().map(({ meta: _meta, ...t }) => { void _meta; return t })
}

// ---------- generated scripts ----------

export const pgScriptsDir = () => join(dirname(databasePath()), 'playables')

/** Body of a generated script for GET /api/play/pg/<file>.js, or null. */
export function readGeneratedScript(file: string): string | null {
  if (!/^[a-z0-9-]{1,80}\.js$/.test(file)) return null
  const p = join(pgScriptsDir(), file)
  return existsSync(p) ? readFileSync(p, 'utf8') : null
}

function saveGeneratedScript(name: string, code: string): string {
  const dir = pgScriptsDir()
  mkdirSync(dir, { recursive: true })
  if (!existsSync(join(dir, '.gitignore'))) writeFileSync(join(dir, '.gitignore'), '*\n')
  const file = `${name.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70) || 'game'}.js`
  writeFileSync(join(dir, file), `// Generated by the Playables server (${PLAYABLES_SOURCE}) at ${new Date().toISOString()}\n${code}`)
  return `/api/play/pg/${file}`
}

// ---------- engine loop ----------

/** Idempotent: subscribes once per process and picks up jobs already queued. Only when GAME_ENGINE=playables. */
export function ensurePlayablesBridge() {
  if (configuredGameEngine() !== 'playables' || g.__pcPlayables) return
  const active = new Set<string>()
  const unsubscribe = onJobQueued((job) => { void handle(job.jobId) })
  g.__pcPlayables = { unsubscribe, active }
  for (const j of store().jobs.values()) if (j.status === 'queued') void handle(j.jobId)
}

function stillOurs(jobId: string) {
  try {
    const j = getJob(jobId)
    return j.status === 'building' && j.claimedBy === 'mcp' && Boolean(g.__pcPlayables?.active.has(jobId))
  } catch { return false }
}

function progress(jobId: string, stage: BuildStage, pct: number, message: string) {
  if (stillOurs(jobId)) updateBuildProgress({ jobId, stage, pct, message: message.slice(0, 200) })
}

async function handle(jobId: string) {
  const claimed = claimJob(jobId, 'mcp')
  if (!claimed) return
  const active = g.__pcPlayables!.active
  active.add(jobId)
  try {
    if (!(await playablesReachable(true))) {
      failGeneration({ jobId, reason: `Game engine unreachable at ${playablesUrl()} (PLAYABLES_URL). Start the playables server (npm start in submission/) and retry.` })
      return
    }
    await build(claimed)
  } catch (e) {
    if (stillOurs(jobId)) {
      try { failGeneration({ jobId, reason: `Playables bridge: ${(e as Error).message}`.slice(0, 300) }) } catch { /* already finished */ }
    }
  } finally {
    active.delete(jobId)
  }
}

async function http<T>(path: string, init?: RequestInit): Promise<{ status: number; body: T }> {
  const res = await fetch(`${playablesUrl()}${path}`, { ...init, cache: 'no-store', signal: AbortSignal.timeout(15_000) })
  const text = await res.text()
  let body: unknown = text
  try { body = JSON.parse(text) } catch { /* not JSON (game.js) */ }
  return { status: res.status, body: body as T }
}

async function catalogue(): Promise<HisProduct[]> {
  const c = g.__pcPgCatalogue
  if (c && Date.now() - c.at < 60_000) return c.items
  const r = await http<HisProduct[]>('/api/products')
  if (r.status !== 200 || !Array.isArray(r.body)) throw new Error(`GET /api/products answered ${r.status}`)
  g.__pcPgCatalogue = { at: Date.now(), items: r.body }
  return r.body
}

const words = (s: string) => new Set(s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3))

/** His catalogue product closest to ours (word overlap on title/blurb), else his first. */
async function closestProductId(ours: PgProduct, category: string): Promise<{ id: string; exact: boolean }> {
  const items = await catalogue()
  if (!items.length) throw new Error('The playables catalogue is empty')
  const mine = words(`${ours.title} ${ours.blurb ?? ''} ${category}`)
  let best = items[0]
  let bestScore = 0
  for (const p of items) {
    const theirs = words(`${p.title} ${p.blurb ?? ''} ${p.id}`)
    const score = [...mine].filter((w) => theirs.has(w)).length
    if (score > bestScore) { best = p; bestScore = score }
  }
  return { id: best.id, exact: bestScore > 0 }
}

function promptFor(job: GenerationJob): string {
  const p = job.plan
  const parts = [p.sellerPrompt?.trim() || p.intent.goal]
  if (p.intent.productHighlight) parts.push(`Highlight: ${p.intent.productHighlight}.`)
  if (p.mechanic) parts.push(`Preferred mechanic: ${p.mechanic}.`)
  if (p.music) parts.push(`Music mood: ${p.music}.`)
  if (p.design?.plan) parts.push(`Plan: ${p.design.plan}`)
  if (p.constraints?.length) parts.push(`Constraints: ${p.constraints.join('; ')}.`)
  return parts.join(' ').slice(0, 1900)
}

const STAGE: Record<string, { stage: BuildStage; pct: number }> = {
  design: { stage: 'planning', pct: 20 }, write: { stage: 'generating', pct: 40 }, test: { stage: 'testing', pct: 75 },
  fix: { stage: 'testing', pct: 70 }, fallback: { stage: 'testing', pct: 85 }, ready: { stage: 'packaging', pct: 95 },
}

async function build(job: GenerationJob) {
  const { jobId, plan } = job
  const product = pgProductFrom(getProductContext(plan.productIds[0]))
  const handMade = typeof plan.mechanicParams.pgSlug === 'string'
    ? vendoredGames().find((t) => t.pg.slug === plan.mechanicParams.pgSlug) : undefined
  if (typeof plan.mechanicParams.pgSlug === 'string' && !handMade) {
    reportPlanIssues({ jobId, issues: [{
      field: 'mechanicParams.pgSlug', severity: 'error', message: `No hand-made playables game "${plan.mechanicParams.pgSlug}"`,
      suggestion: vendoredGames()[0]?.pg.slug,
    }] })
    return
  }

  if (handMade) {
    progress(jobId, 'planning', 30, `Using the hand-made game "${handMade.pg.title}"`)
    progress(jobId, 'packaging', 90, 'Dressing it in your product colours')
    await finish(jobId, plan.target, handMade.meta, handMade.pg.slug, handMade.pg.scriptUrl, product, handMade.version)
    return
  }

  progress(jobId, 'planning', 5, 'Sending your idea to the playables generator')
  const base = await closestProductId(product, getProductContext(plan.productIds[0]).category)
  const body = JSON.stringify({ productId: base.id, prompt: promptFor(job), product })
  let started: { status: number; body: { id?: string; error?: string } } | undefined
  for (let i = 0; i <= BUSY_RETRIES; i++) {
    started = await http<{ id?: string; error?: string }>('/api/generate', { method: 'POST', headers: { 'content-type': 'application/json' }, body })
    if (started.status !== 429) break
    progress(jobId, 'queued', 5, 'The generator is busy with two games; waiting for a slot')
    await sleep(3_000)
    if (!stillOurs(jobId)) return
  }
  if (!started || started.status !== 200 || !started.body.id) {
    const err = started?.body?.error ?? `HTTP ${started?.status}`
    if (started?.status === 400 && /prompt/i.test(err)) {
      const issues: PlanIssue[] = [{ field: 'sellerPrompt', severity: 'error', message: `The generator rejected the prompt: ${err}` }]
      reportPlanIssues({ jobId, issues })
    } else failGeneration({ jobId, reason: `Playables /api/generate failed: ${err}` })
    return
  }
  const hisId = started.body.id
  progress(jobId, 'planning', 10, base.exact ? 'Designing the game from your listing' : 'Designing the game (closest catalogue product as the base)')

  const deadline = Date.now() + TIMEOUT_MS
  let seen = 0
  let pct = 10
  let his: HisJob | undefined
  while (Date.now() < deadline) {
    await sleep(POLL_MS)
    if (!stillOurs(jobId)) return
    const r = await http<HisJob>(`/api/jobs/${encodeURIComponent(hisId)}`)
    if (r.status !== 200) throw new Error(`GET /api/jobs/${hisId} answered ${r.status}`)
    his = r.body
    for (const step of his.steps.slice(seen)) {
      const m = STAGE[step.stage ?? ''] ?? { stage: 'generating' as BuildStage, pct }
      pct = step.kind === 'progress' ? Math.min(65, pct + 2) : Math.max(pct, m.pct)
      if (step.text) progress(jobId, m.stage, pct, step.text)
    }
    seen = his.steps.length
    if (his.status !== 'running') break
  }
  if (!his || his.status === 'running') throw new Error(`generation did not finish within ${Math.round(TIMEOUT_MS / 1000)}s`)
  if (his.status === 'error' || !his.draftId) {
    const last = [...his.steps].reverse().find((s) => s.kind === 'error' || s.ok === false)
    failGeneration({ jobId, reason: `Playables generator failed: ${last?.text ?? 'unknown error'}`.slice(0, 300) })
    return
  }
  const code = await http<string>(`/draft-src/${encodeURIComponent(his.draftId)}/game.js`)
  if (code.status !== 200 || typeof code.body !== 'string' || !code.body.includes('PG.start')) throw new Error(`draft ${his.draftId} has no game.js`)
  const meta = his.meta ?? {}
  const slug = `${meta.slug || 'game'}-${his.draftId}`.toLowerCase().replace(/[^a-z0-9-]/g, '-')
  const scriptUrl = saveGeneratedScript(slug, code.body)
  if (meta.fallback) progress(jobId, 'packaging', 96, 'The generated game failed its test, so this is a tested hand-made game')
  await finish(jobId, plan.target, meta, slug, scriptUrl, product, `${PLAYABLES_SOURCE}+draft.${his.draftId}`)
}

async function finish(jobId: string, planTarget: number | undefined, meta: HisMeta, slug: string, scriptUrl: string, product: PgProduct, version: string) {
  if (!stillOurs(jobId)) return
  const target = Math.round(Number(planTarget ?? meta.target ?? 300))
  const maxScore = Number(meta.maxScore) > target ? Number(meta.maxScore) : defaultMaxScore(target)
  await registerGame(jobId, {
    kind: 'pg', meta: { slug, version, target: `${target} pts` },
    pg: {
      slug, scriptUrl, sdkUrl: PG_SDK_URL, product,
      meta: { title: meta.title, howTo: meta.howTo, target, maxScore, mechanic: meta.mechanic, music: meta.music },
    },
  })
  if (!stillOurs(jobId)) return
  setJobPreview(jobId, pgHostUrl({ slug, scriptUrl, sdkUrl: PG_SDK_URL, target, maxScore, product }))
}
