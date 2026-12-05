// Built-in game engine. Fulfils queued GenerationJobs in-process when no external game engine is building them, using
// the same jobs.ts functions an MCP engine reaches through /api/mcp/game (claim, progress, register_game, set_preview).
//
// Hand-off rule: after an 800 ms grace, the mock claims a still-queued job unless an external engine is connected
// (engineConnected('game')) AND has long-polled wait_for_game_plan within ENGINE_FRESH_MS. The second condition stops
// jobs hanging forever when the connected engine only watches live plays (wait_for_game_events) and never claims plans.
// While deferring it re-checks every second, so a job is picked up once the external engine goes quiet.
import type { GenerationJob } from '../../contracts/game-plan'
import {
  claimJob, failGeneration, getJob, lastPlanPollAt, onJobQueued, registerGame, reportPlanIssues, setJobPreview,
  updateBuildProgress,
} from '../jobs'
import { ENGINE_FRESH_MS, engineConnected, store } from '../store'
import { ensurePlayablesBridge } from './playables-bridge'
import { configuredGameEngine } from './select'

const GRACE_MS = 800
const RECHECK_MS = 1000
const STEP_MS = 750

const g = globalThis as unknown as { __pcMockGame?: { unsubscribe: () => void; pending: Set<string> } }
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

function externalEngineBuilding() {
  return engineConnected('game') && Date.now() - lastPlanPollAt() < ENGINE_FRESH_MS
}

/** Idempotent: subscribes once per process (globalThis flag) and picks up jobs already waiting in the queue.
 *  GAME_ENGINE=playables: starts the playables bridge instead; the mock never claims jobs then (no silent fallback). */
export function ensureMockGameEngine() {
  if (configuredGameEngine() === 'playables') { ensurePlayablesBridge(); return }
  if (g.__pcMockGame) return
  const pending = new Set<string>()
  const unsubscribe = onJobQueued((job) => schedule(job.jobId))
  g.__pcMockGame = { unsubscribe, pending }
  for (const j of store().jobs.values()) if (j.status === 'queued') schedule(j.jobId)
}

function schedule(jobId: string, recheck = false) {
  const pending = g.__pcMockGame?.pending
  if (!pending || (!recheck && pending.has(jobId))) return
  pending.add(jobId)
  setTimeout(() => {
    const job = store().jobs.get(jobId)
    if (!job || job.status !== 'queued' || configuredGameEngine() === 'playables') { pending.delete(jobId); return }
    if (externalEngineBuilding()) { schedule(jobId, true); return }
    pending.delete(jobId)
    const claimed = claimJob(jobId, 'mock')
    if (claimed) build(claimed).catch((e: unknown) => {
      try { failGeneration({ jobId, reason: (e as Error).message }) } catch { /* job already finished */ }
    })
  }, recheck ? RECHECK_MS : GRACE_MS)
}

/** True while the job is still ours to drive (not superseded / failed / taken over). */
function stillOurs(jobId: string) {
  try {
    const j = getJob(jobId)
    return j.status === 'building' && j.claimedBy === 'mock'
  } catch { return false }
}

async function build(job: GenerationJob) {
  const { jobId, plan } = job
  const tpl = store().templates.get(plan.templateId)
  updateBuildProgress({ jobId, stage: 'planning', pct: 15, message: `Planning ${plan.copy.title}` })
  await sleep(STEP_MS)
  if (!stillOurs(jobId)) return

  if (plan.mechanicParams.forceIssue === true) {
    reportPlanIssues({
      jobId,
      issues: [{
        field: 'mechanicParams.targetLabel', severity: 'error',
        message: `The ${plan.templateId} template cannot show the target "${String(plan.mechanicParams.targetLabel)}" clearly`,
        suggestion: '500ml',
      }],
    })
    return
  }

  updateBuildProgress({ jobId, stage: 'generating', pct: 45, message: 'Generating gameplay and copy' })
  await sleep(STEP_MS)
  if (!stillOurs(jobId)) return
  updateBuildProgress({ jobId, stage: 'testing', pct: 80, message: 'Testing simulated plays' })
  await sleep(STEP_MS)
  if (!stillOurs(jobId)) return
  updateBuildProgress({ jobId, stage: 'packaging', pct: 95, message: 'Packaging your game' })
  await sleep(STEP_MS)
  if (!stillOurs(jobId)) return

  // Reuse whatever module is registered for the template (built-in mock or the perfect-fill reference module).
  await registerGame(jobId, { meta: { slug: plan.templateId, version: tpl?.version ?? '0.1.0-mock' } })
  if (!stillOurs(jobId)) return
  setJobPreview(jobId)
}
