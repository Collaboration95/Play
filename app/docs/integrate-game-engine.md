# Integrate the game engine (Guru)

Goal: your games play in the buyer feed (`/games`) and the seller preview through `GameHost`, with the server deciding wins.

## 1. Run the app
```bash
cd app && npm install && npm run dev        # http://localhost:3000
```

## 2. Connect your coding agent
```bash
claude mcp add --transport http playable-game http://localhost:3000/api/mcp/game
```
Read prompt `integrate-game-engine`, resources `contract://game-context.ts`, `contract://game-module.md`, `templates://registry.json`. Details: [game-modules.md](game-modules.md), [mcp.md](mcp.md).

## 3. Tools
`register_template`, `list_templates`, `get_game_context`, `set_preview`, `wait_for_game_events`, `send_hint`, `validate_package`, `simulate_play`, `get_play_stats`.

## 4. Ship a module
1. One ESM file at `app/public/games/<template>@<version>.js` exporting `gameModule` (GameModule: `mount(el, emit)` returning `{ send(cmd) }`).
2. Emit `game.ready`, `game.started`, `game.progress` (max 4/s), `game.ended` with score 0-100 (a claim), metrics, input log, durationMs. Envelope `v: 1`, `seq` with no gaps.
3. Export a pure `replay(session, ended) -> { score }` (no DOM) so `/api/complete` can verify.
4. Register: `register_template { descriptor, moduleUrl: "/games/<template>@<version>.js" }`. Registrations are in memory: re-run after a server restart.

Copy the reference: `public/games/perfect-fill@0.2.0.js`.

For your existing Playables games (PG SDK, iframe host): wrap each in a GameModule that mounts an iframe and maps its postMessages to the events above; map raw score to 0-100 so beating `meta.target` = `reward.minScoreToWin`.

## 5. Swap mock for real
A template registered over the game MCP replaces the built-in mock for that template immediately. `GAME_ENGINE` is informational (shown in `/api/demo/status`).

## 6. Test
```bash
node scripts/test-replay.mjs                                  # replay determinism
node scripts/register-sample-game.mjs http://localhost:3000   # register + validate + simulate_play
# then open http://localhost:3000/games?start=pkg-seed-bottle
```

## Definition of done
- [ ] Your module mounts in `/games` (not the mock) and a round ends with a server verdict.
- [ ] `validate_package` and `simulate_play` pass; a fake high claim is rejected (`replay_mismatch`).
- [ ] Works by touch and mouse at 390x844; 60 fps; no network calls from the module.
