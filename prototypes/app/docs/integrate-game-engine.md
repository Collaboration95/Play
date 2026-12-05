# Integrate the game engine (Guru)

Goal: build games from seller-approved GamePlans and ship template modules that play in the buyer feed (`/games`) and
the studio preview, with the server deciding wins. Your engine is an MCP client of `/api/mcp/game`. All tools:
[mcp.md](mcp.md). Module contract: [game-modules.md](game-modules.md).

## 1. Run

```bash
cd prototypes/app && npm install && npm run dev        # http://localhost:3000
claude mcp add --transport http shopee-play-game http://localhost:3000/api/mcp/game   # optional: coding agent
```

Read prompt `integrate-game-engine` and resources `contract://game-context.ts`, `contract://game-module.md`,
`templates://registry.json`. The GamePlan shape is in `src/lib/contracts/game-plan.ts` (served as
`contract://game-plan.ts` on the chat server).

## 2. Build loop

```
wait_for_game_plan (loop, keep cursor)        claims queued jobs (status building)
  -> get_game_plan { jobId }                  job, plan, products, template
  -> update_build_progress                    planning -> generating -> assets -> testing -> packaging
  -> (new module?) write public/games/{template}@{version}.js, validate_package / simulate_play
  -> register_game { jobId, moduleUrl?, gamePackage?, meta }
  -> set_preview { jobId }                    job ready, studio preview mounted, chat engine gets game_ready
  (seller publishes in chat: publish_game)    package goes to the top of the buyer feed
  -> get_results / get_play_events            analytics per package or template
or report_plan_issues { jobId, issues }       plan cannot be built as specified (chat engine asks the seller, resubmits)
or fail_generation { jobId, reason }          unrecoverable
```

- `register_replay { slugAtVersion }` (or `register_template` with a `/games/...` module) loads your pure `replay()`
  so `/api/complete` verifies claimed scores (`replay_mismatch` if claim > replay + 5).
- Mock stand-in: the in-process mock game engine (`src/lib/server/engines/mock-game.ts`) claims a queued job after
  800 ms unless an external engine is connected **and** polled `wait_for_game_plan` within 30 s. Keep polling and every
  job is yours. Its builds reuse the registered module for the template; `mechanicParams.forceIssue: true` makes it
  report a plan issue (for chat-side testing).
- Progress, register, preview, issues and fail only work while the job is `queued` / `building`. A job superseded by a
  seller resubmission rejects further calls (`... cannot change any more`): drop it.

## 3. Job example (MCP transcript)

Results abbreviated (`...`), ids illustrative.

