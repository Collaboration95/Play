// MCP resources and prompts shared by the chat and game servers.
// Contract files are read from disk at request time (cwd = app/), so they never drift from the code.
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { ResourceTemplate, type McpServer } from '@modelcontextprotocol/server'
import { store } from '../store'
import { getProductContext, getSellerProfile } from '../seller-context'
import { gameTool } from './schemas'

const root = () => process.cwd()

async function readText(rel: string) {
  return readFile(path.join(root(), rel), 'utf8')
}

const json = (v: unknown) => JSON.stringify(v, null, 2)

function textResource(server: McpServer, name: string, uri: string, description: string, mimeType: string, load: () => string | Promise<string>) {
  server.registerResource(name, uri, { description, mimeType }, async (u) => {
    let text: string
    try { text = await load() } catch (e) { text = `Unavailable: ${e instanceof Error ? e.message : String(e)}` }
    return { contents: [{ uri: u.href, mimeType, text }] }
  })
}

function contractFile(server: McpServer, file: string, description: string) {
  textResource(server, file, `contract://${file}`, description, 'text/x-typescript', () => readText(`src/lib/contracts/${file}`))
}

// ---------- inline docs ----------

export const STUDIO_PHASES_MD = `# Studio phases -> cards

The harness picks the card for each phase deterministically. The LLM only writes the copy around it.

| phase | card(s) to show | notes |
| --- | --- | --- |
| understand | survey (field productHighlight) | ONLY if the seller goal is vague. Otherwise skip to choose_template. |
| choose_template | template_picker | Options come only from list of registered templates. |
| customise | customise | durationSeconds 15/20/30, difficulty, reward. Template params change by chatting. |
| confirm | decision (action generate) | confirm -> generating, edit -> customise, cancel -> stay. |
| generating | progress | GenerationStep[] from the validator. Then set_preview. |
| preview | preview + decision (action publish) | confirm -> publish_game. |
| published | none | publish_game emits the published event; say a short congrats and end_turn. |

Rules:
- Call update_draft with the new phase every time the phase changes.
- At most one card with required=true per turn.
- Every turn ends with end_turn, or the seller UI keeps spinning.
`

export const GAME_MODULE_MD = `# GameModule contract

A template is one ESM file served from \`prototypes/app/public/games/{template}@{version}.js\` and registered with register_template
(moduleUrl \`/games/{template}@{version}.js\`). Types: contract://game-context.ts.

\`\`\`ts
export const descriptor: TemplateDescriptor        // id, version, mechanic, inputs, scoring, deterministic
export function mount(el: HTMLElement, emit: (e: GameEvent) => void): { send(cmd: HostCommand): void }
export function replay(session: PlaySession, ended: GameEndedPayload): { score: number }   // pure, no DOM
export default { descriptor, mount, replay }
\`\`\`

## Lifecycle
1. Host calls mount(el, emit). Draw into \`el\`; it is a 9:16 container: fill the parent (100% width and height), handle resize.
2. Host sends \`host.init\` with the PlaySession (seed, pkg). Emit \`game.ready\`.
3. \`host.start\` -> emit \`game.started\`, start the clock (t = ms since start).
4. While playing emit \`game.progress\` (max 4 per second) for checkpoints the chat layer can comment on.
5. \`host.pause\` / \`host.resume\` -> emit \`game.paused\` / \`game.resumed\`.
6. Finish -> emit \`game.ended\` with outcome, score (0-100 integer), metrics, the full inputs log and durationMs.
7. \`host.reset\` carries a new session (replay = new play). \`host.destroy\` -> remove listeners, timers, DOM.
8. \`host.hint\` is optional; show it as a light overlay if you support it.

## Event rules
- Envelope \`{ v: 1, type, playId, seq, t, payload }\`. seq starts at 0 and has no gaps; the host drops gaps and dupes.
- The score is a CLAIM. The server replays it with replay() and decides win (score >= reward.minScoreToWin).
- All randomness comes from \`session.seed\` (use a seeded PRNG, e.g. mulberry32). Never Math.random().
- replay(session, ended) must return the same score from the seed, templateParams, difficulty and inputs. No DOM, no timers.

## Sandbox rules
- No network calls, no secrets, no cookies or storage. Everything you need is in the PlaySession (pkg.gameConfig.templateParams, theme, product image).
- Use pkg.gameConfig.theme.accentColor and pkg.imageUrl for branding.
`

// ---------- registration ----------

function skillBody(name: 'chat-engine' | 'game-engine') {
  return readText(`skills/${name}/SKILL.md`).then((t) => t.replace(/^---\n[\s\S]*?\n---\n/, '').trim())
}

