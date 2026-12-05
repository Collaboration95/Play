---
name: game-engine
description: Build, register and test a playable game template module for Shopee Playable Commerce through the game MCP at /api/mcp/game. Use when writing a GameModule, its pure replay(), emitting game events, registering a template, or checking verdicts with validate_package and simulate_play.
---

# Game engine integration

The app hosts games in a 9:16 vertical feed and in the seller studio preview. You ship template modules and
the app runs them. Contracts: `contract://game-context.ts`, `contract://harness-types.ts`, `contract://game-module.md`.
Live state: `templates://registry.json`, `feed://packages.json`.

## 1. Build a GameModule

One ESM file per template version at `app/public/games/{template}@{version}.js`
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

## Fallback

`GAME_ENGINE=mock` in the app `.env.local` uses the built-in mock modules. With `GAME_ENGINE=mcp` registered
engine modules replace the mocks for their template id.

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
Registrations live in memory: re-run the script after a server restart.
