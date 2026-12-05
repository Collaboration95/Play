// GamePlan validation + generation job queue. Shared by the chat MCP (draft/submit plan) and the game MCP
// (claim jobs, progress, register, preview, issues). OWNER: game worktree. Signatures are the contract between
// the chat and game worktrees: keep them; add more as needed.
import type { GamePlan, GenerationJob, PlanIssue, BuildStage } from '../contracts/game-plan'

class NotImplemented extends Error { constructor(fn: string) { super(`jobs.${fn} not implemented yet`) } }

/** Zod-parse + business rules (template registered, product exists in session, reward within limits). */
export function validatePlan(input: unknown): { ok: boolean; plan?: GamePlan; issues: PlanIssue[]; missing: string[] } {
  void input; throw new NotImplemented('validatePlan')
}

/** Validate and store as a draft (assigns planId). Does not enqueue. */
export function draftPlan(input: unknown): { ok: boolean; plan?: GamePlan & { planId: string }; issues: PlanIssue[]; missing: string[] } {
  void input; throw new NotImplemented('draftPlan')
}

/** Validate, store, enqueue a GenerationJob, emit the build-progress card in the seller chat.
 *  replacesJobId: resubmission after plan issues (old job -> superseded, same progress card reused). */
export function submitPlan(input: unknown, opts?: { replacesJobId?: string }):
  | { ok: true; jobId: string; planId: string; progressCardId: string }
  | { ok: false; issues: PlanIssue[]; missing: string[] } {
  void input; void opts; throw new NotImplemented('submitPlan')
}

export function getJob(jobId: string): GenerationJob { void jobId; throw new NotImplemented('getJob') }
export function getPlan(planId: string): GamePlan & { planId: string } { void planId; throw new NotImplemented('getPlan') }

/** Long-poll queued jobs; claims them for `by`. */
export async function waitForPlanJobs(opts: { since?: number; timeoutMs?: number; by: 'mock' | 'mcp' }): Promise<{ jobs: GenerationJob[]; cursor: number }> {
  void opts; throw new NotImplemented('waitForPlanJobs')
}
export function updateBuildProgress(input: { jobId: string; stage: BuildStage; pct: number; message?: string }): { ok: true } {
  void input; throw new NotImplemented('updateBuildProgress')
}
export function reportPlanIssues(input: { jobId: string; issues: PlanIssue[] }): { ok: true } {
  void input; throw new NotImplemented('reportPlanIssues')
}
export function failGeneration(input: { jobId: string; reason: string }): { ok: true } {
  void input; throw new NotImplemented('failGeneration')
}
