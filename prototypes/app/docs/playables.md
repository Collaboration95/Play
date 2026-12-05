# Playables games in Shopee Play (GAME_ENGINE=playables)

Guru's Playables (`origin/feat/playables` @ ad2a683, now folder `submission/` on main) plugs into Shopee Play as a game engine and
as a game runtime. Nothing in his game format changes.

## Coming from feat/playables

What Guru does:

1. Nothing to the game format. Games stay classic scripts calling `PG.start({meta, init, update, draw, onDown...})`
   after `sdk/pg.js`, 360x640, 20 s, `meta.target` (GAME-CONTRACT.md).
2. Run his server: `cd submission && npm install && npm start` (port 5130). `OPENAI_API_KEY` is optional: without it
   his generator falls back to a tested hand-made game for the product.
3. Start the app with `GAME_ENGINE=playables` (and `PLAYABLES_URL` if the server is not on `http://localhost:5130`).
4. Later, optional: accept an inline `product` in `POST /api/generate` (see mismatch 4), emit an input log and a
   pure `replay()` per game so the server can verify scores (see open gaps).

What happens:

- A seller plans a game in chat. The chat layer submits a `GamePlan` (`sellerPrompt`, `mechanic`, `music`, `target`,
  `design.*` are carried for his generator).
- The in-process bridge (`src/lib/server/engines/playables-bridge.ts`) claims the job, checks
  `GET {PLAYABLES_URL}/api/health`, calls `POST /api/generate`, polls `GET /api/jobs/:id` and turns every new step into
  `update_build_progress` (the seller sees one progress card updating). On `done` it copies the draft `game.js` into
  the app, calls `register_game` (kind `pg`) and `set_preview(jobId)`. The seller previews and publishes as usual.
- Buyers play it in the feed. `GameHost` mounts the PG iframe adapter (`src/lib/game/pg-module.ts`), which runs the
  game in a sandboxed iframe and maps its messages to the app's v:1 game events. `/api/play`, the events POST,
  `/api/complete`, tries, consolation and voucher budgets are unchanged.
- A plan with `mechanicParams.pgSlug = "<slug>"` uses one of his hand-made games (vendored) instead of generating.

## Mismatches and how each is handled

| # | feat/playables @ ad2a683 | Shopee Play | Handling |
| --- | --- | --- | --- |
| 1 | Classic script + `sdk/pg.js`, host page receives `parent.postMessage({source:'pg', type, slug, ...})` | ESM `GameModule.mount(el, emit)` | PG iframe adapter. `public/playables/host.html` (sandbox `allow-scripts`, opaque origin) sets `window.PG_PRODUCT` from the URL hash, loads `pg.js` then the game. Mapping: `ready` -> `game.ready`, `start` -> `game.started`, `score` -> `game.progress` (<= 4/s), `end` -> `game.ended` (raw score in `score` and `metrics.rawScore`), `error` -> `game.error`, `swipe {dir}` -> `GameHost onNavigate(dir)`. Host -> game: `host.start` -> `autostart`, `host.pause/resume` -> `pause/resume`, `host.reset` -> `reset`. Messages are accepted only when `event.source` is this iframe's window, `source === 'pg'` and `slug` matches; everything else is ignored. |
| 2 | Score ~100-800 vs `meta.target`, win = beat target, no replay | Score 0-100 vs `reward.minScoreToWin`, server replay | `/api/complete` decides on the raw score: win = `raw >= target`. It returns a 0-100 `verifiedScore` mapped piecewise linearly so that `raw >= target` <=> `verifiedScore >= minScoreToWin` (`normalizePgScore` in `src/lib/game/pg.ts`), so the result UI, analytics histogram and `validate_package` keep working. Raw score, target and server-measured elapsed go on the `ended` bus event. |
| 3 | No server verification | Replay verification | Caps instead of replay (see below). |
| 4 | `POST /api/generate {productId, prompt}`; `productId` must exist in his `data/products.json` | Seller products live in the app store | The bridge sends the closest catalogue product (word overlap on title/blurb, else his first) as `productId`, plus our product in his shape as `product` (ignored by ad2a683). In game, `pg.js` draws OUR product: `PG_PRODUCT` comes from the package (`templateParams.pgProduct`). The generated design/code is themed on his base product until he reads `body.product`. |
| 5 | `products.json` shape (`id,title,shop,price,sold,color,accent,logoText,variants[{name,color}],photo,blurb`) | `ProductContext` | `pgProductFrom()` maps `ProductContext` (optional `shop,color,accent,logoText,colorVariants,photo,blurb`); defaults when missing: colour `#ee4d2d`, accent `#1b1b2f`, logoText = first letter of shop/title, no variants, photo = first image, blurb = first two features. |
| 6 | Drafts served from his server (`/draft-src/<id>/game.js`) | Buyers must not depend on his server | The bridge copies the draft into `<data dir>/playables/<slug>-<draftId>.js` (next to the SQLite file, git-ignored) and serves it same-origin at `GET /api/play/pg/<file>.js`. Hand-made games are vendored read-only in `public/playables/games/` (`public/playables/source.json` records the SHA). His `/api/publish` is not called: publishing happens in the app. |
| 7 | `GamePackage` (vendored harness type) has no runtime field; `gameTemplate` is a closed union | pg games need slug/script/target | Stored in `gameConfig.templateParams`: `runtime: 'pg'`, `pgSlug`, `pgScriptUrl`, `pgSdkUrl`, `pgTarget`, `pgMaxScore`, `pgProduct` (JSON), `targetLabel: "<target> pts"`. `gameTemplate` keeps the plan's template id (else `cap-toss`) and is ignored for pg games. |
| 8 | 16 hand-made games with `meta.json` | Templates (`TemplateInfo`) | With `GAME_ENGINE=playables`, `GET /api/templates` and `list_templates` also return `pg:<slug>` entries (`source: 'playables'`, `pg: {slug,title,howTo,mechanic,music,target,productId,scriptUrl}`) read from the vendored `meta.json` files (hidden games skipped). They are not `GamePlan.templateId`s (the template picker and plan validator only know registered module templates); select one with `mechanicParams.pgSlug`. |
| 9 | One game per product in his feed | Feed listed every published package | `publishGame` now retires the previous live package for the same product (status back to `validated`); in-flight plays still complete. |
| 10 | Round: 3 s countdown + 20 s; plan `durationSeconds` is 15/20/30 | Fixed by pg.js | pg games always run 20 s; `durationSeconds` from the plan only sets the play expiry. |

