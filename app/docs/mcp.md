# MCP servers

Two Streamable HTTP MCP servers (stateless, `mcp-handler`). Registration: `src/lib/server/mcp/{chat-server,game-server,resources}.ts`.
Tool logic: `src/lib/server/tools/{chat,game}.ts`, `src/lib/server/jobs.ts`, `src/lib/server/analytics.ts`. MCP is only a
transport: the in-process engines call the same functions.

| Server | Endpoint | Client | `serverInfo.name` |
| --- | --- | --- | --- |
| Chat | `http://localhost:3000/api/mcp/chat` | seller chat engine (Raqmi) | `shopee-play-chat` |
| Game | `http://localhost:3000/api/mcp/game` | game engine (Guru) | `shopee-play-game` |

- **Auth:** if `MCP_TOKEN` is set, send `Authorization: Bearer <token>`, else 401 `{ error: 'unauthorized', hint }`. Unset = open.
- **Results:** every tool returns its result as pretty JSON in one text content block. Failures are tool errors
  (`isError: true`, text `Error: <message>`), not HTTP errors.
- **Timeouts:** route `maxDuration` is 60 s. Every long-poll / blocking wait is capped at 25 s (default 20 s).
- **Instructions:** each server sends its recommended flow as MCP `instructions` (`CHAT_INSTRUCTIONS`, `GAME_INSTRUCTIONS`).

## Chat MCP tools

Turn model: every seller request (`POST /api/seller/chat`) stays open until the engine emits an end of turn (or 60 s).
`ask_*` tools and `confirm_plan` emit their card, end the turn (unless `keepTurnOpen: true`), then block for the answer.
After `post_message` / `show_card` without an ask, call `end_turn`.

`askOpts` = `required?` (default true: locks the chat input), `timeoutMs?` (0-25000, default 20000), `keepTurnOpen?` (default false).
`AskResult` = `{ status: 'answered', requestId, answer: CardAnswer }` or `{ status: 'pending', requestId }` (`requestId` = `cardId`).

| Tool | Args | Returns |
| --- | --- | --- |
| `wait_for_seller_action` | `sessionId?` (omit = all sessions), `since?` (cursor, default 0), `timeoutMs?` (<= 25000), `includeAwaited?` (default false) | `{ actions: (QueuedSellerAction & { context?, contextError? })[], cursor, skippedAwaited: { sessionId, requestId }[] }`. `start` actions carry `context: SellerSessionContext`. `action.type: 'engine'` = game-layer event. Answers already returned by an ask are skipped unless `includeAwaited`. Marks the chat engine connected. |
| `get_session_context` | `sessionId` | `SellerSessionContext { sessionId, product: ProductContext, seller: SellerProfile, sellerGoal, priorAnswers[] }` (server store only) |
| `get_seller_context` | `sessionId` | Legacy: session context plus `draft`, `phase`, last 10 `transcript` lines |
| `ask_mcq` | `sessionId`, `title`, `body?`, `mode: 'single'\|'multi'`, `options: Option[]` (>= 2), `allowOther?`, `minSelect?`, `maxSelect?`, askOpts | `AskResult`, answer `{ kind: 'mcq', values, other? }` |
| `ask_survey` | `sessionId`, `title`, `body?`, `questions: QuestionnaireQuestion[]` (1-6, unique ids; single/multi need options), `submitLabel?`, askOpts | `AskResult`, answer `{ kind: 'questionnaire', answers: { [id]: { values?, other?, text? } } }` |
| `pick_template` | `sessionId`, `title?` (default "Pick a game"), `body?`, `templateIds?` (default all registered), `recommended?`, askOpts | `AskResult`, answer `{ kind: 'template_picker', value: templateId }`. Options are built server-side from registered templates. |
| `ask_customise` | `sessionId`, `title`, `body?`, `fields: FormField[]` (1-8, unique keys; text, number, slider, segmented, color, product, toggle), `submitLabel?`, askOpts | `AskResult`, answer `{ kind: 'form', values: { [key]: value } }` |
| `confirm_plan` | `sessionId`, `plan: GamePlan`, `title?`, `body?`, askOpts | Invalid plan: `{ status: 'invalid', issues, missing }` and no card. Else plan card (chips Game, Product, Difficulty, Duration, Reward, Copy) and `AskResult`, answer `{ kind: 'plan', value: 'approve'\|'edit', note? }` |
| `await_answer` | `requestId`, `timeoutMs?` (<= 25000) | `AskResult` |
| `draft_game_plan` | `sessionId`, `plan: GamePlan` | `{ ok: true, plan (with planId), issues, missing: [] }` or `{ ok: false, issues, missing }`. Stores the draft, no job. |
| `submit_game_plan` | `sessionId`, `plan: GamePlan`, `replacesJobId?` | `{ ok: true, jobId, planId, progressCardId }` or `{ ok: false, issues, missing }`. Enqueues a GenerationJob and shows the build-progress card. `replacesJobId` supersedes the old job and reuses its progress card. |
| `get_plan_status` | `jobId` | `{ jobId, planId, sessionId, status, stage, pct, message, issues, game, previewUrl, error, progressCardId, updatedAt }` |
| `post_message` / `say` | `sessionId`, `text` | `{ ok: true }`. Assistant bubble; short copy, no prices, reward rules or links. |
| `show_card` | `sessionId`, `card: ChatCard` (leave `cardId` empty) | `{ ok: true, cardId }`. Non-blocking: the answer arrives on `wait_for_seller_action`. Use for the publish decision card. |
| `update_draft` | `sessionId`, `draft: SellerDraft`, `phase` | `{ ok: true }` |
| `show_progress` | `sessionId`, `steps: GenerationStep[]`, `title?` | `{ ok: true, cardId }` (legacy step-list progress card) |
| `set_preview` | `sessionId`, `gamePackage` | `{ ok: true }`. Mounts a package directly (template must be registered). Not needed for jobs: the game side's `set_preview({ jobId })` mounts it. |
| `publish_game` | `sessionId`, `jobId?` (a `ready` job of this session) or `gamePackage?`, `perBuyerCap?` (default 1) | `{ ok: true, packageId, feedPosition: 0, feedUrl: '/games?start=<packageId>' }`. Puts the package at the top of the buyer feed and creates the voucher budget (`quantity`). |
| `end_turn` | `sessionId` | `{ ok: true }` |
| `simulate_seller` (dev) | `productId`, `sellerGoal`, `script: SellerAction[]`, `timeoutPerStepMs?` (100-60000, default 20000) | `{ sessionId, phase, transcript }`. New session, plays the script, waits for an end of turn after each step. `cardId: "$last"` = last card of that kind; `start` is prepended if missing. |

