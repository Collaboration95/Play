# Shopee Play

Next.js 16 (App Router, React 19, Tailwind v4, shadcn/ui) app for Shopee Play. Sellers open the studio, answer a few
question cards from a chat engine, approve a game plan, watch it build and publish a playable game for a product.
Buyers swipe a vertical feed of those games, play, and get a server-verified verdict and a (simulated) voucher. The
app owns the UI, HTTP API, state, plan validation and the build queue, and talks to two engines: the seller chat
engine (Raqmi; HTTP harness today, chat MCP as the target) and the game engine (Guru; game MCP). The seller chat has
no mock fallback: if the chat engine is down the studio shows an error with Retry.

## Quick start

Requires Node >= 20.

```bash
cd prototypes/app
npm install
npm run dev        # http://localhost:3000
```

Optional: `cp .env.example .env.local` and edit the flags below. The default chat engine is the seller harness on
`HARNESS_URL`; start it first (see [HANDOFF.md](HANDOFF.md)) or run with `CHAT_ENGINE=mock` for a self-contained test.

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
| `/` | Two buttons: Seller (`/seller-centre`) and Buyer (`/games`) |
| `/demo` | Engine status and Reset demo |
| `/seller-centre` | Seller back-office home with the studio entry card |
| `/seller/library` | Seller's products and their live games (`/seller` redirects here) |
| `/seller/studio` | Chat-first studio: `?productId=...&goal=...` (`&n=` starts a fresh session) |
| `/shop` | Buyer shop home |
| `/games` | Vertical playable feed; `?start=<packageId>` opens on that game (`/buyer` redirects here) |
| `/product/[productId]` | Product page; `?game=<template>&consolation=1` show game and consolation context |

## Environment flags

Read from `.env.local` (see `.env.example`). Nothing else is read from the environment by the app.

| Flag | Values | Default | Effect |
| --- | --- | --- | --- |
| `CHAT_ENGINE` | `harness`, `mcp`, `mock` | `harness` | Seller chat engine for new studio sessions. `harness`: in-process bridge to Raqmi's seller harness at `HARNESS_URL`. `mcp`: external engine via `/api/mcp/chat`. `mock`: built-in scripted engine, explicit opt-in. No fallback: if the engine is unavailable (`/health` fails, or no MCP poll in 30 s) `POST /api/seller/chat` returns 503 `chat_engine_unreachable`. |
| `HARNESS_URL` | URL | `http://localhost:3001` | Seller harness base URL (used when `CHAT_ENGINE` is `harness` or unset). |
| `GAME_ENGINE` | `mock`, `mcp` | `mock` | Reported by `/api/demo/status` only. A template registered over the game MCP replaces the built-in mock for that id; queued build jobs go to an external engine whenever it polls `wait_for_game_plan`, else to the in-process mock game engine. |
| `MCP_TOKEN` | string | unset | If set, `/api/mcp/chat` and `/api/mcp/game` require `Authorization: Bearer <token>`. Unset = open (localhost demo). The MCP scripts send it as the bearer. |

## Scripts

`npm run dev | build | start | lint` from `package.json`. Node scripts (run from `app/`, most need `npm run dev` running):

| Command | What it checks |
| --- | --- |
| `node scripts/smoke-api.mjs [baseUrl]` | HTTP API end to end with the mock chat engine (start the app with `CHAT_ENGINE=mock`): studio turns, plan, build, publish, feed, play, verdict, voucher, tries, 409 `no_tries_left`, consolation |
| `node scripts/smoke-harness.mjs [baseUrl]` | Same flow through the harness bridge (default `CHAT_ENGINE`; needs the harness on `HARNESS_URL`) |
| `node scripts/mcp-smoke.mjs [baseUrl]` | Lists tools, resources and prompts on both MCP servers and calls a few |
| `node scripts/register-sample-game.mjs [baseUrl]` | Registers `perfect-fill@0.2.0` over the game MCP, validates, simulates a win and a rejected cheat |
| `node scripts/test-replay.mjs` | Determinism of the reference module's `replay()` (no server needed) |

`baseUrl` defaults to `http://localhost:3000`.

## Docs

- [docs/integrate-chat-engine.md](docs/integrate-chat-engine.md): step-by-step for Raqmi (chat engine)
- [docs/integrate-game-engine.md](docs/integrate-game-engine.md): step-by-step for Guru (game engine)
- [docs/architecture.md](docs/architecture.md): layers, session bus, seller turn flow, generation jobs, buyer hot path, engine selection
- [docs/api.md](docs/api.md): every HTTP route
- [docs/mcp.md](docs/mcp.md): chat and game MCP servers, tools, resources, prompts, client setup
- [docs/game-modules.md](docs/game-modules.md): GameModule contract and the reference module
- [HANDOFF.md](HANDOFF.md): current state, how to run, smokes, what is next for Raqmi and Guru
- `skills/chat-engine/SKILL.md`, `skills/game-engine/SKILL.md`: integration guides (also served as MCP prompts)

## Status: mock vs real

| Area | Status |
| --- | --- |
| UI, HTTP API, session bus, MCP servers | Real |
| Server verdicts (single-use plays, expiry, too fast, replay check, budgets, tries) | Real logic, in-memory |
| State (products, sessions, packages, plays, vouchers) | In-memory, lost on restart; Reset demo re-seeds |
| Products and the three seed games | Sample data (`src/lib/mock-data.ts`, `src/lib/server/fixtures.ts`) |
| Seller chat | Raqmi's seller harness by default (503 + Retry when it is down); chat MCP engine with `CHAT_ENGINE=mcp`; scripted mock only with `CHAT_ENGINE=mock` |
| Game builds | GamePlan validation and job queue real; builds by an external engine over the game MCP, else the in-process mock game engine |
| Games | Built-in mock modules for `perfect-fill`, `cap-toss`, `case-match`; `perfect-fill@0.2.0` is a real external module once registered |
| Vouchers, payments, storefront | Simulated (`simulated: true`), no commerce integration |

## Data (SQLite)

State lives in SQLite through Node's built-in `node:sqlite` (Node >= 22.13; no native build). File: `DATABASE_URL` (a path) or `prototypes/app/data/shopee-play.db` (gitignored). One key/JSON-value table per store map (`src/lib/server/db/`), versioned with `PRAGMA user_version`; `store()` keeps its Map API, in-place edits are flushed every 500 ms and on exit. An empty database is migrated and seeded on first request; `POST /api/demo/reset` or `npm run db:seed` (app running) wipes and reseeds: 8 products across HydroMei Official Store (`shop-demo`, Shopee Mall, owner Mei, default seller; hero `bottle-001` "750ml Water Bottle (BPA Free)", RM30.00, rating 4.9, 2.3k sold, 8 images) and UrbanNest Lifestyle (`shop-mall`, Preferred), buyer Aina, three live feed games (Perfect Fill on the light blue 750ml bottle, Win RM5 off; Cap Toss on the orange cap, Win RM3 off; Case Match on the purple phone case, Win RM5 off), an ended game, a draft plan, a generating job and a ready job. The shop name is one constant: `MEI_SHOP_NAME` in `src/lib/mock-data.ts`. The bus and long-poll waiters stay in memory.
