# Integrate the chat engine (Raqmi)

Goal: your engine runs the seller conversation in the Shopee Play studio (`/seller/studio`) through the chat MCP
(`/api/mcp/chat`). The app renders cards, validates plans, queues builds and publishes. Your engine decides what to
ask and writes short copy.

Two ways to plug in today:

| `CHAT_ENGINE` | Who drives the seller chat | Status |
| --- | --- | --- |
| unset / `harness` (default) | In-process bridge (`src/lib/server/engines/harness-bridge.ts`) calling your HTTP harness at `HARNESS_URL` (`/api/seller/discover`, `suggest`, `refine`) for the conversation; plans, builds and publish go through the app plan loop | Works now, used for the demo |
| `mcp` | Your engine as an MCP client of `/api/mcp/chat`, using the flow below | **Recommended target** for new work |
| `mock` | Built-in scripted engine (`engines/mock-chat.ts`), explicit opt-in only (used by `smoke-api`) | Test only |

There is no mock fallback. If the configured engine is unavailable, `POST /api/seller/chat` returns
`503 { error, code: 'chat_engine_unreachable', retryable: true }` and the studio shows an error card with Retry.
`harness`: unavailable = `GET {HARNESS_URL}/health` fails. `mcp`: unavailable = nothing polled the chat MCP in 30 s.

## 1. Run

```bash
cd prototypes/app && npm install && CHAT_ENGINE=mcp npm run dev        # http://localhost:3000
claude mcp add --transport http shopee-play-chat http://localhost:3000/api/mcp/chat   # optional: coding agent
```

Have your coding agent read prompt `integrate-chat-engine` and resources `contract://game-plan.ts`,
`contract://chat-cards.ts`, `contract://seller-context.ts`, `contract://studio.ts`. All tools: [mcp.md](mcp.md).

## 2. Flow

```
wait_for_seller_action (loop, keep cursor)
  start (carries context: product + seller profile, from the server)
  -> get_session_context (when needed)
  -> intent:        ask_mcq
  -> requirements:  ask_survey / pick_template / ask_customise   (ONE question card at a time)
  -> draft_game_plan until ok
  -> confirm_plan   (approve | edit)
  -> submit_game_plan  -> build-progress card, jobId
  -> engine events on wait_for_seller_action (action.type 'engine'):
       build_progress     nothing to do (card updates itself)
       plan_issues        ask the seller with one card -> submit_game_plan { replacesJobId }
       game_ready         show_card decision (action publish) -> end_turn
       generation_failed  apologise, offer a retry
  -> seller confirms publish -> publish_game { jobId } -> short congrats -> end_turn
```

Rules:

1. One question card at a time. `ask_*` / `confirm_plan` render the card, end the seller's turn (unless
   `keepTurnOpen`), then block up to `timeoutMs` (<= 25000). `{ status: 'pending' }` = call `await_answer(requestId)`.
2. Answers returned by an ask are not returned again by `wait_for_seller_action` (they are listed in `skippedAwaited`).
3. Never invent rewards. Voucher value and quantity come from `seller.voucherNorms` (`typicalValue`, `maxValue`,
   `typicalQuantity`, `monthlyBudget`). Bound form fields with them.
4. The server validates every plan (`draft_game_plan`, `confirm_plan`, `submit_game_plan`). Hard limits only: schema,
   registered template, known product, non-empty `mechanicParams.targetLabel`, `reward.value <= 100`,
   `value * quantity <= 10000`, `perBuyerCap <= quantity`. It does **not** check `voucherNorms`: that is your job.
5. Product and seller data come from the server (`context`, `get_session_context`, `product://`, `seller://`).
   Never trust product data typed by the seller.
6. Keep LLM copy short. No prices, reward rules or links in free text; they come from cards.
7. After `post_message` / `show_card` without an ask, call `end_turn`. A turn left open closes itself after 60 s
   with "Still working, I'll continue on your next message."

Turn timing: after the seller taps "Build it", the request stays open until your next end of turn. If you do not call
`end_turn` after `submit_game_plan`, the progress card streams live and `game_ready` lands in the same turn (end the
turn after the publish decision card). Events emitted while no seller request is open are kept and delivered on the
seller's next request (`src/lib/server/bus.ts` backlog).