```jsonc
> wait_for_game_plan { "since": 0, "timeoutMs": 20000 }
< { "jobs": [ { "jobId": "job_e5f6g7h8", "planId": "plan_7xk2m4ab", "sessionId": "7c1e...",
                "status": "building", "claimedBy": "mcp", "stage": "queued", "pct": 0,
                "progressCardId": "build_job_a1b2c3d4", "issues": [], "plan": { ... }, ... } ],
    "cursor": 1764900012345 }

> get_game_plan { "jobId": "job_e5f6g7h8" }
< { "job": { ... },
    "plan": { "v": 1, "planId": "plan_7xk2m4ab", "productIds": ["bottle-001"],
              "intent": { "goal": "Help shoppers discover its 750ml capacity.", "objective": "conversion", "productHighlight": "750ml" },
              "templateId": "perfect-fill", "mechanicParams": { "targetLabel": "500ml" },
              "difficulty": "easy", "durationSeconds": 20,
              "reward": { "type": "voucher", "value": 5, "quantity": 100, "minScoreToWin": 70, "perBuyerCap": 1, "consolation": true },
              "copy": { "title": "Perfect Fill Challenge", "cueText": "Stop at 500ml" },
              "brand": {}, "constraints": [] },
    "products": [ { "productId": "bottle-001", "productName": "750ml Water Bottle (BPA Free)", "price": 30, ... } ],
    "template": { "id": "perfect-fill", "version": "0.2.0", "moduleUrl": "/games/perfect-fill@0.2.0.js",
                  "deterministic": true, "source": "engine", ... },
    "gamePackage": null }

> update_build_progress { "jobId": "job_e5f6g7h8", "stage": "planning", "pct": 10, "message": "Planning the level" }
< { "ok": true }
> update_build_progress { "jobId": "job_e5f6g7h8", "stage": "generating", "pct": 40, "message": "Generating gameplay" }
> update_build_progress { "jobId": "job_e5f6g7h8", "stage": "assets", "pct": 60, "message": "Applying product art" }
> update_build_progress { "jobId": "job_e5f6g7h8", "stage": "testing", "pct": 80, "message": "Testing simulated plays" }
> update_build_progress { "jobId": "job_e5f6g7h8", "stage": "packaging", "pct": 95, "message": "Packaging" }

> register_game { "jobId": "job_e5f6g7h8", "moduleUrl": "/games/perfect-fill@0.3.0.js",
                  "meta": { "slug": "perfect-fill", "version": "0.3.0" } }
< { "ok": true, "packageId": "pkg_r8s9t0uv", "replay": true,
    "gamePackage": { "id": "pkg_r8s9t0uv", "gameTemplate": "perfect-fill", "status": "validated",
                     "gameConfig": { "templateParams": { "targetLabel": "500ml", ... }, "cueText": "Stop the water at the 500ml line", ... }, ... },
    "validation": { "ok": true, "score": 100, "deterministic": true, "errors": [] } }

> set_preview { "jobId": "job_e5f6g7h8" }
< { "ok": true, "packageId": "pkg_r8s9t0uv" }
  // job ready (100%), studio preview mounted, chat engine gets game_ready; the seller publishes from chat
```

`register_game` without `moduleUrl` uses the module already registered for the template; without `gamePackage` the
package is built from the plan (`targetLabel`, `cueText`, `brand.accentColor` / `mood`, reward). `meta.target`
overrides `mechanicParams.targetLabel`. `previewUrl` on `set_preview` is optional.

**Variant: the plan cannot be built**

```jsonc
> report_plan_issues { "jobId": "job_a1b2c3d4", "issues": [
    { "field": "mechanicParams.targetLabel", "message": "Perfect Fill cannot show a 750ml line clearly",
      "suggestion": "500ml" } ] }
< { "ok": true }
  // job -> needs_changes; chat engine gets plan_issues, asks the seller, resubmits.
  // The resubmission arrives as a NEW job on wait_for_game_plan; the old job becomes superseded.
```

`field` is a dotted GamePlan path; `severity` defaults to `error`; give a legal `suggestion` when you can.
Unrecoverable errors: `fail_generation { jobId, reason }`.

**After publish: analytics**

```jsonc
> get_results { "packageId": "pkg_r8s9t0uv" }
< { "scope": { "packageId": "pkg_r8s9t0uv", "packageIds": ["pkg_r8s9t0uv"] },
    "plays": 12, "started": 14, "uniqueBuyers": 9, "wins": 5, "losses": 6, "rejected": 1, "avgScore": 64,
    "scoreHistogram": [ { "from": 0, "to": 9, "count": 0 }, ..., { "from": 90, "to": 100, "count": 2 } ],
    "consolationsTaken": 3, "vouchersIssued": 5, "vouchersRemaining": 95 }

> get_play_events { "templateId": "perfect-fill", "since": 0, "limit": 50 }
< { "events": [ { "seq": 31, "playId": "play_...", "packageId": "pkg_r8s9t0uv", "type": "ended", "data": { ... } }, ... ],
    "cursor": 80,
    "verdicts": [ { "playId": "play_...", "packageId": "pkg_r8s9t0uv", "buyerId": "...",
                    "verifiedOutcome": "win", "verifiedScore": 88, "reward": { "status": "issued", ... } }, ... ] }
```

`get_results` counts `plays` as plays with a server verdict and `started` as all issued plays. `avgScore` and the
histogram exclude rejected plays. `wait_for_game_events` long-polls the same bus for live steering (`send_hint`).

