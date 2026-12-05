# Playable Commerce app

Next.js 16 (App Router, React 19, Tailwind v4, shadcn/ui) hub for Shopee Playable Commerce. Sellers open Game Studio,
chat with an AI engine that picks a game template, tunes it and publishes a playable game for a product. Buyers
swipe a vertical feed of those games, play, and get a server-verified verdict and a (simulated) voucher. The app is
the glue: it owns the UI, HTTP API and in-memory state, and talks to two pluggable engines over MCP: the seller chat
engine (Raqmi) and the game engine (Guru). Built-in mock engines keep the demo working with nothing else running.

## Quick start

Requires Node >= 20.

```bash
cd app
npm install
npm run dev        # http://localhost:3000
```

Optional: `cp .env.example .env.local` and edit the flags below.

### Windows notes

If your user `.npmrc` sets `os=linux`, npm installs the Linux builds of native deps (swc, lightningcss, tailwind
oxide) and `next` crashes on start. Fix it with either:

```bash
npm install --os=win32 --cpu=x64
```

or remove the `os=linux` line from `.npmrc` and reinstall.

## Routes

| Route | Screen |
| --- | --- |
| `/` | Index: Seller Centre and Shopee app entries, engine status and Reset demo |
| `/seller-centre` | Seller back-office home with the Game Studio entry card |
| `/seller/library` | Seller's products and their live games (`/seller` redirects here) |
| `/seller/studio` | Chat-first Game Studio: `?productId=...&goal=...` (`&n=` starts a fresh session) |
| `/shop` | Buyer shop home |
| `/games` | Vertical playable feed; `?start=<packageId>` opens on that game (`/buyer` redirects here) |
| `/product/[productId]` | Product page; `?game=<template>&consolation=1` show game and consolation context |

## Environment flags

Read from `.env.local` (see `.env.example`). Nothing else is read from the environment by the app.

| Flag | Values | Default | Effect |
| --- | --- | --- | --- |
| `CHAT_ENGINE` | `harness`, `mock`, `mcp` | `harness` | Seller chat engine for new studio sessions. `harness`: in-process bridge to Raqmi's seller harness at `HARNESS_URL`, falls back to mock if `/health` fails. `mock`: built-in engine only. `mcp`: external engine via `/api/mcp/chat`, falls back to mock if no engine polled in the last 30 s. |
| `HARNESS_URL` | URL | `http://localhost:3001` | Seller harness base URL (used when `CHAT_ENGINE` is `harness` or unset). |
| `GAME_ENGINE` | `mock`, `mcp` | `mock` | Reported by `/api/demo/status`. Module resolution does not depend on it: a template registered over the game MCP always replaces the built-in mock for that template id. |
| `MCP_TOKEN` | string | unset | If set, `/api/mcp/chat` and `/api/mcp/game` require `Authorization: Bearer <token>`. Unset = open (localhost demo). The MCP scripts send it as the bearer. |

## Scripts

`npm run dev | build | start | lint` from `package.json`. Node scripts (run from `app/`, most need `npm run dev` running):

| Command | What it checks |
| --- | --- |
| `node scripts/smoke-api.mjs [baseUrl]` | HTTP API end to end with the mock chat engine: studio turns, publish, feed, play, verdict, voucher, tries, 409 `no_tries_left`, consolation |
| `node scripts/smoke-harness.mjs [baseUrl]` | Same flow through the harness bridge (needs the harness running on `HARNESS_URL`) |
| `node scripts/mcp-smoke.mjs [baseUrl]` | Lists tools, resources and prompts on both MCP servers and calls a few |
| `node scripts/register-sample-game.mjs [baseUrl]` | Registers `perfect-fill@0.2.0` over the game MCP, validates, simulates a win and a rejected cheat |
| `node scripts/test-replay.mjs` | Determinism of the reference module's `replay()` (no server needed) |

`baseUrl` defaults to `http://localhost:3000`.

## Docs

- [docs/integrate-chat-engine.md](docs/integrate-chat-engine.md): step-by-step for Raqmi (chat engine)
- [docs/integrate-game-engine.md](docs/integrate-game-engine.md): step-by-step for Guru (game engine)
- [docs/architecture.md](docs/architecture.md): layers, session bus, seller turn flow, buyer hot path, state, engine selection
- [docs/api.md](docs/api.md): every HTTP route
- [docs/mcp.md](docs/mcp.md): chat and game MCP servers, tools, resources, prompts, client setup
- [docs/game-modules.md](docs/game-modules.md): GameModule contract and the reference module
- [HANDOFF.md](HANDOFF.md): engine handoff for Raqmi and Guru
- `skills/chat-engine/SKILL.md`, `skills/game-engine/SKILL.md`: integration guides (also served as MCP prompts)

## Status: mock vs real

| Area | Status |
| --- | --- |
| UI, HTTP API, session bus, MCP servers | Real |
| Server verdicts (single-use plays, expiry, too fast, replay check, budgets, tries) | Real logic, in-memory |
| State (products, sessions, packages, plays, vouchers) | In-memory, lost on restart; Reset demo re-seeds |
| Products and the three seed games | Sample data (`src/lib/mock-data.ts`, `src/lib/server/fixtures.ts`) |
| Seller chat | Raqmi's seller harness by default; built-in mock when the harness is down or `CHAT_ENGINE=mock` |
| Games | Built-in mock modules for `perfect-fill`, `cap-toss`, `case-match`; `perfect-fill@0.2.0` is a real external module once registered |
| Vouchers, payments, storefront | Simulated (`simulated: true`), no commerce integration |