Concurrency: an `ask_*` call blocks that session for up to 25 s. Run one worker per `sessionId` (or a
`wait_for_seller_action` loop that dispatches to per-session tasks) so one slow seller does not stall others.

## 3. Worked example (MCP transcript)

Product `bottle-001` ("750ml Water Bottle (BPA Free)", RM30), demo seller "HydroMei Official Store" (Shopee Mall). Results are abbreviated (`...`).
Ids are illustrative.

**Start**

```jsonc
> wait_for_seller_action { "since": 0, "timeoutMs": 20000 }
< { "actions": [{ "sessionId": "7c1e...", "seq": 1, "at": 1764900000000,
      "action": { "type": "start", "productId": "bottle-001", "sellerGoal": "Help shoppers discover its 750ml capacity." },
      "context": { "sessionId": "7c1e...",
        "product": { "productId": "bottle-001", "title": "750ml Water Bottle (BPA Free)", "price": 30, "currency": "MYR",
                     "features": ["750ml", "BPA free", "Leakproof", "Light blue"], "rating": 4.9, "sold": 2300, ... },
        "seller": { "shopId": "shop-demo", "shopName": "HydroMei Official Store", "tier": "Mall",
                    "voucherNorms": { "typicalValue": 5, "maxValue": 15, "typicalQuantity": 100,
                                      "monthlyBudget": 1500, "currency": "MYR" }, ... },
        "sellerGoal": "Help shoppers discover its 750ml capacity.", "priorAnswers": [] } }],
    "cursor": 1, "skippedAwaited": [] }

> post_message { "sessionId": "7c1e...", "text": "Hi Mei! Idea: create a 20-second timing game. Tap to stop the water at 750ml." }
< { "ok": true }
```

**Intent (ask_mcq)**

```jsonc
> ask_mcq { "sessionId": "7c1e...", "title": "What should this game do for you?", "mode": "single",
            "options": [ { "value": "awareness", "label": "Get noticed" },
                         { "value": "conversion", "label": "Drive sales", "recommended": true },
                         { "value": "clearance", "label": "Clear stock" } ],
            "allowOther": true }
< { "status": "answered", "requestId": "ask_k2j9x0aa",
    "answer": { "cardId": "ask_k2j9x0aa", "kind": "mcq", "values": ["conversion"] } }
```

**Requirements (pick_template, ask_customise)**

```jsonc
> pick_template { "sessionId": "7c1e...", "recommended": "perfect-fill" }
< { "status": "pending", "requestId": "ask_p4m1c7qd" }          // seller is still looking

> await_answer { "requestId": "ask_p4m1c7qd" }
< { "status": "answered", "requestId": "ask_p4m1c7qd",
    "answer": { "cardId": "ask_p4m1c7qd", "kind": "template_picker", "value": "perfect-fill" } }

> ask_customise { "sessionId": "7c1e...", "title": "Tune your game", "submitLabel": "Continue",
    "fields": [
      { "key": "difficulty", "label": "Difficulty", "type": "segmented", "value": "easy",
        "options": [ { "value": "easy", "label": "Easy" }, { "value": "medium", "label": "Medium" },
                     { "value": "hard", "label": "Hard" } ] },
      { "key": "durationSeconds", "label": "Duration", "type": "segmented", "value": "20",
        "options": [ { "value": "15", "label": "15s" }, { "value": "20", "label": "20s" },
                     { "value": "30", "label": "30s" } ] },
      { "key": "voucherValue", "label": "Voucher value", "type": "slider", "value": 5, "min": 1, "max": 15,
        "unit": "RM", "hint": "You usually give RM5" },
      { "key": "quantity", "label": "Vouchers", "type": "number", "value": 100, "min": 1, "max": 300 } ] }
< { "status": "answered", "requestId": "ask_f8w2n5te",
    "answer": { "cardId": "ask_f8w2n5te", "kind": "form",
                "values": { "difficulty": "easy", "durationSeconds": "20", "voucherValue": 5, "quantity": 100 } } }
```

`max` values come from `voucherNorms` (`maxValue` 15; 300 x RM5 = `monthlyBudget` 1500). Segmented values are strings:
convert `durationSeconds` to a number for the plan.

**Draft until ok**

