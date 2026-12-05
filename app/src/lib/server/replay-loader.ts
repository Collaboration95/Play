// Loads an engine module's pure `replay(session, ended)` on the server and registers it with play.ts,
// so /api/complete and simulate_play verify claimed scores. Only files under public/games/ are loaded.
import { stat } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import type { InputEvent } from '../contracts/game-context'
import type { GamePackage, GameTemplate } from '../contracts/harness-types'
import { registerReplay } from './play'

type ModuleReplay = (
  session: { seed: number; pkg: GamePackage; packageId: string },
  ended: { inputs: InputEvent[]; durationMs: number },
) => { score: number }

/** Returns true if the module exports replay() and it was registered for `template`. */
export async function loadReplay(template: GameTemplate, moduleUrl: string): Promise<boolean> {
  const rel = moduleUrl.split(/[?#]/)[0]
  if (!/^\/games\/[\w@.-]+\.m?js$/.test(rel)) return false
  const file = path.join(process.cwd(), 'public', rel)
  const { mtimeMs } = await stat(file)
  // mtime query busts Node's ESM cache when a version file is overwritten during development.
  const url = `${pathToFileURL(file).href}?v=${Math.round(mtimeMs)}`
  const mod = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ url)
  const replay: unknown = mod.replay ?? mod.default?.replay ?? mod.gameModule?.replay
  if (typeof replay !== 'function') return false
  const fn = replay as ModuleReplay
  registerReplay(template, ({ seed, pkg, inputs, durationMs }) =>
    fn({ seed, pkg, packageId: pkg.id }, { inputs, durationMs }))
  return true
}
