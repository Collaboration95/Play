// Game MCP server (/api/mcp/game). Client: the game engine / authoring agent (Guru). Transport only: logic lives in tools/game.ts.
import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/server'
import { store } from '../store'
import type { GamePackage } from '../../contracts/harness-types'
import type { TemplateDescriptor } from '../../contracts/game-context'
import { gameBusEventType, gamePackage, gameTool, inputEvent, run, templateDescriptor } from './schemas'
import { registerGameResources } from './resources'
import { buildStageSchema, planIssueSchema } from '../../contracts/game-plan'

export const GAME_INSTRUCTIONS = `Game engine bridge for Shopee Play. Two jobs: build games from seller GamePlans, and run templates.

Build loop (sellers plan a game in chat; you build it):
1. wait_for_game_plan({ since: cursor }) long-polls (<= 25s) and CLAIMS queued GenerationJobs. Empty after timeout is normal: call again. Polling marks the engine connected; while you poll, the built-in mock engine leaves jobs to you.
2. get_game_plan({ jobId }) -> job, plan (template, mechanicParams incl. targetLabel, difficulty, durationSeconds, reward, copy, brand, constraints), products, template.
3. update_build_progress({ jobId, stage, pct, message }) several times: planning -> generating -> assets -> testing -> packaging. The seller sees one progress card that updates in place.
4. Optional new module: write public/games/{template}@{version}.js (contract://game-module.md), then validate_package / simulate_play to test it.
5. register_game({ jobId, moduleUrl?, gamePackage?, meta: { slug, version, target? } }) builds the GamePackage from the plan (or takes yours) and returns packageId + validation.
6. set_preview({ jobId, previewUrl? }) marks the job ready, mounts the playable preview for the seller and tells the chat engine (game_ready). The chat engine publishes it.
If the plan cannot be built as specified, call report_plan_issues({ jobId, issues: [{ field: "mechanicParams.targetLabel", message, suggestion? }] }) instead: the chat engine asks the seller and resubmits a new job. On an unrecoverable error call fail_generation({ jobId, reason }).

Templates: register_template / register_replay to (re)load modules; list_templates to check. Live play: wait_for_game_events, send_hint, get_game_context.
Analytics after publish: get_results({ packageId | templateId }) (plays, wins, score histogram, vouchers), get_play_events for raw events + verdicts, get_play_stats for a quick summary. Read prompt integrate-game-engine first.`

const params = z.record(z.string(), z.union([z.string(), z.number(), z.boolean()]))