```jsonc
> draft_game_plan { "sessionId": "7c1e...", "plan": {
    "v": 1, "productIds": ["bottle-001"],
    "intent": { "goal": "Help shoppers discover its 750ml capacity.", "objective": "conversion", "productHighlight": "750ml" },
    "templateId": "perfect-fill", "mechanicParams": { "targetLabel": "750ml" },
    "difficulty": "easy", "durationSeconds": 25,
    "reward": { "type": "voucher", "value": 5, "quantity": 100, "minScoreToWin": 70, "perBuyerCap": 1, "consolation": true },
    "copy": { "title": "Perfect Fill Challenge", "cueText": "Stop at 750ml" } } }
< { "ok": false, "missing": [],
    "issues": [ { "field": "durationSeconds", "message": "durationSeconds must be 15, 20 or 30",
                  "severity": "error", "suggestion": 20 } ] }

> draft_game_plan { "sessionId": "7c1e...", "plan": { ...same, "durationSeconds": 20 } }
< { "ok": true, "plan": { "planId": "plan_3hq8v1zz", "sessionId": "7c1e...", ..., "brand": {}, "constraints": [] },
    "issues": [], "missing": [] }
```

`sessionId` is taken from the tool input, so the plan can omit it.

**Confirm and submit**

```jsonc
> confirm_plan { "sessionId": "7c1e...", "plan": { "planId": "plan_3hq8v1zz", ... } }
  // seller sees chips: Game Perfect Fill | Product 750ml Water Bottle (BPA Free) | Difficulty Easy | Duration 20s |
  //                    Reward RM5 off x 100, win at 70+, RM1 consolation | Copy Perfect Fill Challenge: Stop at 750ml
< { "status": "answered", "requestId": "ask_c0n7rm11",
    "answer": { "cardId": "ask_c0n7rm11", "kind": "plan", "value": "approve" } }

> submit_game_plan { "sessionId": "7c1e...", "plan": { "planId": "plan_3hq8v1zz", ... } }
< { "ok": true, "jobId": "job_a1b2c3d4", "planId": "plan_3hq8v1zz", "progressCardId": "build_job_a1b2c3d4" }
  // no end_turn: the seller's "Build it" request stays open and streams the progress card
```

**Engine events, plan_issues round trip**

```jsonc
> wait_for_seller_action { "since": 6, "sessionId": "7c1e..." }
< { "actions": [
      { "seq": 7, "action": { "type": "engine", "event": { "kind": "build_progress", "jobId": "job_a1b2c3d4",
          "stage": "planning", "pct": 15, "message": "Planning Perfect Fill Challenge" } }, ... },
      { "seq": 8, "action": { "type": "engine", "event": { "kind": "plan_issues", "jobId": "job_a1b2c3d4",
          "planId": "plan_3hq8v1zz",
          "issues": [ { "field": "mechanicParams.targetLabel", "severity": "error",
                        "message": "The perfect-fill template cannot show the target \"750ml\" clearly",
                        "suggestion": "500ml" } ] } }, ... } ],
    "cursor": 8, "skippedAwaited": [] }

> post_message { "sessionId": "7c1e...", "text": "The builder can't show the 750ml line clearly." }
> ask_mcq { "sessionId": "7c1e...", "title": "Which target should players aim for?", "mode": "single",
            "options": [ { "value": "500ml", "label": "500ml line", "recommended": true },
                         { "value": "change_template", "label": "Try another game" } ] }
< { "status": "answered", "requestId": "ask_q9t3r2pp",
    "answer": { "cardId": "ask_q9t3r2pp", "kind": "mcq", "values": ["500ml"] } }

> submit_game_plan { "sessionId": "7c1e...", "replacesJobId": "job_a1b2c3d4",
    "plan": { ...same, "mechanicParams": { "targetLabel": "500ml" },
              "copy": { "title": "Perfect Fill Challenge", "cueText": "Stop at 500ml" } } }
< { "ok": true, "jobId": "job_e5f6g7h8", "planId": "plan_7xk2m4ab", "progressCardId": "build_job_a1b2c3d4" }
  // old job -> superseded; the same progress card is reused
```

With the built-in mock game engine you can reproduce this round trip by adding `"forceIssue": true` to
`mechanicParams` (`src/lib/server/engines/mock-game.ts`).

**game_ready and publish**

