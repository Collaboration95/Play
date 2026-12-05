---
name: chat-engine
description: Connect a seller chat engine (seller-harness) to the Shopee Playable Commerce studio through the chat MCP at /api/mcp/chat. Use when wiring the runtime loop, choosing which card to show, mapping the existing suggest/refine/generate/publish endpoints, or testing with simulate_seller.
---

# Chat engine integration

The app owns the seller UI. Your engine owns the conversation. They talk only through the chat MCP
(`/api/mcp/chat`). Contracts: `contract://chat-cards.ts`, `contract://studio.ts`, `contract://harness-types.ts`,
`contract://studio-phases.md`. Live session JSON: `state://sessions/{sessionId}`.

## Runtime loop

```
cursor = 0
loop:
  { actions, cursor } = wait_for_seller_action({ since: cursor, timeoutMs: 20000 })
  for each { sessionId, action } in actions:
    ctx = get_seller_context({ sessionId })            # product, sellerGoal, draft, phase, transcript
    decide (harness, deterministic) -> phase, card, draft
    write copy (LLM, optional) -> text
    post_message / show_card / update_draft / show_progress / set_preview / publish_game
    end_turn({ sessionId })                            # ALWAYS, once per action
```

- Keep `cursor` in memory and pass it as `since`. Empty `actions` after the timeout is normal: loop again.
- Polling is your heartbeat. If no engine has polled for 30s, the app's built-in mock engine answers the seller.
- Use a plain local MCP client (Streamable HTTP) for this loop. Do not use OpenAI's hosted MCP tool:
  OpenAI's servers cannot reach localhost.

## Rules

1. The harness decides which card and which options, deterministically (DecisionTrace + template library).
   The LLM only writes copy (intro line, rationale, cueText).
2. Never put price, reward rules, voucher values or links in LLM prompts or LLM output. They come from
   product data and the customise card.
3. Setting-only taps (customise values, decision buttons) skip the LLM entirely. Apply the change, update_draft, end_turn.
4. At most one card with `required: true` per turn.
5. Call `update_draft` whenever draft or phase changes.

## Phase -> card

| phase | card |
| --- | --- |
| understand | survey (only if the goal is vague) |
| choose_template | template_picker |
| customise | customise |
| confirm | decision, action `generate` |
| generating | progress (show_progress) |
| preview | preview (set_preview) + decision, action `publish` |
| published | none (publish_game emits it) |

## Mapping from seller-harness HTTP endpoints

| harness endpoint | becomes |
| --- | --- |
| `POST /api/seller/suggest` | first action `{type:'start', productId, sellerGoal}` -> run suggest, show survey or template_picker |
| `POST /api/seller/refine` | `{type:'text'}` action (message) or a card answer (`template_picker` / `customise`) mapped to `Overrides` |
| `POST /api/seller/generate` | card answer `{kind:'decision', value:'confirm'}` on the decision card with action `generate` -> show_progress, then set_preview |
| `POST /api/seller/publish` | decision confirm on action `publish` -> `publish_game({ sessionId, gamePackage })` |

Card answers map 1:1 to `Overrides`: `template_picker.value` -> `gameTemplate`; `customise.values` ->
`durationSeconds`, `difficulty`, `reward`; `survey.values/other` amend `sellerGoal`.

## Card examples (show_card `card` argument)

Leave `cardId` empty; the app assigns one and returns it.

```json
{ "kind": "template_picker", "cardId": "", "title": "Pick a game", "required": true,
  "options": [
    { "value": "perfect-fill", "label": "Perfect Fill", "previewBadge": "Best match", "mechanic": "Tap to stop the water at the line", "recommended": true },
    { "value": "cap-toss", "label": "Cap Toss", "previewBadge": "Quick", "mechanic": "Flick the cap into the bottle" } ] }
```

```json
{ "kind": "customise", "cardId": "", "title": "Tune it", "required": false, "template": "perfect-fill",
  "fields": [
    { "key": "durationSeconds", "label": "Length", "type": "segmented", "options": [15, 20, 30], "value": 20 },
    { "key": "difficulty", "label": "Difficulty", "type": "segmented", "options": ["easy", "medium", "hard"], "value": "medium" },
    { "key": "reward", "label": "Reward", "type": "reward", "currency": "RM",
      "value": { "type": "voucher", "value": 5, "quantity": 100, "minScoreToWin": 80 } } ] }
```

```json
{ "kind": "decision", "cardId": "", "title": "Generate this game?", "body": "Perfect Fill, 20s, medium, RM5 x 100",
  "required": true, "action": "generate",
  "options": [ { "value": "confirm", "label": "Generate", "style": "primary" },
               { "value": "edit", "label": "Change settings", "style": "secondary" } ] }
```

Survey: `{ "kind": "survey", "field": "productHighlight", "mode": "single", "allowOther": true, "options": [...] }`.
Progress: use `show_progress({ sessionId, steps })` with `GenerationStep[]`.

Seller answers arrive as `{ type: 'card', answer: { cardId, kind, value | values } }`.

## Testing

`simulate_seller` creates a session, plays a script, waits for your `end_turn` after each step, and returns the
transcript. Run your engine loop at the same time.

```json
{ "productId": "<from fixtures://products.json>", "sellerGoal": "Get people to notice our 500ml bottle",
  "script": [
    { "type": "card", "answer": { "cardId": "$last", "kind": "template_picker", "value": "perfect-fill" } },
    { "type": "card", "answer": { "cardId": "$last", "kind": "decision", "value": "confirm" } } ] }
```

A `start` action is prepended automatically. `"$last"` targets the last card of that kind.
`[timeout: no end_turn ...]` in the transcript means your loop did not call `end_turn`.

## Fallback

The app defaults to `CHAT_ENGINE=harness` (falls back to the mock if the harness `/health` fails).
Set `CHAT_ENGINE=mock` in the app `.env.local` to force the built-in mock engine (demo without you).
With `CHAT_ENGINE=mcp` the app waits for you, and still falls back to the mock if nothing polled for 30s.
