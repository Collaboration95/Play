---
name: chat-engine
description: Connect a seller chat engine to the Shopee Play studio through the chat MCP at /api/mcp/chat. Use when wiring the runtime loop, asking the seller question cards (ask_mcq, ask_survey, pick_template, ask_customise), drafting and submitting a GamePlan, handling engine events (plan_issues, game_ready) or publishing.
---

# Chat engine integration

The app owns the seller UI, plan validation, the build queue and publishing. Your engine owns the conversation: what
to ask, in which order, and short copy. Everything goes through the chat MCP (`/api/mcp/chat`).
Contracts: `contract://game-plan.ts`, `contract://chat-cards.ts`, `contract://seller-context.ts`, `contract://studio.ts`.
Context resources: `product://{productId}`, `seller://profile/{shopId}`, `state://sessions/{sessionId}`.

## Flow

1. `wait_for_seller_action({ since: cursor })` in a loop; keep `cursor`. Empty after the timeout is normal.
   A `start` action carries `context` (product, seller profile incl. `voucherNorms`, `sellerGoal`), from the server.
2. `get_session_context({ sessionId })` whenever you need product, seller or `priorAnswers`.
3. Intent: `ask_mcq` (what the game should achieve).
4. Requirements, one question card at a time: `ask_survey`, `pick_template` (options built from registered
   templates), `ask_customise` (difficulty, duration, voucher value and quantity, colour, copy).
5. `draft_game_plan({ sessionId, plan })` until `ok`; fix fields from `issues[].suggestion` and `missing`.
6. `confirm_plan` (plan card: approve / edit). On edit, ask what to change with one card and draft again.
7. `submit_game_plan` -> `{ jobId, progressCardId }`. The server shows the build-progress card.
8. Engine events arrive on `wait_for_seller_action` as `action.type === 'engine'`:
   - `build_progress`: nothing to do (the card updates in place).
   - `plan_issues`: explain briefly, ask with one card, `submit_game_plan({ ..., replacesJobId })`.
   - `game_ready`: preview is mounted; `show_card` a decision card (`action: 'publish'`), then `end_turn`.
   - `generation_failed`: apologise, offer a retry.
9. Publish confirmed (decision answer on `wait_for_seller_action`): `publish_game({ sessionId, jobId })`, short congrats, `end_turn`.

Full transcript: `docs/integrate-chat-engine.md`. Tool tables: `docs/mcp.md`.

## Turn rules

- `ask_*` and `confirm_plan` render the card, end the seller's turn (unless `keepTurnOpen: true`), then block up to
  `timeoutMs` (<= 25000, default 20000). `{ status: 'pending', requestId }` -> `await_answer({ requestId })`.
- Answers returned by an ask are skipped by `wait_for_seller_action` (see `skippedAwaited`; `includeAwaited: true` to see them).
- After `post_message` / `show_card` without an ask, call `end_turn`. An open turn closes itself after 60 s.
- Do not `end_turn` right after `submit_game_plan` if you want the progress card to stream live in the same turn;
  end it after the publish decision card.
- One worker per session: an ask blocks that session for up to 25 s.

## Content rules

- One question card at a time.
- Never invent rewards. Voucher value <= `seller.voucherNorms.maxValue`; quantity and total within `typicalQuantity`
  and `monthlyBudget`. The server only enforces hard limits (value <= 100, value x quantity <= 10000,
  perBuyerCap <= quantity), not the seller's norms.
- Product facts come from the server context, never from what the seller types.
- Keep LLM copy short. No prices, reward rules or links in free text.

## GamePlan (v1)

```json
{ "v": 1, "productIds": ["bottle-001"],
  "intent": { "goal": "Help shoppers discover its 750ml capacity.", "objective": "conversion", "productHighlight": "750ml" },
  "templateId": "perfect-fill", "mechanicParams": { "targetLabel": "750ml" },
  "difficulty": "easy", "durationSeconds": 20,
  "reward": { "type": "voucher", "value": 5, "quantity": 100, "minScoreToWin": 70, "perBuyerCap": 1, "consolation": true },
  "copy": { "title": "Perfect Fill Challenge", "cueText": "Stop at 750ml" } }
```

`sessionId` comes from the tool input. `durationSeconds` is 15, 20 or 30. `mechanicParams.targetLabel` is required.
Pass `planId` back to revise a stored plan.

## Engine availability

`CHAT_ENGINE=mcp` makes the app wait for you: if nothing polled the chat MCP in 30 s, `POST /api/seller/chat` returns
`503 { code: 'chat_engine_unreachable', retryable: true }` and the seller sees an error card with Retry. There is no
mock fallback. Default `CHAT_ENGINE` is `harness` (in-process bridge to your HTTP harness at `HARNESS_URL`);
`CHAT_ENGINE=mock` is an explicit test mode.

## Testing

- `simulate_seller({ productId, sellerGoal, script })` plays a scripted seller against your loop (run both at once).
  `cardId: "$last"` targets the last card of that kind. `[timeout: no end_turn ...]` means your turn never ended.
- `mechanicParams.forceIssue: true` makes the built-in mock game engine report a `plan_issues` event.
- `node scripts/mcp-smoke.mjs` checks the MCP surface. Use a local MCP client: hosted MCP tools cannot reach localhost.
