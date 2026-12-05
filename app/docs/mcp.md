# MCP servers

Two Streamable HTTP MCP servers (stateless, `mcp-handler`), implemented in `src/lib/server/mcp/`. Tool logic lives in
`src/lib/server/tools/{chat,game}.ts`, so MCP is only a transport (the mock engine calls the same functions).

| Server | Endpoint | Client | Server name |
| --- | --- | --- | --- |
| Chat | `http://localhost:3000/api/mcp/chat` | seller chat engine (Raqmi) | `playable-commerce-chat` |
| Game | `http://localhost:3000/api/mcp/game` | game engine (Guru) | `playable-commerce-game` |

**Auth:** if `MCP_TOKEN` is set, send `Authorization: Bearer <token>`; otherwise 401 `{ error: 'unauthorized' }`. Unset = open.
**Results:** every tool returns its result as JSON text. Failures are tool errors (`isError: true`, `Error: ...`), never HTTP 500.
**Timeouts:** route `maxDuration` is 60 s; long-polls cap at 25 s.

## Chat MCP tools

| Tool | Input | Output | When |
| --- | --- | --- | --- |
| `wait_for_seller_action` | `sessionId?`, `since?` (default 0), `timeoutMs?` (<= 25000, default 20000) | `{ actions: QueuedSellerAction[], cursor }` | Your main loop. Polling marks the engine connected. |
| `get_seller_context` | `sessionId` | `{ sessionId, product, sellerGoal, draft, phase, transcript (last 10) }` | Once per action, before deciding. |
| `post_message` | `sessionId`, `text` | `{ ok }` | Assistant chat bubble. Copy only, no prices, rewards or links. |
| `show_card` | `sessionId`, `card: ChatCard` | `{ ok, cardId }` | Render survey, template_picker, customise, decision, progress or preview. Leave `cardId` empty. |
| `update_draft` | `sessionId`, `draft: SellerDraft`, `phase` | `{ ok }` | Whenever draft or phase changes. |
| `show_progress` | `sessionId`, `steps: GenerationStep[]`, `title?` | `{ ok, cardId }` | Phase `generating`. |
| `set_preview` | `sessionId`, `gamePackage` | `{ ok }` | Mount playable preview, phase becomes `preview`. Template must be registered. |
| `publish_game` | `sessionId`, `gamePackage`, `perBuyerCap?` (default 1) | `{ ok, packageId, feedPosition: 0, feedUrl }` | After the seller confirms the publish decision. Creates the voucher budget. |
| `end_turn` | `sessionId` | `{ ok }` | Always, once per action. Closes the seller's stream. |
| `simulate_seller` | `productId`, `sellerGoal`, `script: SellerAction[]`, `timeoutPerStepMs?` | `{ sessionId, phase, transcript }` | Dev test. Run your loop in parallel. `cardId: "$last"` targets the last card of that kind; `start` is prepended if missing. |

Phases: `understand`, `choose_template`, `customise`, `confirm`, `generating`, `preview`, `published`. Phase to card table: resource `contract://studio-phases.md`.

**Chat resources:** `contract://chat-cards.ts`, `contract://harness-types.ts`, `contract://studio.ts`, `contract://studio-phases.md`,
`fixtures://products.json`, `state://sessions/{sessionId}` (listable template).
**Chat prompt:** `integrate-chat-engine` (body of `skills/chat-engine/SKILL.md`).

## Game MCP tools

| Tool | Input | Output | When |
| --- | --- | --- | --- |
| `register_template` | `descriptor: TemplateDescriptor`, `moduleUrl` (e.g. `/games/perfect-fill@0.2.0.js`) | `{ ok, template: TemplateInfo, replay: boolean }` | After every new module version. Loads `replay()` server-side for files under `public/games/`. |
| `list_templates` | none | `TemplateInfo[]` | Check what is live (`source: 'engine'`). |
| `get_game_context` | `packageId?` or `playId?` | `GameContextSnapshot` | Snapshot of a package or live play. |
| `set_preview` | `sessionId`, `packageId?`, `gamePackage?`, `templateParams?` | `{ ok }` | Re-mount the studio preview with tuned params (falls back to the session draft). |
| `wait_for_game_events` | `packageId?`, `playId?`, `since?`, `types?`, `timeoutMs?` (<= 25000) | `{ events: GameBusEvent[], cursor }` | Watch `ready`, `started`, `checkpoint`, `ended`, `verdict`, `preview`. Marks the engine connected. |
| `send_hint` | `playId`, `hint: { id, label }` | `{ ok, delivered: 'queued' }` | Delivered as `host.hint` on the next events POST. Keep labels short. |
| `validate_package` | `gamePackage`, `inputs?` | `{ ok, score, deterministic, errors }` | Check params, reward and replay before preview or publish. |
| `simulate_play` | `packageId`, `inputs`, `claimedScore?` (default 100), `buyerId?` | `CompleteResponse` | Full play + complete round trip without a browser. |
| `get_play_stats` | `packageId` | `{ plays, wins, avgScore, vouchersLeft }` | Package stats. |

**Game resources:** `contract://game-context.ts`, `contract://harness-types.ts`, `contract://game-module.md`,
`templates://registry.json`, `feed://packages.json`.
**Game prompt:** `integrate-game-engine` (body of `skills/game-engine/SKILL.md`).

Contract resources are read from `src/lib/contracts/` at request time, so they match the code.

## Long-poll pattern

```
cursor = 0
loop:
  { actions, cursor } = wait_for_seller_action({ since: cursor, timeoutMs: 20000 })
  for each { sessionId, action } in actions:
    get_seller_context -> decide -> post_message / show_card / update_draft / ...
    end_turn({ sessionId })
```

- Keep the cursor in memory and pass it as `since`. Empty results after the timeout are normal: call again.
- Polling is the heartbeat: no poll for 30 s means the app uses the mock engine for new turns.
- `wait_for_game_events` works the same way with its own cursor.
- Use a local MCP client (`@modelcontextprotocol/client` in TS, `mcp` in Python). Hosted MCP tools (for example OpenAI's) cannot reach localhost. Minimal client: `scripts/mcp-smoke.mjs`.

## Connect a coding agent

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

Drop the header or token setting when `MCP_TOKEN` is unset. Check with `node scripts/mcp-smoke.mjs`.
