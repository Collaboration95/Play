// Resolves the GameModule for a template. Engine-published modules (TemplateInfo.moduleUrl) win;
// otherwise, or when loading fails, the built-in mock module is used.
import type { TemplateInfo } from "@/lib/contracts/buyer"
import type { GameModule } from "@/lib/contracts/game-context"
import type { GameTemplate } from "@/lib/contracts/harness-types"

import { api } from "./api"
import { mockModules } from "./mock-modules"

let templatesPromise: Promise<TemplateInfo[]> | null = null
const moduleCache = new Map<string, Promise<GameModule>>()

export function listTemplates(): Promise<TemplateInfo[]> {
  // pg:<slug> entries (GAME_ENGINE=playables) are not GameModules; pg packages mount through lib/game/pg-module.ts.
  templatesPromise ??= api.templates().then((all) => all.filter((t): t is TemplateInfo => t.source !== "playables")).catch((err) => {
    console.warn("[game] GET /api/templates failed, using built-in mocks", err)
    templatesPromise = null // retry next time
    return []
  })
  return templatesPromise
}

function isGameModule(m: unknown): m is GameModule {
  return !!m && typeof m === "object" && typeof (m as GameModule).mount === "function" && !!(m as GameModule).descriptor
}

async function loadRemote(url: string): Promise<GameModule> {
  const mod = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ url)
  const candidate = mod?.default ?? mod?.gameModule
  if (!isGameModule(candidate)) throw new Error(`${url} does not export a GameModule (default or gameModule)`)
  return candidate
}

export async function resolveGameModule(template: GameTemplate): Promise<GameModule> {
  const templates = await listTemplates()
  const info = templates.find((t) => t.id === template)
  const url = info?.moduleUrl
  if (url) {
    let p = moduleCache.get(url)
    if (!p) {
      p = loadRemote(url).catch((err) => {
        console.warn(`[game] failed to load ${url}, using built-in mock`, err)
        moduleCache.delete(url)
        return mockModules[template]
      })
      moduleCache.set(url, p)
    }
    return p
  }
  return mockModules[template]
}

/** Drop cached template list (e.g. after an engine publishes a new module). */
export function invalidateTemplates() {
  templatesPromise = null
  moduleCache.clear()
}
