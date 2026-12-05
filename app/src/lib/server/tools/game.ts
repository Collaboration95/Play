// Game tool functions. The game MCP server, mock engine and tests call these.
// OWNER: core agent (implements). MCP agent wraps them. Signatures are the contract; keep them.
import type { TemplateDescriptor, GameContextSnapshot, CompleteResponse, InputEvent } from '../../contracts/game-context'
import type { GamePackage } from '../../contracts/harness-types'
import type { TemplateInfo } from '../../contracts/buyer'
import type { GameBusEvent } from '../bus'

export declare function registerTemplate(input: { descriptor: TemplateDescriptor; moduleUrl: string }): { ok: true; template: TemplateInfo }
export declare function listTemplates(): TemplateInfo[]
export declare function getGameContext(input: { packageId?: string; playId?: string }): GameContextSnapshot
/** Re-mounts the studio preview with new params; emits a studio 'preview' event and a game 'preview' bus event. */
export declare function setGamePreview(input: { sessionId: string; packageId?: string; gamePackage?: GamePackage; templateParams?: Record<string, string | number | boolean> }): { ok: true }
export declare function waitForGameEvents(input: { packageId?: string; playId?: string; since?: number; types?: GameBusEvent['type'][]; timeoutMs?: number }): Promise<{ events: GameBusEvent[]; cursor: number }>
/** Fire-and-forget. Stored on the play; delivered to GameHost on its next events POST. */
export declare function sendHint(input: { playId: string; hint: { id: string; label: string } }): { ok: true; delivered: 'queued' }
export declare function validatePackage(input: { gamePackage: GamePackage; inputs?: InputEvent[] }): { ok: boolean; score: number; deterministic: boolean; errors: string[] }
/** Full /api/play + /api/complete round trip without a browser. */
export declare function simulatePlay(input: { packageId: string; inputs: InputEvent[]; claimedScore?: number; buyerId?: string }): Promise<CompleteResponse>
export declare function getPlayStats(input: { packageId: string }): { plays: number; wins: number; avgScore: number; vouchersLeft: number }