## 4. Ship a module

1. One ESM file at `prototypes/app/public/games/<template>@<version>.js` (template: `perfect-fill`, `cap-toss`, `case-match`)
   exporting `descriptor`, `mount(el, emit)` returning `{ send(cmd) }`, and a pure `replay(session, ended) -> { score }`.
2. Emit `game.ready`, `game.started`, `game.progress` (<= 4/s), `game.ended` with score 0-100 (a claim), metrics,
   the full inputs log and `durationMs`. Envelope `v: 1`, `seq` without gaps.
3. Register: `register_template { descriptor, moduleUrl }` (or via `register_game { moduleUrl }` for a job). Check with
   `list_templates` (`source: 'engine'`), `validate_package`, `simulate_play`.
4. Reference: `public/games/perfect-fill@0.2.0.js`. Playables (PG SDK) games need no module: use `GAME_ENGINE=playables`
   or `register_game { kind: 'pg' }` (`docs/playables.md`).

Template registrations are kept in the app store; re-register if the store is reset (`POST /api/demo/reset`).

## 5. Test

```bash
node scripts/test-replay.mjs                                  # replay determinism, no server
node scripts/register-sample-game.mjs http://localhost:3000   # register + validate + win + rejected cheat
node scripts/mcp-smoke.mjs http://localhost:3000              # MCP surface
```

Then open `http://localhost:3000/games?start=pkg-seed-bottle`.

## Definition of done

- [ ] Polling `wait_for_game_plan`, your engine builds a seller plan end to end: progress card moves, preview mounts,
      the chat engine gets `game_ready`.
- [ ] `report_plan_issues` round trip works (seller resubmits, you get the new job).
- [ ] Your module mounts in `/games`; `validate_package` and `simulate_play` pass; a fake high claim is rejected
      (`replay_mismatch`).
- [ ] `get_results` shows plays, wins and vouchers for the published package.
- [ ] Touch and mouse at 390x844, 60 fps, no network calls from the module.

## Coming from feat/playables (notes for Guru)

`origin/feat/playables` @ ad2a683 runs as is: start his server and the app with `GAME_ENGINE=playables`. Full mapping,
verification rules and open gaps: `docs/playables.md`.

| feat/playables | App game layer | Handling |
| --- | --- | --- |
| Classic scripts `PG.start({meta, init, update, draw, onDown...})` after `sdk/pg.js`, host via `parent.postMessage({source:'pg', ...})` | ESM `GameModule.mount(el, emit)` (`docs/game-modules.md`) | PG iframe adapter (`src/lib/game/pg-module.ts`, `public/playables/host.html`) maps `pg` messages to the v:1 game events; `register_game` takes `kind: 'pg'`; your game format stays as is |
| Score ~100-800 vs `meta.target`, no replay | Score 0-100, server replay via `replay()` | Win = raw `score >= target`; `verifiedScore` is mapped to 0-100 so beating target = `reward.minScoreToWin`; caps: >= 15 s server-measured, <= 30 s after start, score <= `maxScore` (3 x target); replay is the open gap |
| `products.json`: id, title, shop, price, sold, color, accent, logoText, variants[{name,color}], photo, blurb | `ProductContext` (`contracts/seller-context.ts`) | Optional `shop`, `color`, `accent`, `logoText`, `colorVariants`, `photo`, `blurb`; `pgProductFrom()` fills defaults and becomes `PG_PRODUCT` |
| `POST /api/generate` (catalogue `productId` + prompt) -> `GET /api/jobs/:id` | `wait_for_game_plan` -> `update_build_progress` -> `register_game` -> `set_preview(jobId)` | In-process bridge (`engines/playables-bridge.ts`) does this loop against `PLAYABLES_URL`; closest catalogue product + our product as `body.product`; no fallback when unreachable |
| Hand-made games with `meta.json`, one game per product | Templates | Listed as `pg:<slug>` in `/api/templates` / `list_templates`; pick with `mechanicParams.pgSlug`; publishing retires the product's previous live game |