`EngineEvent` (`contract://game-plan.ts`), delivered as `{ type: 'engine', event }` on `wait_for_seller_action`:

| `event.kind` | Fields | Chat engine should |
| --- | --- | --- |
| `build_progress` | `jobId, stage, pct, message?` | Nothing; the progress card updates itself |
| `plan_issues` | `jobId, planId, issues: PlanIssue[]` | Explain briefly, ask the seller with one card, `submit_game_plan` with `replacesJobId` |
| `game_ready` | `jobId, planId, packageId, previewUrl?` | Preview is already mounted; `show_card` a decision card (`action: 'publish'`), `end_turn` |
| `generation_failed` | `jobId, planId, reason` | Apologise, offer a retry (ask a card, resubmit) |

### Chat resources and prompt

| URI | Content |
| --- | --- |
| `contract://chat-cards.ts` | `ChatCard`, `CardAnswer`, card kinds |
| `contract://studio.ts` | `SellerAction`, `QueuedSellerAction`, `StudioEvent` |
| `contract://game-plan.ts` | `GamePlan` (zod schema), `PlanIssue`, `GenerationJob`, `BuildStage`, `EngineEvent` |
| `contract://seller-context.ts` | `ProductContext`, `SellerProfile` (incl. `voucherNorms`), `SellerSessionContext` |
| `contract://harness-types.ts` | `GamePackage`, `SellerDraft`, `GameConfig`, `RewardRule`, `GenerationStep` |
| `contract://studio-phases.md` | Phase-to-card table of the legacy harness flow (decision-card based) |
| `fixtures://products.json` | Demo products (`ProductItem[]`) |
| `state://sessions/{sessionId}` | Live studio session (listable) |
| `seller://profile/{shopId}` | `SellerProfile` (listable over `store().sellers`; unknown shops get the demo profile with that `shopId`) |
| `product://{productId}` | `ProductContext` (listable), or `{ error }` for an unknown id |

Prompt `integrate-chat-engine` = body of `skills/chat-engine/SKILL.md`.

## Game MCP tools

