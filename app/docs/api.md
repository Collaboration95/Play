# HTTP API

Types live in `src/lib/contracts/api.ts` (and `game-context.ts`, `buyer.ts`, `studio.ts`). Browser helpers: `src/lib/game/api.ts`.
All bodies are JSON. Buyer routes identify the buyer by the `pc_buyer` cookie (httpOnly, 30 days), set on first use.
Errors are `{ error: string }` with the status below.

## Summary

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/products` | Demo products |
| GET | `/api/feed` | Published games for the buyer feed |
| GET | `/api/templates` | Registered game templates |
| POST | `/api/play` | Issue a play session |
| GET | `/api/play/status?packageId=` | Tries and consolation for this buyer |
| POST | `/api/play/{playId}/events` | Sampled live events; returns hints |
| POST | `/api/complete` | Submit game end; returns server verdict |
| POST | `/api/consolation` | Take the RM1 consolation voucher |
| GET | `/api/vouchers?productId=` | Buyer's vouchers |
| POST | `/api/seller/chat` | Seller studio turn (AI SDK UI message stream) |
| GET | `/api/demo/status` | Engine status and counters |
| POST | `/api/demo/reset` | Reset demo state |
| GET, POST, DELETE | `/api/mcp/chat`, `/api/mcp/game` | MCP servers, see [mcp.md](mcp.md) |

## Catalogue

**GET /api/products** -> `UIProduct[]` (`ProductItem` plus optional `emoji`, `gradient`, `seller`, `stock`).

**GET /api/feed** -> `{ items: FeedItem[] }`. Only `status: 'published'` packages. Seller-published first (newest first), then seeds.
`FeedItem = { pkg: GamePackage, plays, rewardRemaining: number | null, seed?: boolean }` (`null` = no reward).

**GET /api/templates** -> `TemplateInfo[]`: `{ id, version, mechanic, moduleUrl | null, deterministic, source: 'mock' | 'engine' }`.

## Play

**POST /api/play** `{ packageId }` -> `PlaySession { playId, packageId, seed, issuedAt, expiresAt, pkg }`.
`expiresAt` = now + `durationSeconds` + 60 s.

| Status | Body |
| --- | --- |
| 400 | `{ error: 'packageId is required' }` |
| 404 | unknown packageId |
| 409 | `{ error: 'no_tries_left', message: 'No tries left for this game' }`: 3 tries used, consolation taken, or already won |

**GET /api/play/status?packageId=** -> `{ tries: { used, max, left }, consolation: { available, label, value }, won }`. 400 if missing, 404 if unknown.

**POST /api/play/{playId}/events** `{ events: { type: 'ready' | 'started' | 'checkpoint', data? }[] }` -> `{ hints: { id, label }[] }`.
At most 20 events per call, other types ignored. Events go to the game bus. Hints are returned once, then cleared. 404 unknown playId.
GameHost sends at most once per second.

**POST /api/complete** `{ playId, ended }` where `ended` is the `game.ended` payload (`outcome`, `score`, `metrics`, `inputs`, `durationMs`).
Returns `CompleteResponse`:

```ts
{ playId, verifiedOutcome: 'win' | 'lose' | 'rejected', verifiedScore,
  rejectReason?, reward?: { status: 'issued' | 'none', voucherCode?, label?, simulated: true },
  tries?: { used, max, left }, consolation?: { available, label, value } }
```

| `rejectReason` | When | Outcome |
| --- | --- | --- |
| `play_used` | playId already completed | rejected |
| `play_expired` | after `expiresAt` | rejected |
| `too_fast` | `completed` in under 3000 ms | rejected |
| `replay_mismatch` | claimed score > replay score + 5 | rejected (verifiedScore = replay score) |
| `budget_exhausted` | win but no vouchers left | win, reward `none` |
| `already_rewarded` | win but buyer hit per-buyer cap | win, reward `none` |

Win = `outcome: 'completed'`, voucher reward, and verified score >= `reward.minScoreToWin`. Only win or lose consume a try.
Voucher codes start `PC-`. Errors: 400 missing fields, 404 unknown playId.

**POST /api/consolation** `{ packageId }` -> `{ voucher: Voucher }`. RM1 off (code `PCC-...`), 7 day expiry, simulated. Ends the buyer's tries.
Eligible after at least one miss, with a voucher reward, not won, not already taken. 400 missing, 404 unknown, 409 `{ error: 'not_eligible' }`.

**GET /api/vouchers?productId=** -> `{ vouchers: Voucher[] }` (all of the buyer's vouchers if `productId` is omitted).
`Voucher = { code, packageId, productId, label, value, currency, expiresAt, simulated: true }`.

## Seller studio

**POST /api/seller/chat** body `{ messages, sessionId, action }` (AI SDK `useChat` plus `StudioChatBody`).

| `action` | Shape |
| --- | --- |
| start (first action of a session) | `{ type: 'start', productId, sellerGoal }` |
| text | `{ type: 'text', text }` |
| card answer | `{ type: 'card', answer: CardAnswer }` (mcq, questionnaire, form, plan, template_picker, decision, survey, customise) |

Response: AI SDK UI message stream, one assistant message per turn: text parts plus data parts `data-card` (`ChatCard`),
`data-draft` (`{ draft, phase }`), `data-preview` (`GamePackage`), `data-published` (`{ packageId, feedPosition }`).
Closes on the engine's end of turn (`end_turn`, or automatically after an `ask_*` card) or after 60 s with
"Still working, I'll continue on your next message." The session's engine is fixed at `start` (`CHAT_ENGINE`).

| Status | When |
| --- | --- |
| 400 | `sessionId` or `action` missing, or `action.type: 'engine'` (engine events come from the game layer only) |
| 404 | unknown sessionId with a non-start action, or unknown productId on start |
| 503 | `{ error, code: 'chat_engine_unreachable', retryable: true }`: the session's chat engine is unavailable (`harness`: `{HARNESS_URL}/health` fails; `mcp`: no engine polled `/api/mcp/chat` in 30 s). No mock fallback: the studio shows an error card with Retry. |

## Demo

**GET /api/demo/status** -> `{ chatEngine: 'mock'|'mcp'|'harness', chatEngineConnected, harnessUrl?, harnessReachable?, chatEngineError?, gameEngine: 'mock'|'mcp', gameEngineConnected, packages, plays }`.
`chatEngine` is `CHAT_ENGINE` (default `harness`). `chatEngineConnected` = that engine can serve a turn now; otherwise
`chatEngineError` carries the same seller-facing text as the 503. `harnessUrl` / `harnessReachable` only when `chatEngine` is `harness`.

**POST /api/demo/reset** -> `{ ok: true }`. Clears bus and store, re-seeds, re-attaches the in-process engines.
