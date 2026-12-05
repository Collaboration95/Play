// Zod schemas for MCP tool inputs, plus small shared helpers (tool result wrapper, bearer guard).
// Schemas mirror src/lib/contracts/*.ts closely enough to reject malformed cards and packages.
// Packages and drafts are validated on their key fields and pass extra fields through.
import { z } from 'zod'
import type { CallToolResult } from '@modelcontextprotocol/server'
import { templates } from '../../contracts/harness-types'

// ---------- harness types ----------

export const gameTemplate = z.enum(templates)
export const difficulty = z.enum(['easy', 'medium', 'hard'])
export const studioDuration = z.union([z.literal(15), z.literal(20), z.literal(30)])
export const studioPhase = z.enum(['understand', 'choose_template', 'customise', 'confirm', 'generating', 'preview', 'published'])

export const generationStep = z.object({
  id: z.enum(['configure_template', 'apply_product_assets', 'test_gameplay']),
  title: z.string(),
  subtitle: z.string(),
  status: z.enum(['passed', 'failed']),
  detail: z.string(),
})

const paramValue = z.union([z.string(), z.number(), z.boolean()])

export const gameConfig = z.looseObject({
  durationLabel: z.string(),
  durationSeconds: studioDuration,
  difficulty,
  cueText: z.string(),
  productHighlight: z.string(),
  theme: z.object({ accentColor: z.string(), mood: z.string() }),
  templateParams: z.record(z.string(), paramValue).and(z.object({ targetLabel: z.string() })),
})

export const rewardRule = z.looseObject({
  type: z.enum(['voucher', 'none']),
  value: z.number().min(0),
  quantity: z.number().int().min(0),
  maxSubsidy: z.number().min(0),
  minScoreToWin: z.number().min(0).max(100),
  displayLabel: z.string(),
  isSimulated: z.literal(true),
})

const productFields = {
  productId: z.string(),
  productName: z.string(),
  imageUrl: z.string(),
  productFeatures: z.array(z.string()),
  price: z.number(),
  currency: z.string(),
  storefrontUrl: z.string(),
}

/** GamePackage (harness-types.ts). Key fields checked; the rest pass through. */
export const gamePackage = z.looseObject({
  ...productFields,
  id: z.string().min(1),
  status: z.enum(['draft', 'validated', 'published']),
  sellerGoal: z.string(),
  gameTemplate,
  gameConfig,
  reward: rewardRule,
})

/** SellerDraft: a GamePackage whose template/config may still be null. */
export const sellerDraft = z.looseObject({
  ...productFields,
  id: z.string().min(1),
  sellerGoal: z.string(),
  gameTemplate: gameTemplate.nullable(),
  gameConfig: gameConfig.nullable(),
})

// ---------- chat cards (chat-cards.ts) ----------

export const option = z.object({
  value: z.string(),
  label: z.string(),
  hint: z.string().optional(),
  imageUrl: z.string().optional(),
  recommended: z.boolean().optional(),
})

export const cardAnswer = z.discriminatedUnion('kind', [
  z.object({ cardId: z.string(), kind: z.literal('survey'), values: z.array(z.string()), other: z.string().optional() }),
  z.object({ cardId: z.string(), kind: z.literal('template_picker'), value: gameTemplate }),
  z.object({ cardId: z.string(), kind: z.literal('customise'), values: z.record(z.enum(['durationSeconds', 'difficulty', 'reward']), z.unknown()) }),
  z.object({ cardId: z.string(), kind: z.literal('decision'), value: z.enum(['confirm', 'cancel', 'edit']) }),
])

const cardBase = {
  cardId: z.string().default('').describe('Unique per turn; leave empty and the app assigns one.'),
  title: z.string().min(1),
  body: z.string().optional(),
  required: z.boolean().describe('true = chat input locked until answered. At most one per turn.'),
  answered: cardAnswer.optional(),
}

