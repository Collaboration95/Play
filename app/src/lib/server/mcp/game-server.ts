// Game MCP server (/api/mcp/game). Client: the game engine / authoring agent (Guru). Transport only: logic lives in tools/game.ts.
import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/server'
import { store } from '../store'
import type { GamePackage } from '../../contracts/harness-types'
import type { TemplateDescriptor } from '../../contracts/game-context'
import { gameBusEventType, gamePackage, gameTool, inputEvent, run, templateDescriptor } from './schemas'
import { registerGameResources } from './resources'

export const GAME_INSTRUCTIONS = `Game engine bridge. Build a GameModule (contract://game-module.md), serve it from public/games/{template}@{version}.js, register_template, then validate_package and simulate_play. Use wait_for_game_events to react to live plays. Read prompt integrate-game-engine first.`

const params = z.record(z.string(), z.union([z.string(), z.number(), z.boolean()]))

export function initGameServer(server: McpServer) {
  server.registerTool('register_template', {
    title: 'Register template',
    description: 'Register (or upgrade) a game template module so sellers can pick it and buyers can play it. moduleUrl is the served path of your ESM file, e.g. /games/perfect-fill@1.0.0.js. Call after every new version.',
    inputSchema: z.object({ descriptor: templateDescriptor, moduleUrl: z.string().min(1) }),
  }, run((a) => gameTool('registerTemplate', { descriptor: a.descriptor as TemplateDescriptor, moduleUrl: a.moduleUrl })))

  server.registerTool('list_templates', {
    title: 'List templates',
    description: 'List registered templates (id, version, mechanic, moduleUrl, deterministic, source mock|engine). Use to check what is live.',
    inputSchema: z.object({}),
  }, run(() => gameTool('listTemplates')))

  server.registerTool('get_game_context', {
    title: 'Get game context',
    description: 'Snapshot of a package or a live play: product, game config, phase, live progress, result and reward (GameContextSnapshot). Pass packageId or playId.',
    inputSchema: z.object({ packageId: z.string().optional(), playId: z.string().optional() }),
  }, run((a) => gameTool('getGameContext', a)))

  server.registerTool('set_preview', {
    title: 'Steer studio preview',
    description: 'Re-mount the seller studio preview with a package and/or new templateParams (e.g. tune target or speed while the seller watches). Needs the studio sessionId.',
    inputSchema: z.object({
      sessionId: z.string().min(1),
      packageId: z.string().optional(),
      gamePackage: gamePackage.optional(),
      templateParams: params.optional(),
    }),
  }, run((a) => gameTool('setGamePreview', { ...a, gamePackage: a.gamePackage as unknown as GamePackage | undefined })))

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

  registerGameResources(server)
}