```jsonc
> wait_for_seller_action { "since": 10, "sessionId": "7c1e..." }
< { "actions": [ ...build_progress generating 45 / testing 80 / packaging 95...,
      { "seq": 15, "action": { "type": "engine", "event": { "kind": "game_ready", "jobId": "job_e5f6g7h8",
          "planId": "plan_7xk2m4ab", "packageId": "pkg_r8s9t0uv" } }, ... } ], "cursor": 15, ... }
  // the preview is already mounted in the studio (game side set_preview)

> show_card { "sessionId": "7c1e...", "card": { "cardId": "", "kind": "decision", "action": "publish",
    "title": "Publish to the Shopee Play feed?", "required": true,
    "options": [ { "value": "confirm", "label": "Publish", "style": "primary" },
                 { "value": "edit", "label": "Change something", "style": "secondary" } ] } }
< { "ok": true, "cardId": "card_w1x2y3z4" }
> end_turn { "sessionId": "7c1e..." }

> wait_for_seller_action { "since": 15, "sessionId": "7c1e..." }
< { "actions": [ { "seq": 16, "action": { "type": "card",
      "answer": { "cardId": "card_w1x2y3z4", "kind": "decision", "value": "confirm" } }, ... } ], "cursor": 16, ... }

> publish_game { "sessionId": "7c1e...", "jobId": "job_e5f6g7h8" }
< { "ok": true, "packageId": "pkg_r8s9t0uv", "feedPosition": 0, "feedUrl": "/games?start=pkg_r8s9t0uv" }
> post_message { "sessionId": "7c1e...", "text": "Live! It's first in the buyer feed." }
> end_turn { "sessionId": "7c1e..." }
```

`show_card` is non-blocking, so the publish answer arrives on `wait_for_seller_action` (not `skippedAwaited`).
`publish_game` fails with a tool error if the job is not `ready` or belongs to another session.

## 4. Harness status (Raqmi)

- `CHAT_ENGINE=harness` (default) runs the same plan loop as an MCP engine, in-process
  (`src/lib/server/engines/harness-bridge.ts`): greeting from harness `/discover` -> intent mcq -> the harness's
  discovery questions as one questionnaire card -> harness `/suggest` (template recommendation, target, cue, highlight)
  -> survey only if the harness asks a clarifying question -> template picker -> requirements form (voucher value and
  quantity bounded by `seller.voucherNorms`) -> `draftPlan` -> plan card -> `submitPlan` -> GenerationJob for the game
  layer -> `game_ready` preview + publish decision -> `publishGame({ jobId })`. `plan_issues` re-opens a fix form and
  resubmits with `replacesJobId`; `generation_failed` re-opens the requirements form. Free text goes to harness
  `/refine`.
- The bridge reads product and seller profile with `getSellerContext` (the `get_seller_context` tool) and sends both on
  `discover` / `suggest`. The harness uses `sellerProfile` for the greeting (`ownerName`), copy tone and its default
  voucher (see `prototypes/seller-harness/API_CONTRACT.md`).
- The bridge never calls harness `/generate`, `/publish` or `/api/feed/:id/complete`: builds go through the game layer
  and vouchers are issued only by the app's `POST /api/complete`.
- Run it with `cd prototypes/seller-harness && npm i && PORT=3001 npm start` (needs `OPENAI_API_KEY` in `prototypes/seller-harness/.env`), or
  add `MOCK_OPENAI=true` for scripted harness output without a key.

## 5. Test

```bash
node scripts/mcp-smoke.mjs http://localhost:3000        # MCP surface (tools, resources, prompts)
CHAT_ENGINE=mock npm run dev; node scripts/smoke-api.mjs http://localhost:3000   # full HTTP loop with the mock chat engine
npm run dev; node scripts/smoke-harness.mjs http://localhost:3000                # needs the harness on HARNESS_URL
```

`GET /api/demo/status` shows `chatEngine`, `chatEngineConnected`, `chatEngineError?`, and for `harness`
`harnessUrl` / `harnessReachable`. `simulate_seller` plays a scripted seller against your loop (run both at once).

## Definition of done

- [ ] With `CHAT_ENGINE=mcp`, a seller goes start, intent, template, customise, plan approve, build, preview, publish in
      `/seller/studio` with your engine only.
- [ ] A `plan_issues` event is resolved with one card and a `replacesJobId` resubmission (test with `forceIssue`).
- [ ] Rewards never exceed `seller.voucherNorms`; no prices, reward rules or links in LLM copy.
- [ ] The published game is first in `/games` and plays to a server-issued voucher.
