# Game modules

Types: `src/lib/contracts/game-context.ts` (also MCP resource `contract://game-context.ts`). Templates: `perfect-fill`, `cap-toss`, `case-match`.

## GameModule contract

One ESM file per template version at `public/games/{template}@{version}.js`, served as `/games/{template}@{version}.js`.

```ts
export const descriptor: TemplateDescriptor   // { id, version, mechanic, inputs, scoring, deterministic }
export function mount(el: HTMLElement, emit: (e: GameEvent) => void): { send(cmd: HostCommand): void }
export function replay(session, ended): { score: number }   // pure: no DOM, timers or Math.random
export default { descriptor, mount, replay }                // browser loads `default` or `gameModule`
```

- `el` is a 9:16 container: fill it and handle resize.
- Config comes from `session.pkg.gameConfig` (`templateParams`, `difficulty`, `durationSeconds`, `theme.accentColor`, `cueText`) and `session.pkg.imageUrl`.
- All randomness from `session.seed` (seeded PRNG such as mulberry32).
- No network, secrets, cookies or storage. Bundle everything into the one file.

## Events (game to host)

Envelope `{ v: 1, type, playId, seq, t, payload }`. `seq` starts at 0 per play with no gaps (the host drops gaps and duplicates). `t` = ms since `game.started`.

| Type | Payload | Notes |
| --- | --- | --- |
| `game.ready` | `{ template, templateVersion }` | After `host.init` / `host.reset` |
| `game.started` | `{}` | After `host.start` |
| `game.progress` | `{ checkpoint, value?, label? }` | Max 4 per second, meaningful checkpoints only |
| `game.paused` | `{ reason: 'host' \| 'visibility' }` | |
| `game.resumed` | `{}` | |
| `game.ended` | `{ outcome: 'completed' \| 'timeout' \| 'quit', score (0-100 int), metrics, inputs, durationMs }` | Score is a claim |
| `game.error` | `{ code, message, fatal }` | Fatal shows an error in the host |

`InputEvent = { t, kind: 'tap' \| 'down' \| 'up' \| 'move', x?, y? }`. Send the full log in `game.ended`.

## Host commands (host to game)

| Command | Sent when (GameHost) |
| --- | --- |
| `host.init { session }` | Module mounted and session ready (play: lazily on first activation) |
| `host.start` | `autoStartMs` (default 5000) after `game.ready`, once active |
| `host.pause` / `host.resume` | Slide becomes inactive / active again |
| `host.reset { session }` | Replay with a new session |
| `host.hint { hint: { id, label } }` | Hint from the game engine via `send_hint` |
| `host.destroy` | Unmount: remove listeners, timers, DOM |

## Score and replay

The server is the only judge (`src/lib/server/play.ts`). On `/api/complete` it rejects used, expired or too fast (< 3 s) plays,
then runs the registered `replay({ seed, pkg }, { inputs, durationMs })`. If the claim exceeds the replay score by more than 5, the verdict is
`rejected` / `replay_mismatch`. Win = `completed` and score >= `reward.minScoreToWin`. Never show "You won" in the module; the host shows the verdict.
Without a registered replay the claimed score is trusted (built-in mocks).

## Reference module: perfect-fill@0.2.0

`public/games/perfect-fill@0.2.0.js`, plain canvas, no deps.

- Mechanic: water rises and falls (triangle wave); one tap stops it. Rise time by difficulty: easy 6000 ms, medium 5000, hard 4000.
- Score: `100 - 2.5 x percent error` between stopped and target volume, clamped 0-100. Depends only on params, difficulty and inputs; the seed drives cosmetics.
- Params: `templateParams.targetLabel` (required, e.g. `750ml`), optional `targetValue`, `targetPct` (20-90, default 75), `unit`.
- Metrics: `{ stopValue, targetValue, errorPct }`. Progress checkpoint `fill` every 500 ms.
- Extra exports used by scripts: `rules`, `fillAt`, `scoreAt`, `tapTimeForPct`, `mulberry32`.

## Register a module

1. Put the file at `public/games/{template}@{version}.js`.
2. Call `register_template({ descriptor, moduleUrl: '/games/{template}@{version}.js' })` on the game MCP. The server imports the file (`src/lib/server/replay-loader.ts`) and registers its `replay()`; the result says `replay: true`.
3. `list_templates` shows it with `source: 'engine'`. It now replaces the mock for that template id in the feed and studio.
4. Test with `validate_package` and `simulate_play`, then open `/games?start=<packageId>`.

```bash
node scripts/test-replay.mjs              # replay determinism, no server
npm run dev
node scripts/register-sample-game.mjs     # register, validate, win, rejected cheat
# open http://localhost:3000/games?start=pkg-seed-bottle
```

Registrations are in memory: re-register after a server restart or Reset demo.