export function initGameServer(server: McpServer) {
  server.registerTool('register_template', {
    title: 'Register template',
    description: 'Register (or upgrade) a game template module so sellers can pick it and buyers can play it. moduleUrl is the served path of your ESM file, e.g. /games/perfect-fill@1.0.0.js. Call after every new version.',
    inputSchema: z.object({ descriptor: templateDescriptor, moduleUrl: z.string().min(1) }),
  }, run((a) => gameTool('registerTemplate', { descriptor: a.descriptor as TemplateDescriptor, moduleUrl: a.moduleUrl })))

  server.registerTool('list_templates', {
    title: 'List templates',
    description: 'List registered templates (id, version, mechanic, moduleUrl, deterministic, source mock|engine). With GAME_ENGINE=playables also the hand-made Playables games (id pg:<slug>, source playables, pg {slug,title,howTo,target,scriptUrl}); those are not plan templateIds: build one with any registered templateId + mechanicParams.pgSlug.',
    inputSchema: z.object({}),
  }, run(() => gameTool('listTemplates')))

  server.registerTool('get_game_context', {
    title: 'Get game context',
    description: 'Snapshot of a package or a live play: product, game config, phase, live progress, result and reward (GameContextSnapshot). Pass packageId or playId.',
    inputSchema: z.object({ packageId: z.string().optional(), playId: z.string().optional() }),
  }, run((a) => gameTool('getGameContext', a)))

  server.registerTool('set_preview', {
    title: 'Set preview',
    description: 'Two modes. Job mode (jobId): finish a generation job after register_game: job -> ready, the seller studio mounts the playable preview, the chat engine gets game_ready. Session mode (sessionId): re-mount the seller studio preview with a package and/or new templateParams (e.g. tune target or speed while the seller watches).',
    inputSchema: z.object({
      jobId: z.string().min(1).optional().describe('Job mode: the GenerationJob to finish.'),
      previewUrl: z.string().optional().describe('Job mode: optional standalone preview URL.'),
      sessionId: z.string().min(1).optional().describe('Session mode: the studio sessionId.'),
      packageId: z.string().optional(),
      gamePackage: gamePackage.optional(),
      templateParams: params.optional(),
    }),
  }, run((a) => {
    if (a.jobId) return gameTool('setJobGamePreview', { jobId: a.jobId, previewUrl: a.previewUrl })
    if (!a.sessionId) throw new Error('Pass jobId (finish a generation job) or sessionId (steer the studio preview)')
    return gameTool('setGamePreview', {
      sessionId: a.sessionId, packageId: a.packageId, templateParams: a.templateParams,
      gamePackage: a.gamePackage as unknown as GamePackage | undefined,
    })
  }))

  server.registerTool('wait_for_game_events', {
    title: 'Wait for game events',
    description: 'Long-poll game bus events (ready, started, checkpoint, ended, verdict, preview) for a package or play. Pass the returned cursor as `since` next time. Empty after timeout is normal.',
    inputSchema: z.object({
      packageId: z.string().optional(),
      playId: z.string().optional(),
      since: z.number().int().min(0).optional(),
      types: z.array(gameBusEventType).optional(),
      timeoutMs: z.number().int().min(0).max(25_000).optional().describe('Max wait, <= 25000.'),
    }),
  }, run(async (a) => { store().engineSeen.game = Date.now(); return gameTool('waitForGameEvents', a) }))

  server.registerTool('send_hint', {
    title: 'Send hint',
    description: 'Queue a short hint for a live play (delivered as host.hint on the next game events POST). Fire-and-forget; keep labels under ~40 chars.',
    inputSchema: z.object({ playId: z.string().min(1), hint: z.object({ id: z.string().min(1), label: z.string().min(1) }) }),
  }, run((a) => gameTool('sendHint', a)))

  server.registerTool('validate_package', {
    title: 'Validate package',
    description: 'Check a GamePackage against its template: params legal, replay deterministic, score in 0-100. Optionally pass an inputs log to replay. Run before set_preview or publishing.',
    inputSchema: z.object({ gamePackage, inputs: z.array(inputEvent).optional() }),
  }, run((a) => gameTool('validatePackage', { gamePackage: a.gamePackage as unknown as GamePackage, inputs: a.inputs })))

  server.registerTool('simulate_play', {
    title: 'Simulate play',
    description: 'Run a full /api/play + /api/complete round trip without a browser, using your inputs log. Returns the server verdict (win/lose/rejected, verifiedScore, reward). Use to test replay() and reward rules.',
    inputSchema: z.object({
      packageId: z.string().min(1),
      inputs: z.array(inputEvent),
      claimedScore: z.number().min(0).max(100).optional(),
      buyerId: z.string().optional(),
    }),
  }, run((a) => gameTool('simulatePlay', a)))

  server.registerTool('get_play_stats', {
    title: 'Get play stats',
    description: 'Plays, wins, average score and vouchers left for a published package.',
    inputSchema: z.object({ packageId: z.string().min(1) }),
  }, run((a) => gameTool('getPlayStats', a)))

  // ---------- generation jobs ----------

  server.registerTool('wait_for_game_plan', {
    title: 'Wait for game plan',
    description: 'Long-poll queued GenerationJobs (seller-approved GamePlans) and claim them for you (status building). Pass the returned cursor as `since`. Empty after timeout is normal: call again. Polling marks the game engine connected, so the built-in mock engine leaves jobs to you.',
    inputSchema: z.object({
      since: z.number().int().min(0).optional(),
      timeoutMs: z.number().int().min(0).max(25_000).optional().describe('Max wait, <= 25000. Default 20000.'),
    }),
  }, run((a) => gameTool('waitForGamePlan', a)))

  server.registerTool('get_game_plan', {
    title: 'Get game plan',
    description: 'Job + GamePlan for a jobId, with the featured product(s) and the template info. Read before building.',
    inputSchema: z.object({ jobId: z.string().min(1) }),
  }, run((a) => gameTool('getGamePlan', a)))

  server.registerTool('update_build_progress', {
    title: 'Update build progress',
    description: 'Report build progress; updates the single progress card in the seller chat in place and notifies the chat engine. Stages: planning, generating, assets, testing, packaging. Call several times.',
    inputSchema: z.object({
      jobId: z.string().min(1),
      stage: buildStageSchema,
      pct: z.number().min(0).max(100),
      message: z.string().max(200).optional().describe('Short seller-facing status line.'),
    }),
  }, run((a) => gameTool('updateGameBuildProgress', a)))

  server.registerTool('register_game', {
    title: 'Register generated game',
    description: 'Attach the built game to a job. kind "module" (default): optional moduleUrl (/games/{template}@{version}.js) registers that module version as the template first; the GamePackage is built from the plan unless you pass gamePackage. kind "pg": a Playables (PG SDK) game script, pg { slug, scriptUrl (/playables/... or /api/play/pg/...), sdkUrl?, meta { target (raw points to beat), maxScore?, title?, howTo?, mechanic?, music? } }; the package is built from the plan and plays in the PG iframe adapter, wins are verified as score >= target with timing and score caps (no replay). Returns packageId and validate_package results. Then call set_preview({ jobId }).',
    inputSchema: z.object({
      jobId: z.string().min(1),
      kind: z.enum(['module', 'pg']).optional().describe('Default module.'),
      pg: z.object({
        slug: z.string().regex(/^[\w-]{1,80}$/),
        scriptUrl: z.string().min(1).describe('Same-origin game.js path: /playables/games/<slug>/game.js or /api/play/pg/<file>.js'),
        sdkUrl: z.string().optional().describe('Default /playables/sdk/pg.js'),
        meta: z.object({
          target: z.number().int().positive().optional().describe('meta.target; defaults to plan.target'),
          maxScore: z.number().int().positive().optional().describe('Plausibility cap; default 3 x target'),
          title: z.string().optional(), howTo: z.string().optional(), mechanic: z.string().optional(), music: z.string().optional(),
        }),
      }).optional().describe('Required when kind is pg.'),
      moduleUrl: z.string().min(1).optional(),
      gamePackage: gamePackage.optional(),
      meta: z.object({
        slug: z.string().min(1).describe('Template id (e.g. perfect-fill) or a game slug; non-template slugs use the plan templateId.'),
        version: z.string().min(1),
        target: z.string().optional().describe('Overrides mechanicParams.targetLabel.'),
      }),
    }),
  }, run((a) => gameTool('registerGeneratedGame', { ...a, gamePackage: a.gamePackage as unknown as GamePackage | undefined })))

  server.registerTool('report_plan_issues', {
    title: 'Report plan issues',
    description: 'The plan cannot be built as specified: job -> needs_changes and the chat engine gets the issues to resolve with the seller (it resubmits a new job). field is a dotted GamePlan path, e.g. mechanicParams.targetLabel; add a legal suggestion when you can.',
    inputSchema: z.object({ jobId: z.string().min(1), issues: z.array(planIssueSchema).min(1) }),
  }, run((a) => gameTool('reportGamePlanIssues', a)))

  server.registerTool('fail_generation', {
    title: 'Fail generation',
    description: 'Unrecoverable build error: job -> failed, the seller sees a failed progress card and the chat engine gets generation_failed.',
    inputSchema: z.object({ jobId: z.string().min(1), reason: z.string().min(1) }),
  }, run((a) => gameTool('failGameGeneration', a)))

  server.registerTool('register_replay', {
    title: 'Register replay',
    description: 'Load a module\'s pure replay() on the server so plays of that template are score-verified. slugAtVersion like "perfect-fill@0.2.0"; moduleUrl defaults to /games/{slugAtVersion}.js.',
    inputSchema: z.object({ slugAtVersion: z.string().regex(/^[\w-]+@[\w.-]+$/), moduleUrl: z.string().min(1).optional() }),
  }, run((a) => gameTool('registerReplayModule', a)))

  // ---------- analytics ----------

  server.registerTool('get_play_events', {
    title: 'Get play events',
    description: 'Recent game bus events (started, checkpoint, ended, verdict, preview) for a package or a whole template, oldest first after `since`, plus stored server verdicts. Non-blocking; use wait_for_game_events to long-poll.',
    inputSchema: z.object({
      packageId: z.string().optional(),
      templateId: z.string().optional(),
      since: z.number().int().min(0).optional(),
      limit: z.number().int().min(1).max(1000).optional().describe('Default 100.'),
    }),
  }, run((a) => gameTool('getPlayEvents', a)))

  server.registerTool('get_results', {
    title: 'Get results',
    description: 'Campaign results for a package or a template: plays, uniqueBuyers, wins, losses, rejected, avgScore, scoreHistogram (10 buckets), consolationsTaken, vouchersIssued, vouchersRemaining.',
    inputSchema: z.object({ packageId: z.string().optional(), templateId: z.string().optional() }),
  }, run((a) => gameTool('getResults', a)))

  registerGameResources(server)
}
