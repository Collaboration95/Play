# Architecture

## Layers

| Layer | Owner | Role |
| --- | --- | --- |
| App (this repo, `app/`) | hub | Shopee Play seller and buyer UI, HTTP API, state, session bus, GamePlan validation and job queue, verdicts, two MCP servers. It never decides chat content or game rules. |
| Chat engine | Raqmi | Owns the seller conversation: asks question cards, drafts and submits the GamePlan, publishes; writes copy. Connects as an MCP client of `/api/mcp/chat` (target), or today via the in-process harness bridge. |
| Game engine | Guru | Builds games from queued GamePlans (`wait_for_game_plan` ... `set_preview`), ships template modules (`public/games/*.js`) with a pure `replay()`, reads results. MCP client of `/api/mcp/game`. |

Built-in stand-ins: `src/lib/server/engines/mock-chat.ts` (scripted chat engine, only with `CHAT_ENGINE=mock`), `src/lib/server/engines/mock-game.ts` (builds queued jobs when no external game engine is polling) and `src/lib/game/mock-modules.ts` (one mock GameModule per template).

```
 Seller browser                         Buyer browser
 /seller/studio (useChat)               /games (feed + GameHost)
      | POST /api/seller/chat                | POST /api/play, /api/play/{id}/events, /api/complete
      v                                      v
 +--------------------------------------------------------------+
 | App (Next.js route handlers)                                  |
 |   bus.ts: actions queue  <->  StudioEvents per session        |
 |           game events queue                                   |
 |   store.ts: products, sessions, plans, jobs, packages, plays  |
 |   jobs.ts: GamePlan validation + generation job queue         |
 |   play.ts: issue play, verdict, replay check, tries           |
 |   tools/chat.ts, tools/game.ts (one implementation)           |
 |     ^ in-process            ^ MCP transport                   |
 |  mock-chat / harness-bridge / mock-game  /api/mcp/chat|game   |
 +----------|-------------------------|---------------|----------+
            | HTTP                    |               |
     seller harness (Raqmi)    chat engine (Raqmi)  game engine (Guru)
     HARNESS_URL/api/seller/*  MCP client           MCP client
```

## Session bus (`src/lib/server/bus.ts`)

Lives on `globalThis` (survives dev hot reload).

| Queue | Direction | Producer | Consumer |
| --- | --- | --- | --- |
| Seller actions (`QueuedSellerAction`, global `seq`, last 500 kept) | seller (and game layer) to chat engine | `pushAction` from `/api/seller/chat`; `jobs.ts` pushes `{ type: 'engine', event }` | MCP engines long-poll `wait_for_seller_action`; in-process engines subscribe with `onAction`. A card answer for a pending `ask_*` resolves that ask and is skipped by `wait_for_seller_action` by default |
| Studio events (`StudioEvent`, per session) | engine to seller | `emit` from `tools/chat.ts` | the open `/api/seller/chat` stream (`subscribe`); events with no listener go to a backlog flushed on next subscribe |
| Game events (`GameBusEvent`, global `seq`, last 1000 kept) | app to game engine | `/api/play/{id}/events`, `complete()`, preview steering | `wait_for_game_events` |

Long-polls cap at 25 s and return `{ ..., cursor }`; pass the cursor back as `since`.

## Seller turn flow

1. Studio page (`useChat` with `DefaultChatTransport`) POSTs `/api/seller/chat` with `{ messages, sessionId, action }`. First action is `{ type: 'start', productId, sellerGoal }`.
2. On `start` the route creates the `StudioSession` and picks its engine (`selectChatEngine`). If that engine is unavailable it returns 503 `chat_engine_unreachable` (also checked on every later action). It appends the seller line to the transcript.
3. The route subscribes to the session's events, then `pushAction` puts the action on the bus.
4. The engine (harness bridge, MCP client, or mock) reads context and calls chat tools: `ask_*`, `draft_game_plan`, `confirm_plan`, `submit_game_plan`, `post_message`, `show_card`, `publish_game`, `end_turn`.
5. Each `StudioEvent` becomes a part on the AI SDK UI message stream: text parts, `data-card`, `data-draft`, `data-preview`, `data-published`.
6. `end_turn` (or an `ask_*` card) emits `end` and the stream finishes. If none arrives within 60 s, the stream closes with "Still working, I'll continue on your next message." Events emitted while no stream is open are backlogged and flushed on the next request.

## Generation jobs (`src/lib/server/jobs.ts`)