| Tool | Args | Returns |
| --- | --- | --- |
| `wait_for_game_plan` | `since?`, `timeoutMs?` (<= 25000) | `{ jobs: GenerationJob[], cursor }`. Claims every queued job for you (`status: 'building'`, `claimedBy: 'mcp'`). Marks the game engine connected. |
| `get_game_plan` | `jobId` | `{ job, plan, products: ProductItem[], template: TemplateInfo \| null, gamePackage \| null }` |
| `update_build_progress` | `jobId`, `stage: 'planning'\|'generating'\|'assets'\|'testing'\|'packaging'` (schema also accepts `queued`, `ready`), `pct` (0-100), `message?` (<= 200 chars) | `{ ok: true }`. Updates the progress card in place and sends `build_progress` to the chat engine. |
| `register_game` | `jobId`, `moduleUrl?`, `gamePackage?`, `meta: { slug, version, target? }` | `{ ok: true, packageId, gamePackage, replay?, validation: { ok, score, deterministic, errors } }`. `moduleUrl` registers that module version as the template first. Package built from the plan unless `gamePackage` is given. Job status unchanged. |
| `set_preview` | Job mode: `jobId`, `previewUrl?`. Session mode: `sessionId`, `packageId?`, `gamePackage?`, `templateParams?` | Job mode: `{ ok: true, packageId, previewUrl? }`: job `ready` (100%), preview mounted in the studio, `game_ready` sent. Session mode: `{ ok: true }`, re-mounts the studio preview with tuned params. |
| `report_plan_issues` | `jobId`, `issues: { field, message, severity?, suggestion? }[]` (>= 1) | `{ ok: true }`. Job `needs_changes`, chat engine gets `plan_issues`. |
| `fail_generation` | `jobId`, `reason` | `{ ok: true }`. Job `failed`, chat engine gets `generation_failed`. |
| `register_template` | `descriptor: TemplateDescriptor`, `moduleUrl` (e.g. `/games/perfect-fill@0.2.0.js`) | `{ ok: true, template: TemplateInfo, replay }`. Loads `replay()` server-side for files under `public/games/`. |
| `register_replay` | `slugAtVersion` (`perfect-fill@0.2.0`), `moduleUrl?` (default `/games/{slugAtVersion}.js`) | `{ ok, templateId, version, moduleUrl, replay }`. Enables server-side score verification for that template. |
| `list_templates` | none | `TemplateInfo[]` (`id, version, mechanic, moduleUrl, deterministic, source: 'mock'\|'engine'`) |
| `validate_package` | `gamePackage`, `inputs?` | `{ ok, score, deterministic, errors }` |
| `simulate_play` | `packageId`, `inputs`, `claimedScore?` (default 100), `buyerId?` | `CompleteResponse` (server verdict, no browser) |
| `get_game_context` | `packageId?` or `playId?` | `GameContextSnapshot` |
| `wait_for_game_events` | `packageId?`, `playId?`, `since?`, `types?`, `timeoutMs?` (<= 25000) | `{ events: GameBusEvent[], cursor }` (`ready, started, checkpoint, ended, verdict, preview`) |
| `send_hint` | `playId`, `hint: { id, label }` | `{ ok: true, delivered: 'queued' }` |
| `get_results` | `packageId?` or `templateId?` | `{ scope, plays, started, uniqueBuyers, wins, losses, rejected, avgScore, scoreHistogram (10 buckets), consolationsTaken, vouchersIssued, vouchersRemaining }` |
| `get_play_events` | `packageId?` or `templateId?`, `since?`, `limit?` (1-1000, default 100) | `{ events: GameBusEvent[], cursor, verdicts: PlayVerdict[] }`. Non-blocking. |
| `get_play_stats` | `packageId` | `{ plays, wins, avgScore, vouchersLeft }` |

Job states: `queued -> building -> ready | needs_changes | failed`; a resubmission marks the old job `superseded`.
Progress, register, preview, issues and fail only work on `queued` / `building` jobs (else tool error `... cannot change any more`).

### Game resources and prompt

| URI | Content |
| --- | --- |
| `contract://game-context.ts` | `GameModule`, event envelope, `HostCommand`, `PlaySession`, `CompleteResponse`, `GameContextSnapshot` |
| `contract://harness-types.ts` | `GamePackage`, `GameConfig` |
| `contract://game-module.md` | How to write a template module (lifecycle, events, `replay()`, sandbox) |
| `templates://registry.json` | Registered templates |
| `feed://packages.json` | Published packages |

Prompt `integrate-game-engine` = body of `skills/game-engine/SKILL.md`. `contract://game-plan.ts` is only exposed on the
chat server; the game engine gets the plan as JSON from `get_game_plan`.

## Connected engines

`store().engineSeen.{chat,game}` is stamped by polling (`wait_for_seller_action`, any chat tool; `wait_for_game_plan`,
`wait_for_game_events`, progress/register tools). Connected = stamped within 30 s (`ENGINE_FRESH_MS`).

- Chat, `CHAT_ENGINE=mcp`: if no engine is connected, `POST /api/seller/chat` returns 503 (`chat_engine_unreachable`). No mock fallback.
- Game: the in-process mock game engine claims a queued job after 800 ms unless an external engine is connected **and**
  polled `wait_for_game_plan` within 30 s (`src/lib/server/engines/mock-game.ts`).

## Connect a coding agent

Claude Code:

```bash
claude mcp add --transport http shopee-play-chat http://localhost:3000/api/mcp/chat --header "Authorization: Bearer $MCP_TOKEN"
claude mcp add --transport http shopee-play-game http://localhost:3000/api/mcp/game --header "Authorization: Bearer $MCP_TOKEN"
```

Codex (`~/.codex/config.toml`):

```toml
[mcp_servers.shopee-play-chat]
url = "http://localhost:3000/api/mcp/chat"
bearer_token_env_var = "MCP_TOKEN"

[mcp_servers.shopee-play-game]
url = "http://localhost:3000/api/mcp/game"
bearer_token_env_var = "MCP_TOKEN"
```

Drop the header / token line when `MCP_TOKEN` is unset. Runtime engines use a local MCP client
(`@modelcontextprotocol/client` in TS, `mcp` in Python); hosted MCP tools (e.g. OpenAI's) cannot reach localhost.
Minimal client: `scripts/mcp-smoke.mjs`.
