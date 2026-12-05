# Play

Every product becomes a 20-second game. Shoppers play it, a mystery box reveals the real product, and their score unlocks a voucher and a leaderboard rank. Sellers make a game for any product by describing it in a chat (typed or spoken); an AI designs it, writes it, tests it on a headless phone, repairs it, and publishes it to every shopper's feed live.

- **Live:** https://playables.18-139-127-128.sslip.io/home (pick a side) · https://playables.18-139-127-128.sslip.io (shopper app "Play") · https://playables.18-139-127-128.sslip.io/studio (Seller Studio)
- **Demo flows, step by step with screenshots:** open `docs/demo-flows.html` in a browser
- **Demo script:** `DEMO.md` · **Game format:** `GAME-CONTRACT.md`

## Run locally
```bash
cd submission
npm install            # Playwright, used by the game tester
npx playwright install chromium
echo "OPENAI_API_KEY=sk-..." > .env
PORT=5130 node server.js
# shopper: http://localhost:5130   seller: http://localhost:5130/studio
```

## How it works
- `server.js`: dependency-free Node server: apps, game host pages, feed, plays/leaderboards, SSE live updates, `/token` for GPT Realtime voice, `/api/demo-reset`.
- `lib/generate.js`: seller idea → "game director" design (Responses API, structured output) → streamed game code → headless Playwright test (`scripts/check-game.mjs`) → up to 2 repairs → template fallback.
- `web/sdk/pg.js`: the game kit every game runs on (canvas, touch, 20 s timer, pace ramp, cartoon drawing helpers, WebAudio music and sound effects).
- `games/`: 16 handmade games, one per product idea, all passing `node scripts/check-game.mjs all`.
- `web/index.html` + `shop.js`: shopper app (Home, Play feed, Product page). `web/studio.html` + `studio.js`: Seller Studio (Dashboard, Game chat, Live screen).
