// GamePlan: what the chat layer (seller conversation) hands to the game layer (generation).
// Flow: chat engine gathers intent + requirements with cards -> draft_game_plan (validate) -> confirm_plan card
// -> submit_game_plan (server validates, stores, enqueues a GenerationJob) -> game engine claims the job over
// /api/mcp/game (wait_for_game_plan) -> update_build_progress -> register_game -> set_preview -> seller publishes.
// Versioned: bump GAME_PLAN_VERSION on breaking changes; the server rejects other versions.
import { z } from 'zod'

export const GAME_PLAN_VERSION = 1

export const difficultySchema = z.enum(['easy', 'medium', 'hard'])
export const durationSchema = z.union([z.literal(15), z.literal(20), z.literal(30)])

/** Mechanics and music moods of Guru's playables generator (origin/feat/playables playables/lib/generate.js). */
export const playablesMechanicSchema = z.enum(['flick', 'drag', 'tap', 'hold', 'swipe', 'catch', 'dodge', 'match', 'timing', 'follow'])
export const playablesMusicSchema = z.enum(['bouncy', 'chill', 'tense', 'silly'])

export const planRewardSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('none') }),
  z.object({
    type: z.literal('voucher'),
    value: z.number().positive().max(100).describe('Voucher value in the product currency, e.g. 5 = RM5 off.'),
    quantity: z.number().int().min(1).max(10_000).describe('Total vouchers in the budget.'),
    minScoreToWin: z.number().int().min(0).max(100),
    perBuyerCap: z.number().int().min(1).max(10).default(1),
    consolation: z.boolean().default(true).describe('Offer the RM1 consolation voucher after a miss.'),
  }),
])

export const gamePlanSchema = z.object({
  v: z.literal(GAME_PLAN_VERSION),
  planId: z.string().min(1).optional().describe('Set by the server on draft/submit. Pass it back to revise a plan.'),
  sessionId: z.string().min(1),
  productIds: z.array(z.string().min(1)).min(1).describe('First id is the featured product.'),
  intent: z.object({
    goal: z.string().min(1).describe('Seller goal in their words, e.g. "push the 500ml size".'),
    objective: z.enum(['awareness', 'conversion', 'clearance', 'engagement', 'launch']).optional(),
    audience: z.string().optional(),
    productHighlight: z.string().optional().describe('The one product fact the game teaches.'),
  }),
  templateId: z.string().min(1).describe('A registered template id (list_templates / GET /api/templates).'),
  mechanicParams: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
    .describe('Template params; must include targetLabel.'),
  difficulty: difficultySchema,
  durationSeconds: durationSchema,
  reward: planRewardSchema,
  copy: z.object({
    title: z.string().min(1).max(60),
    cueText: z.string().min(1).max(120).describe('One-line instruction shown in game.'),
    rules: z.string().max(400).optional(),
  }),
  brand: z.object({
    accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    mood: z.string().optional(),
    assetUrls: z.array(z.string()).optional(),
  }).default({}),
  constraints: z.array(z.string()).default([]).describe('Free-text constraints for the generator, e.g. "no timers under 10s".'),
  // ---- Generator hints (optional; used by Guru's playables generator, ignored by fixed templates) ----
  sellerPrompt: z.string().max(1000).optional().describe("The seller's free-text game idea, passed to the generator as-is."),
  mechanic: playablesMechanicSchema.optional(),
  music: playablesMusicSchema.optional(),
  target: z.number().int().positive().optional()
    .describe("Win threshold in the game's own score units (playables games score ~100-800); reward.minScoreToWin stays 0-100 for template games."),
  design: z.object({
    title: z.string().optional(),
    howTo: z.string().optional(),
    verb: z.string().optional(),
    benefitLink: z.string().optional(),
    scene: z.string().optional(),
    plan: z.string().optional(),
  }).optional().describe("Guru's design schema fields, carried through when known."),
})

export type GamePlan = z.infer<typeof gamePlanSchema>
export type GamePlanInput = z.input<typeof gamePlanSchema>
export type PlanReward = z.infer<typeof planRewardSchema>

/** One problem with a plan, from the server validator or the game engine (report_plan_issues). */
export const planIssueSchema = z.object({
  field: z.string().describe('Dotted path into GamePlan, e.g. "reward.value" or "mechanicParams.targetLabel".'),
  message: z.string().min(1),
  severity: z.enum(['error', 'warning']).default('error'),
  suggestion: z.unknown().optional().describe('A legal value the chat engine can offer the seller.'),
})
export type PlanIssue = z.infer<typeof planIssueSchema>

export type GenerationJobStatus = 'queued' | 'building' | 'needs_changes' | 'ready' | 'failed' | 'superseded'

export const buildStageSchema = z.enum(['queued', 'planning', 'generating', 'assets', 'testing', 'packaging', 'ready'])
export type BuildStage = z.infer<typeof buildStageSchema>

export interface GenerationJob {
  jobId: string
  planId: string
  sessionId: string
  plan: GamePlan
  status: GenerationJobStatus
  stage: BuildStage
  pct: number
  message?: string
  claimedBy?: 'mock' | 'mcp'
  progressCardId: string           // the build-progress card in the seller chat
  issues: PlanIssue[]
  game?: { moduleUrl?: string; slug: string; version: string; target?: string; packageId: string }
  previewUrl?: string
  error?: string
  createdAt: number
  updatedAt: number
}

/** Engine-side events delivered to the chat engine on the seller action queue (wait_for_seller_action). */
export type EngineEvent =
  | { kind: 'plan_issues'; jobId: string; planId: string; issues: PlanIssue[] }
  | { kind: 'build_progress'; jobId: string; stage: BuildStage; pct: number; message?: string }
  | { kind: 'game_ready'; jobId: string; planId: string; packageId: string; previewUrl?: string }
  | { kind: 'generation_failed'; jobId: string; planId: string; reason: string }