### Verification of pg plays (`src/lib/server/play.ts`)

Same as template games: single-use playId, tries reserved on `/api/play` and refunded on rejection, budgets, per-buyer
cap, consolation. In place of replay:

- elapsed = completion time minus the server time of the play's first `started` event (`POST /api/play/{playId}/events`),
  or minus the issue time when no `started` was posted. Server clocks only; the client `durationMs` is not trusted.
- elapsed < 15 s -> `too_fast`. elapsed > 30 s since a recorded start -> `play_expired` (3 s countdown + 20 s + 7 s
  slack). Without a recorded start only the play expiry (issue + duration + 60 s) applies, because the buyer may sit on
  the tap-to-play screen.
- raw score < 0 or > `maxScore` (`meta.maxScore` ?? 3 x target) -> `replay_mismatch` (shown as "We could not verify
  that play"; a new reject reason would need a UI copy change).
- win = completed and raw >= target. Template games behave exactly as before.

## Env vars

| Var | Default | Meaning |
| --- | --- | --- |
| `GAME_ENGINE` | unset (= in-process mock builder) | `playables` starts the bridge; the mock builder then never claims jobs. `mcp` is reported as mcp. |
| `PLAYABLES_URL` | `http://localhost:5130` | Guru's server. If `/api/health` fails when a job arrives, the job fails with "Game engine unreachable at <url> (PLAYABLES_URL)". No fallback. |
| `PLAYABLES_TIMEOUT_MS` | `300000` | Max time to wait for one `/api/generate` job. |
| `DATABASE_URL` | `data/shopee-play.db` | Generated scripts go to `<its dir>/playables/`. |

`GET /api/demo/status` reports `gameEngine: 'playables'`, `playablesUrl`, `playablesReachable` (and
`gameEngineConnected` = reachable).

## Run and test

```bash
# his server, from the repo root (submission/ on main)
cd submission && npm install && npm start                     # :5130, headless check needs Playwright Chromium
# the app
cd prototypes/app && GAME_ENGINE=playables CHAT_ENGINE=mock npx next dev --webpack -p 3260
node scripts/smoke-playables.mjs http://localhost:3260        # plan -> build -> preview -> publish -> play caps -> voucher
# with his server stopped, the same script checks the "unreachable" failure
```

## Open gaps

- No replay: a client can still claim any score between target and `maxScore` after 15 s. Closing it needs an input
  log from `pg.js` and a deterministic `replay()` per game (seeded `api.rand`), or server-side headless re-simulation.
- `startedAt` is posted by the client; skipping it only loosens the upper time bound, never the 15 s minimum.
- His generator designs around his catalogue product until `/api/generate` accepts `body.product` (mismatch 4).
- `simulate_play` completes instantly, so it is always `too_fast` for pg packages.
- Result UI (`components/buyer/result.tsx`) shows the 0-100 score; the game's own end screen shows raw points. A
  pg-aware copy ("350 pts, target 300") is a UI change. The feed does not yet pass `onNavigate` to `GameHost`, so a
  vertical swipe inside a pg iframe does not scroll the feed.
- A tap inside the iframe before `/api/play` returns starts the round without a session; that round is not scored.
- Generated scripts outside `public/` are served by a route, so they also work with `next start`; they are not
  cleaned up.
- `register_game kind:'pg'` from an external MCP engine must point at a same-origin script (`/playables/...` or
  `/api/play/pg/...`); there is no upload tool for scripts yet.
