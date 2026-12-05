# Shopee Play: engine handoff

The app (`app/`) is the hub: seller studio, buyer feed, HTTP API, plan validation, build queue, verdicts and two MCP
servers. Engines are MCP clients of the app (or, for chat today, an HTTP harness the app calls).

| who | connects to | read first |
| --- | --- | --- |
| Raqmi (seller chat engine) | `http://localhost:3000/api/mcp/chat` (target); HTTP harness at `HARNESS_URL` (today) | [docs/integrate-chat-engine.md](docs/integrate-chat-engine.md), `skills/chat-engine/SKILL.md` (MCP prompt `integrate-chat-engine`) |
| Guru (game engine) | `http://localhost:3000/api/mcp/game` | [docs/integrate-game-engine.md](docs/integrate-game-engine.md), `skills/game-engine/SKILL.md` (MCP prompt `integrate-game-engine`) |

Tool, resource and prompt tables: [docs/mcp.md](docs/mcp.md). HTTP routes: [docs/api.md](docs/api.md).

## Current state

- **Chat:** `CHAT_ENGINE` defaults to `harness` (in-process bridge, `src/lib/server/engines/harness-bridge.ts`, to
  Raqmi's harness at `HARNESS_URL`, default `http://localhost:3001`). **No mock fallback**: if the engine is
  unavailable, `POST /api/seller/chat` returns `503 { error, code: 'chat_engine_unreachable', retryable: true }` and
  the studio shows an error card with Retry. `CHAT_ENGINE=mcp` waits for an external engine (503 if none polled in
  30 s). `CHAT_ENGINE=mock` is explicit opt-in (used by `smoke-api`).
- **Chat MCP flow** (recommended for Raqmi): `wait_for_seller_action` -> `get_session_context` -> `ask_mcq` ->
  `ask_survey` / `pick_template` / `ask_customise` (one card at a time) -> `draft_game_plan` -> `confirm_plan` ->
  `submit_game_plan` -> engine events (`build_progress`, `plan_issues`, `game_ready`, `generation_failed`) ->
  `publish_game({ jobId })` -> `end_turn`. Context (product + seller profile) always comes from the server.
- **Game MCP flow** (Guru): `wait_for_game_plan` -> `get_game_plan` -> `update_build_progress` -> (`validate_package`,
  `simulate_play`) -> `register_game` -> `set_preview({ jobId })` -> seller publishes in chat -> buyer feed ->
  `get_results` / `get_play_events`. Or `report_plan_issues` / `fail_generation`. `register_replay` enables
  server-side score verification.
- **Game stand-in:** the in-process mock game engine builds queued jobs when no external engine is connected and
  polling `wait_for_game_plan` (30 s window). Mock template modules play any template without a registered module.
- **Vouchers** are issued only by the app's `POST /api/complete` (server verdict, budgets, per-buyer cap).
- `GET /api/demo/status`: `chatEngine`, `chatEngineConnected`, `harnessUrl?`, `harnessReachable?`, `chatEngineError?`,
  `gameEngine`, `gameEngineConnected`, `packages`, `plays`. The `/demo` page shows it and has Reset demo.

## Run (harness + app)

```bash
# 1. Raqmi's harness: branch feat/seller-studio-integration-rebased
cd prototypes/seller-harness && npm i && MOCK_OPENAI=true PORT=3001 npm start     # drop MOCK_OPENAI for live OpenAI

# 2. App
cd prototypes/app && npm install && cp .env.example .env.local   # set MCP_TOKEN if others can reach the app
npm run dev                                           # http://localhost:3000, CHAT_ENGINE defaults to harness
```

`/` has two buttons: Seller (`/seller-centre`) and Buyer (`/games`). Without the harness, the studio shows the
"Chat engine unreachable" card; start the harness and press Retry. Windows: if npm installed Linux binaries, run
`npm install --os=win32 --cpu=x64`.

Seed data (`POST /api/demo/reset` restores it): seller HydroMei Official Store (Shopee Mall, owner Mei; one constant,
`MEI_SHOP_NAME` in `src/lib/mock-data.ts`), hero product `bottle-001` "750ml Water Bottle (BPA Free)" RM30.00 (4.9,
2.3k sold, 8 images), buyer Aina. Feed has three live games: Perfect Fill on the 750ml bottle (Win RM5 off), Cap Toss
on the orange cap (Win RM3 off), Case Match on the purple phone case (Win RM5 off). Seller defaults: goal "Help
shoppers discover its 750ml capacity.", Perfect Fill, 20 s, Easy, RM5 off voucher.

MCP auth: if `MCP_TOKEN` is set, send `Authorization: Bearer <token>`. Unset = open (localhost).

## Smokes

| Command | Needs |
| --- | --- |
| `node scripts/smoke-api.mjs http://localhost:3000` | App started with `CHAT_ENGINE=mock npm run dev` (it checks `chatEngine === 'mock'`) |
| `node scripts/smoke-harness.mjs http://localhost:3000` | Harness on `HARNESS_URL`, app with default `CHAT_ENGINE` |
| `node scripts/mcp-smoke.mjs http://localhost:3000` | App running; lists tools, resources and prompts on both MCP servers and calls a few (`MCP_TOKEN` env sent as bearer) |
| `node scripts/register-sample-game.mjs http://localhost:3000` | App running; registers `perfect-fill@0.2.0`, validates, simulates a win and a rejected cheat |
| `node scripts/test-replay.mjs` | Nothing; replay determinism of the reference module |

## For Raqmi (chat)

1. Point new work at `/app` and the chat MCP. The harness's own studio UI is superseded by `/app` (being ported).
2. Harness branch `feat/seller-studio-integration-rebased` (on current main): `/api/seller/discover` powers the first
   questions (the bridge renders them as mcq cards); harness `POST /api/feed/:id/complete` now returns 410.
3. **Ask:** accept `sellerProfile` on `discover` / `suggest`. The bridge sends the server-side `product` and
   `sellerProfile` there.
4. Move the conversation onto the chat MCP flow above with `CHAT_ENGINE=mcp`: one question card at a time, never
   invent rewards (respect `seller.voucherNorms`; the server enforces only hard limits), the server validates the plan,
   keep LLM copy short. Worked transcript: [docs/integrate-chat-engine.md](docs/integrate-chat-engine.md).
5. Test the `plan_issues` path with `mechanicParams.forceIssue: true` (mock game engine) and use `simulate_seller`.

## For Guru (game)

1. Poll `wait_for_game_plan` and build jobs end to end (progress -> `register_game` -> `set_preview`). While you
   poll, the mock game engine leaves jobs to you.
2. Use `report_plan_issues` with a legal `suggestion` when a plan cannot be built; you get the resubmission as a new job.
3. Ship modules as `public/games/{template}@{version}.js` with a pure `replay()`; register with `register_template` /
   `register_game { moduleUrl }` / `register_replay`. Reference: `public/games/perfect-fill@0.2.0.js`.
4. Read results with `get_results` / `get_play_events`. Job transcript: [docs/integrate-game-engine.md](docs/integrate-game-engine.md).

## Connect a coding agent

```bash
claude mcp add --transport http shopee-play-chat http://localhost:3000/api/mcp/chat --header "Authorization: Bearer $MCP_TOKEN"
claude mcp add --transport http shopee-play-game http://localhost:3000/api/mcp/game --header "Authorization: Bearer $MCP_TOKEN"
```

Codex config and runtime client notes: [docs/mcp.md](docs/mcp.md). Runtime engines need a local MCP client
(`@modelcontextprotocol/client`, Python `mcp`); hosted MCP tools cannot reach localhost.
