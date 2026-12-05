---
name: game-engine
description: Build games from seller GamePlans and ship playable template modules for Shopee Play through the game MCP at /api/mcp/game. Use when running the build loop (wait_for_game_plan, update_build_progress, register_game, set_preview, report_plan_issues), writing a GameModule and its pure replay(), registering templates, checking verdicts, or reading results.
---

# Game engine integration

The app hosts games in a 9:16 vertical feed and in the seller studio preview. You ship template modules and
the app runs them. Contracts: `contract://game-context.ts`, `contract://harness-types.ts`, `contract://game-module.md`.
Live state: `templates://registry.json`, `feed://packages.json`.

## 0. Build loop (seller plans -> games)

Sellers plan a game in chat; the chat engine submits a validated GamePlan; you build it.

1. `wait_for_game_plan({ since: cursor })` long-polls (<= 25 s) and claims queued jobs (`status: 'building'`).
   Empty after the timeout is normal. While you poll, the built-in mock game engine leaves jobs to you.
2. `get_game_plan({ jobId })` -> `job`, `plan` (templateId, mechanicParams incl. `targetLabel`, difficulty,
   durationSeconds, reward, copy, brand, constraints), `products`, `template`.
3. `update_build_progress({ jobId, stage, pct, message })`, stages `planning`, `generating`, `assets`, `testing`,
   `packaging`. The seller sees one progress card that updates in place.
4. New module version? Write `public/games/{template}@{version}.js` (section 1), test with `validate_package` /
   `simulate_play`.
5. `register_game({ jobId, moduleUrl?, gamePackage?, meta: { slug, version, target? } })` -> `packageId` + `validation`.
   The package is built from the plan unless you pass one.
6. `set_preview({ jobId })`: job `ready`, studio preview mounted, chat engine gets `game_ready`. The seller publishes
   from chat (same `packageId`).
7. Cannot build as specified: `report_plan_issues({ jobId, issues: [{ field: 'mechanicParams.targetLabel', message,
   suggestion? }] })`. The seller adjusts and you get a new job. Unrecoverable: `fail_generation({ jobId, reason })`.
8. After publish: `get_results({ packageId | templateId })`, `get_play_events(...)`.

Transcript: `docs/integrate-game-engine.md`. Tool tables: `docs/mcp.md`.

## 1. Build a GameModule

One ESM file per template version at `prototypes/app/public/games/{template}@{version}.js`
(template is `perfect-fill`, `cap-toss` or `case-match`).

```js
export const descriptor = {
  id: 'perfect-fill', version: '1.0.0',
  mechanic: 'Tap to stop the water at the target line',
  inputs: ['tap'], scoring: '100 at the line, minus 4 per % error', deterministic: true,
}

export function mount(el, emit) {
  let seq = 0, session = null, t0 = 0
  const send = (type, payload) => emit({ v: 1, type, playId: session.playId, seq: seq++, t: t0 ? performance.now() - t0 : 0, payload })
  // create a canvas filling el (100% x 100%), listen for input, keep an inputs log [{t, kind, x, y}]
  return { send(cmd) {
    if (cmd.type === 'host.init' || cmd.type === 'host.reset') { session = cmd.session; seq = 0; t0 = 0; /* setup from session.seed + session.pkg */ send('game.ready', { template: descriptor.id, templateVersion: descriptor.version }) }
    if (cmd.type === 'host.start') { t0 = performance.now(); send('game.started', {}) }
    if (cmd.type === 'host.pause') send('game.paused', { reason: 'host' })
    if (cmd.type === 'host.resume') send('game.resumed', {})
    if (cmd.type === 'host.destroy') { /* remove listeners, timers, DOM */ }
  } }
}

// Pure: no DOM, no timers, no Math.random. Same inputs -> same score.
export function replay(session, ended) { return { score: scoreFrom(session.seed, session.pkg.gameConfig, ended.inputs) } }

export default { descriptor, mount, replay }
```

Read config from `session.pkg.gameConfig` (`templateParams`, `difficulty`, `durationSeconds`, `theme.accentColor`,
`cueText`) and `session.pkg.imageUrl` for the product image.

## 2. Event rules

- Envelope `{ v: 1, type, playId, seq, t, payload }`. `seq` starts at 0 per play, no gaps (host drops gaps and dupes).
- `game.progress` at most 4 per second, only for meaningful checkpoints (`{ checkpoint: 'fill', value: 610, label: '610ml' }`).
- `game.ended` carries `outcome`, `score` (integer 0-100), `metrics`, the full `inputs` log and `durationMs`.
- The score is a claim. The server runs your `replay()` and decides win (`score >= reward.minScoreToWin`).
  Never show "You won" yourself; the host shows the verdict.
- All randomness from `session.seed` (seeded PRNG such as mulberry32).
- No network, no secrets, no storage. The container is 9:16: fill the parent and handle resize.

## 3. Register and test

1. `register_template({ descriptor, moduleUrl: '/games/perfect-fill@1.0.0.js' })`
2. `list_templates()` should show it with `source: 'engine'`.
3. `validate_package({ gamePackage, inputs })` -> `{ ok, score, deterministic, errors }`. Get a package from
   `feed://packages.json`.
4. `simulate_play({ packageId, inputs, claimedScore })` -> server verdict (`win` / `lose` / `rejected` + reason).
   `replay_mismatch` means your replay() disagrees with the claimed score.
5. Open `http://localhost:3000/games?start=<packageId>` to play it in the feed.

## 4. Live steering (optional)

- `wait_for_game_events({ packageId, since: cursor })` long-polls ready/started/checkpoint/ended/verdict/preview.
  Keep the cursor. Polling marks the game engine as connected.
- `send_hint({ playId, hint: { id, label } })` queues a `host.hint`.
- `set_preview({ sessionId, packageId, templateParams })` re-mounts the seller studio preview with tuned params.
- `get_game_context({ playId })` and `get_play_stats({ packageId })` for snapshots.

## Libraries

Plain canvas or KAPLAY (Kaboom is deprecated) keep the bundle small. Phaser 4 is fine if you need physics.
Bundle everything into the single ESM file (no CDN imports at runtime).

## Mock stand-ins

Templates without a registered engine module play with the built-in mock modules. A template registered over the game
MCP replaces the mock for that id. Queued build jobs are built in-process by the mock game engine unless an external
engine is connected and polled `wait_for_game_plan` within 30 s. `GAME_ENGINE` is only reported by `/api/demo/status`.

## Reference module

A working external module to copy: `public/games/perfect-fill@0.2.0.js` (plain canvas, no deps, exports
`gameModule`, `default` and a pure `replay(session, ended)`). On `register_template` the server imports the file
from `public/games/` (`src/lib/server/replay-loader.ts`) and registers its `replay()` with `play.ts`, so
`validate_package` and `simulate_play` verify scores and `deterministic` is `true`.

```bash
node scripts/test-replay.mjs                                  # replay determinism, no server needed
npm run dev                                                   # then, in another shell:
node scripts/register-sample-game.mjs http://localhost:3000   # register + validate + win + rejected cheat
```

Then open `http://localhost:3000/games?start=pkg-seed-bottle`: the slide mounts the external module
(`[data-game-module="perfect-fill@0.2.0"]`, console `[perfect-fill@0.2.0] external module mounted`).
Re-run the script if the app store is reset (`POST /api/demo/reset`).