function skillPrompt(server: McpServer, name: string, skill: 'chat-engine' | 'game-engine', description: string) {
  server.registerPrompt(name, { title: name, description }, async () => {
    let text: string
    try { text = await skillBody(skill) } catch { text = `Skill file skills/${skill}/SKILL.md not found on the server.` }
    return { description, messages: [{ role: 'user', content: { type: 'text', text } }] }
  })
}

export function registerChatResources(server: McpServer) {
  contractFile(server, 'chat-cards.ts', 'ChatCard / CardAnswer protocol between the seller UI and the chat engine. Read before show_card.')
  contractFile(server, 'harness-types.ts', 'GamePackage, SellerDraft, GameConfig, RewardRule, GenerationStep (vendored from seller-harness).')
  contractFile(server, 'studio.ts', 'SellerAction (what wait_for_seller_action returns) and StudioEvent (what your tools emit).')
  contractFile(server, 'game-plan.ts', 'GamePlan (draft_game_plan / confirm_plan / submit_game_plan), PlanIssue, GenerationJob, EngineEvent.')
  contractFile(server, 'seller-context.ts', 'ProductContext, SellerProfile, SellerSessionContext (get_session_context).')
  textResource(server, 'studio-phases.md', 'contract://studio-phases.md', 'Which card to show in which studio phase.', 'text/markdown', () => STUDIO_PHASES_MD)
  textResource(server, 'products.json', 'fixtures://products.json', 'Demo products (ProductItem) available to sellers.', 'application/json',
    () => json([...store().products.values()]))
  server.registerResource(
    'session',
    new ResourceTemplate('state://sessions/{sessionId}', {
      list: () => ({
        resources: [...store().sessions.values()].map((s) => ({
          uri: `state://sessions/${s.sessionId}`, name: `session ${s.sessionId}`, mimeType: 'application/json',
        })),
      }),
    }),
    { description: 'Live studio session: draft, phase, transcript.', mimeType: 'application/json' },
    async (u, vars) => {
      const id = String(vars.sessionId)
      const s = store().sessions.get(id)
      return { contents: [{ uri: u.href, mimeType: 'application/json', text: s ? json(s) : json({ error: `Unknown sessionId ${id}` }) }] }
    },
  )
  server.registerResource(
    'seller-profile',
    new ResourceTemplate('seller://profile/{shopId}', {
      list: () => ({
        resources: [...store().sellers.values()].map((p) => ({
          uri: `seller://profile/${p.shopId}`, name: `seller ${p.shopName}`, mimeType: 'application/json',
        })),
      }),
    }),
    { description: 'SellerProfile for a shop: tier, audience, past campaigns, voucherNorms.', mimeType: 'application/json' },
    async (u, vars) => ({ contents: [{ uri: u.href, mimeType: 'application/json', text: json(getSellerProfile(String(vars.shopId))) }] }),
  )
  server.registerResource(
    'product',
    new ResourceTemplate('product://{productId}', {
      list: () => ({
        resources: [...store().products.values()].map((p) => ({
          uri: `product://${p.productId}`, name: p.productName, mimeType: 'application/json',
        })),
      }),
    }),
    { description: 'ProductContext for a product: price, features, specs, variants, stock, rating.', mimeType: 'application/json' },
    async (u, vars) => {
      const id = String(vars.productId)
      let text: string
      try { text = json(getProductContext(id)) } catch { text = json({ error: `Unknown productId ${id}` }) }
      return { contents: [{ uri: u.href, mimeType: 'application/json', text }] }
    },
  )
  skillPrompt(server, 'integrate-chat-engine', 'chat-engine', 'How to connect a seller chat engine to this app (runtime loop, card rules, testing).')
}

export function registerGameResources(server: McpServer) {
  contractFile(server, 'game-context.ts', 'GameModule, GameEvent envelope, HostCommand, PlaySession, CompleteResponse, GameContextSnapshot.')
  contractFile(server, 'harness-types.ts', 'GamePackage and GameConfig (templateParams, theme) that games read.')
  textResource(server, 'game-module.md', 'contract://game-module.md', 'How to write a template module: lifecycle, events, replay(), sandbox rules.', 'text/markdown', () => GAME_MODULE_MD)
  textResource(server, 'registry.json', 'templates://registry.json', 'Registered templates (TemplateInfo[]).', 'application/json', async () => json(await gameTool('listTemplates')))
  textResource(server, 'packages.json', 'feed://packages.json', 'Published game packages in the buyer feed.', 'application/json',
    () => json([...store().packages.values()]))
  skillPrompt(server, 'integrate-game-engine', 'game-engine', 'How to build, register and test a game template module for this app.')
}
