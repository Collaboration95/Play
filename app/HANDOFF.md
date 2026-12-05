# Engine handoff: chat MCP and game MCP

The app exposes two MCP servers (Streamable HTTP, stateless). Your engine is an MCP client of the app.

| who | endpoint | skill to read first |
| --- | --- | --- |
| Raqmi (seller chat engine) | `http://localhost:3000/api/mcp/chat` | `skills/chat-engine/SKILL.md` (also MCP prompt `integrate-chat-engine`) |
| Guru (game engine) | `http://localhost:3000/api/mcp/game` | `skills/game-engine/SKILL.md` (also MCP prompt `integrate-game-engine`) |

Contracts are served as resources (`contract://...`), read live from `src/lib/contracts/`.

## Run the app

```bash
cd app && cp .env.example .env.local   # set MCP_TOKEN if the app is reachable by others
npm run dev                            # http://localhost:3000
node scripts/mcp-smoke.mjs             # lists tools/resources and calls a few (MCP_TOKEN env is sent as bearer)
```

Auth: if `MCP_TOKEN` is set, send `Authorization: Bearer <token>`. Unset = open (localhost demo).

## Connect your coding agent (to read contracts and skills)

Claude Code:

```bash
claude mcp add --transport http playable-chat http://localhost:3000/api/mcp/chat --header "Authorization: Bearer $MCP_TOKEN"
claude mcp add --transport http playable-game http://localhost:3000/api/mcp/game --header "Authorization: Bearer $MCP_TOKEN"
```

Codex (`~/.codex/config.toml`):

```toml
[mcp_servers.playable-chat]
url = "http://localhost:3000/api/mcp/chat"
bearer_token_env_var = "MCP_TOKEN"

[mcp_servers.playable-game]
url = "http://localhost:3000/api/mcp/game"
bearer_token_env_var = "MCP_TOKEN"
```

Then ask your agent: "Read the integrate-chat-engine prompt (or integrate-game-engine) and the contract resources, then wire my engine."

## Connect your runtime engine

Use a local MCP client (`@modelcontextprotocol/client` in TS, `mcp` in Python) with Streamable HTTP. Do not use
OpenAI's hosted MCP tool: OpenAI's servers cannot reach localhost. See `scripts/mcp-smoke.mjs` for a minimal client.

- Chat engine: loop on `wait_for_seller_action`, keep the cursor, end every action with `end_turn`.
  Test with `simulate_seller`.
- Game engine: put `public/games/{template}@{version}.js`, call `register_template`, check with `validate_package`
  and `simulate_play`, then open `/games?start=<packageId>`.

## Mock fallback

`CHAT_ENGINE=harness|mock|mcp` (default `harness`), `GAME_ENGINE=mock|mcp` in `.env.local`. With `harness`, if the
harness `/health` fails the built-in mock engine answers the seller; with `mcp`, the same happens if no chat engine
polled in the last 30s. Either way the demo never hangs.

## Reference module (game engine)

`public/games/perfect-fill@0.2.0.js` is a complete external GameModule with a pure `replay()`. Registering it
over MCP also registers its replay on the server (`src/lib/server/replay-loader.ts`, hooked in
`src/lib/server/tools/game.ts` `registerTemplate`). Details in `skills/game-engine/SKILL.md`.

```bash
node scripts/test-replay.mjs              # replay determinism
npm run dev
node scripts/register-sample-game.mjs     # register_template, validate_package, simulate_play (win + rejected cheat)
```

Then open `http://localhost:3000/games?start=pkg-seed-bottle`.

## Run against the harness

The studio runs on Raqmi's real seller harness (`seller-harness/` on `feat/seller-harness`) by default, with the mock as fallback.
`src/lib/server/engines/harness-bridge.ts` maps studio actions to `/api/seller/{suggest,refine,generate,publish}`
and renders results with the same cards as the mock.

```bash
cd seller-harness && npm i && MOCK_OPENAI=true PORT=3001 npm start     # drop MOCK_OPENAI for live OpenAI
cd app && npm run dev                                                   # CHAT_ENGINE defaults to harness, HARNESS_URL to :3001
node scripts/smoke-harness.mjs http://localhost:3000                   # start -> publish -> feed -> play -> voucher
```

If `/health` fails, new sessions use the mock and the first message says so. `/api/demo/status` reports
`harnessUrl`, `harnessReachable`, `activeChatEngine` and `chatFallback`. Known harness gaps (worked around in the bridge): `sellerGoal` is frozen after
suggest (survey answers go in as a refine message), and an overrides-only refine is a 400 (template picks also send
"Use <Template>."). Restarting the harness loses sessions; the bridge re-suggests once on 404.