1. `submit_game_plan` validates the GamePlan (`contract://game-plan.ts`), stores it, creates a `GenerationJob` (`queued`) and emits the build-progress card (`cardId = job.progressCardId`).
2. The game engine claims it with `wait_for_game_plan` (`building`). If no external engine is polling, `engines/mock-game.ts` claims it after 800 ms.
3. `update_build_progress` re-emits the same progress card and pushes `build_progress` to the chat engine.
4. `register_game` builds/attaches the GamePackage; `set_preview({ jobId })` sets `ready`, mounts the studio preview and pushes `game_ready`.
5. `report_plan_issues` -> `needs_changes` + `plan_issues`; the chat engine resubmits with `replacesJobId` (old job `superseded`, same progress card). `fail_generation` -> `failed` + `generation_failed`.
6. The chat engine's `publish_game({ jobId })` publishes the job's package to the top of the feed and creates the voucher budget.

## Buyer hot path (no LLM)

1. Feed loads `GET /api/feed`; `GameHost` resolves the module (`src/lib/game/registry.ts`: registered `moduleUrl` wins, else mock).
2. When the slide is active, `POST /api/play` issues a single-use `PlaySession` (seed, expiry, pkg). 409 `no_tries_left` if the buyer is out of tries.
3. Host sends `host.init`, then `host.start` after `autoStartMs`; pauses and resumes when the slide goes inactive.
4. Sampled events (`ready`, `started`, latest `checkpoint`) POST to `/api/play/{playId}/events` at most once per second; queued hints come back as `host.hint`.
5. On `game.ended` the host POSTs `/api/complete`. The server checks single use, expiry, `too_fast` (< 3 s), runs the registered `replay()` (mismatch if claim > replay + 5), then decides win (`completed` and score >= `minScoreToWin`), budget and per-buyer cap, and issues the voucher.
6. Host shows the verdict; tries and consolation come from the verdict. `POST /api/consolation` gives RM1 off and ends tries.

Studio previews (`mode="preview"`) use a local session and never call the server.

## State (`src/lib/server/store.ts`)

All in memory on `globalThis`: products, studio sessions, packages (with plays and `seed` flag), templates, plays, voucher budgets, vouchers per buyer, attempts per buyer and package (max 3 tries), and `engineSeen` timestamps. Buyer identity is the `pc_buyer` cookie. `POST /api/demo/reset` clears bus and store and re-runs the seed (3 products, 3 templates, 3 seed packages `pkg-seed-bottle`, `pkg-seed-cap`, `pkg-seed-case`). A server restart also resets everything, including engine template registrations.

## Engine selection (`src/lib/server/engines/select.ts`)

No mock fallback. The engine is fixed per session at `start`.

| `CHAT_ENGINE` | Session engine | Unavailable when | Then |
| --- | --- | --- | --- |
| `harness` (default, also when unset) | in-process bridge to `HARNESS_URL` | `{HARNESS_URL}/health` fails (healthy result cached 30 s, failure 5 s) | 503 `chat_engine_unreachable` |
| `mcp` | external MCP client | no chat MCP call in the last 30 s | 503 `chat_engine_unreachable` |
| `mock` | built-in scripted engine (explicit opt-in, used by `smoke-api`) | never | |

Games: a template registered via `register_template` replaces the mock module for that id; if loading the module fails in the browser, the mock is used. The mock game engine builds queued jobs unless an external engine is connected and polled `wait_for_game_plan` within 30 s. `GAME_ENGINE` is only reported by `/api/demo/status`. Engine connected = polled within 30 s (`engineConnected`).

## Data (SQLite)

State lives in SQLite through Node's built-in `node:sqlite` (Node >= 22.13; no native build). File: `DATABASE_URL` (a path) or `prototypes/app/data/shopee-play.db` (gitignored). One key/JSON-value table per store map (`src/lib/server/db/`), versioned with `PRAGMA user_version`; `store()` keeps its Map API, in-place edits are flushed every 500 ms and on exit. An empty database is migrated and seeded on first request; `POST /api/demo/reset` or `npm run db:seed` (app running) wipes and reseeds: 8 products across HydroMei Official Store (`shop-demo`, Shopee Mall, owner Mei, default seller; hero `bottle-001` "750ml Water Bottle (BPA Free)", RM30.00, rating 4.9, 2.3k sold, 8 images) and UrbanNest Lifestyle (`shop-mall`, Preferred), buyer Aina, three live feed games (Perfect Fill on the light blue 750ml bottle, Win RM5 off; Cap Toss on the orange cap, Win RM3 off; Case Match on the purple phone case, Win RM5 off), an ended game, a draft plan, a generating job and a ready job. The shop name is one constant: `MEI_SHOP_NAME` in `src/lib/mock-data.ts`. The bus and long-poll waiters stay in memory.
