# Architecture

## Layers

| Layer | Owner | Role |
| --- | --- | --- |
| App (this repo, `app/`) | hub | Seller and buyer UI, HTTP API, in-memory state, session bus, verdicts, two MCP servers. Glue only: it never decides chat content or game rules. |
| Chat engine | Raqmi | Owns the seller conversation: picks phase, card and options; writes copy. Connects as an MCP client of `/api/mcp/chat`, or via the in-process harness bridge. |
| Game engine | Guru | Ships template modules (`public/games/*.js`) with a pure `replay()`. Registers them over `/api/mcp/game`; can watch live plays and send hints. |

Built-in fallbacks: `src/lib/server/engines/mock-chat.ts` (scripted chat engine) and `src/lib/game/mock-modules.ts` (one mock GameModule per template).

```
 Seller browser                         Buyer browser
 /seller/studio (useChat)               /games (feed + GameHost)
      | POST /api/seller/chat                | POST /api/play, /api/play/{id}/events, /api/complete
      v                                      v
 +--------------------------------------------------------------+
 | App (Next.js route handlers)                                  |
 |   bus.ts: actions queue  <->  StudioEvents per session        |
 |           game events queue                                   |
 |   store.ts: products, sessions, packages, plays, vouchers     |
 |   play.ts: issue play, verdict, replay check, tries           |
 |   tools/chat.ts, tools/game.ts (one implementation)           |
 |     ^ in-process            ^ MCP transport                   |
 |  mock-chat / harness-bridge   /api/mcp/chat   /api/mcp/game   |
 +----------|-------------------------|---------------|----------+
            | HTTP                    |               |
     seller harness (Raqmi)    chat engine (Raqmi)  game engine (Guru)
     HARNESS_URL/api/seller/*  MCP client           MCP client
```

## Session bus (`src/lib/server/bus.ts`)

Lives on `globalThis` (survives dev hot reload).

| Queue | Direction | Producer | Consumer |
| --- | --- | --- | --- |
| Seller actions (`QueuedSellerAction`, global `seq`, last 500 kept) | seller to engine | `pushAction` from `/api/seller/chat` | MCP engines long-poll `wait_for_seller_action`; in-process engines subscribe with `onAction` |
| Studio events (`StudioEvent`, per session) | engine to seller | `emit` from `tools/chat.ts` | the open `/api/seller/chat` stream (`subscribe`); events with no listener go to a backlog flushed on next subscribe |
| Game events (`GameBusEvent`, global `seq`, last 1000 kept) | app to game engine | `/api/play/{id}/events`, `complete()`, preview steering | `wait_for_game_events` |

Long-polls cap at 25 s and return `{ ..., cursor }`; pass the cursor back as `since`.

## Seller turn flow

1. Studio page (`useChat` with `DefaultChatTransport`) POSTs `/api/seller/chat` with `{ messages, sessionId, action }`. First action is `{ type: 'start', productId, sellerGoal }`.
2. On `start` the route creates the `StudioSession` and picks its engine (`selectChatEngine`). It appends the seller line to the transcript.
3. The route subscribes to the session's events, then `pushAction` puts the action on the bus.
4. The engine (mock, harness bridge, or MCP client) reads context and calls chat tools: `post_message`, `show_card`, `update_draft`, `show_progress`, `set_preview`, `publish_game`.
5. Each `StudioEvent` becomes a part on the AI SDK UI message stream: text parts, `data-card`, `data-draft`, `data-preview`, `data-published`.
6. `end_turn` emits `end` and the stream finishes. If no `end_turn` arrives within 60 s, the stream closes with "Still working, I'll continue on your next message."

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

## Engine selection and fallbacks (`src/lib/server/engines/select.ts`)

| `CHAT_ENGINE` | New session engine | Fallback |
| --- | --- | --- |
| `harness` (default, also when unset) | `harness` if `{HARNESS_URL}/health` answers ok (healthy result cached 30 s, failure 5 s) | mock, with a note posted to the seller; the server logs the fallback once |
| `mock` | mock | none needed |
| `mcp` | `mcp` if an engine called `wait_for_seller_action` in the last 30 s | mock; an existing `mcp` session also switches to mock if the engine goes stale |

The engine is fixed per session at `start`, except the `mcp` to mock switch. Games: a template registered via `register_template` replaces the mock module for that id; if loading the module fails in the browser, the mock is used. `GAME_ENGINE` is only reported by `/api/demo/status`. Engine connected = polled within 30 s (`engineConnected`).