const customiseField = z.discriminatedUnion('key', [
  z.object({ key: z.literal('durationSeconds'), label: z.string(), type: z.literal('segmented'), options: z.array(studioDuration), value: studioDuration }),
  z.object({ key: z.literal('difficulty'), label: z.string(), type: z.literal('segmented'), options: z.array(difficulty), value: difficulty }),
  z.object({
    key: z.literal('reward'), label: z.string(), type: z.literal('reward'), currency: z.string(),
    value: z.union([
      z.object({ type: z.literal('none') }),
      z.object({ type: z.literal('voucher'), value: z.number().min(0), quantity: z.number().int().min(0), minScoreToWin: z.number().min(0).max(100) }),
    ]),
  }),
])

export const chatCard = z.discriminatedUnion('kind', [
  z.object({ ...cardBase, kind: z.literal('survey'), field: z.literal('productHighlight'), mode: z.enum(['single', 'multi']), options: z.array(option).min(1), allowOther: z.boolean() }),
  z.object({ ...cardBase, kind: z.literal('template_picker'), options: z.array(option.extend({ value: gameTemplate, previewBadge: z.string(), mechanic: z.string() })).min(1) }),
  z.object({ ...cardBase, kind: z.literal('customise'), template: gameTemplate, fields: z.array(customiseField).min(1) }),
  z.object({
    ...cardBase, kind: z.literal('decision'), action: z.enum(['generate', 'publish']),
    options: z.array(option.extend({ value: z.enum(['confirm', 'cancel', 'edit']), style: z.enum(['primary', 'secondary']).optional() })).min(1),
  }),
  z.object({ ...cardBase, kind: z.literal('progress'), steps: z.array(generationStep) }),
  z.object({ ...cardBase, kind: z.literal('preview'), gamePackage }),
])

export const sellerAction = z.discriminatedUnion('type', [
  z.object({ type: z.literal('start'), productId: z.string(), sellerGoal: z.string() }),
  z.object({ type: z.literal('text'), text: z.string() }),
  z.object({ type: z.literal('card'), answer: cardAnswer }),
])

// ---------- game context (game-context.ts) ----------

export const templateDescriptor = z.object({
  id: gameTemplate,
  version: z.string().min(1),
  mechanic: z.string().min(1),
  inputs: z.array(z.enum(['tap', 'drag', 'swipe', 'hold'])).min(1),
  scoring: z.string().min(1),
  deterministic: z.boolean(),
})

export const inputEvent = z.object({
  t: z.number().min(0),
  kind: z.enum(['tap', 'down', 'up', 'move']),
  x: z.number().optional(),
  y: z.number().optional(),
})

export const gameBusEventType = z.enum(['ready', 'started', 'checkpoint', 'ended', 'verdict', 'preview'])

// ---------- helpers ----------

/** Wraps a tool body: JSON text on success, isError result (never a 500) on any throw. */
export function run<A>(fn: (args: A) => unknown) {
  return async (args: A): Promise<CallToolResult> => {
    try {
      const result = await fn(args)
      return { content: [{ type: 'text', text: JSON.stringify(result ?? { ok: true }, null, 2) }] }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      return { content: [{ type: 'text', text: `Error: ${msg}` }], isError: true }
    }
  }
}

/** If MCP_TOKEN is set, require Authorization: Bearer <token>. Otherwise open (localhost demo). */
export function withToken(handler: (req: Request) => Promise<Response>) {
  return async (req: Request) => {
    const token = process.env.MCP_TOKEN
    if (token && req.headers.get('authorization') !== `Bearer ${token}`) {
      return Response.json(
        { error: 'unauthorized', hint: 'Send Authorization: Bearer <MCP_TOKEN>' },
        { status: 401, headers: { 'WWW-Authenticate': 'Bearer' } },
      )
    }
    return handler(req)
  }
}

type GameTools = typeof import('../tools/game')
/**
 * Calls a tools/game.ts function by name. Loaded lazily and looked up dynamically so the route
 * compiles while game.ts only declares signatures; a missing function becomes a clean tool error.
 */
export async function gameTool<K extends keyof GameTools>(name: K, ...args: Parameters<GameTools[K]>): Promise<Awaited<ReturnType<GameTools[K]>>> {
  const mod = (await import('../tools/game')) as unknown as Record<string, unknown>
  const fn = mod[name as string]
  if (typeof fn !== 'function') throw new Error(`${String(name)} is not implemented yet in tools/game.ts`)
  return (fn as (...a: unknown[]) => unknown)(...args) as Awaited<ReturnType<GameTools[K]>>
}
