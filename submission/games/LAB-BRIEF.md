You are building 2 small HTML5-canvas mini-games for **Playables**, a Shopee-style swipe feed where each product listing is a 20-second mini-game (hackathon, deadline today, work fast but with quality).

Repo app folder: /Users/speedpowermac/.t3/projects/oai-sea/submission

## Read first (short, required)
1. submission/GAME-CONTRACT.md — exact file format, host SDK API (`api.*`), drawing kit (`api.draw.*`), design rules. Non-negotiable.
2. submission/games/cap-toss/game.js + meta.json — the reference game: house style + quality bar. Copy its structure. Do NOT modify it.
3. submission/web/sdk/pg.js — the host SDK (helpers bean, cap, cloud, sun, blob, roundRect, text, eyes, mouth, shade, INK; fx; sfx names).
4. submission/data/products.json — product ids, colours (`color`, `accent`, `logoText`, `variants`).

## Rules
- ONLY write inside submission/games/<your two slugs>/ (game.js + meta.json each). Touch nothing else. No git commits.
- meta.json: {"slug","productId","title","howTo","mechanic","target","music","order":50}. game.js: `PG.start({...})`, under 350 lines, no Math.random-only chaos, no DOM, no libraries.
- One verb, a moving target, understood in 2 s. The product's benefit IS the mechanic. Use api.stage / api.pace to ramp (calm 0–7 s, busy 7–15 s, frantic last 5 s). Instant feedback on every action (sfx + burst/pop), characters react with moods (happy/sad/shock/wet/ko). Big touch targets (≥44 px). Keep the top 60 px free. Scores ~100–800; set `target` so a first-timer just beats it.
- Art: bold flat cartoon, chunky INK outlines (lineWidth 3–4), bright flat colours, round bean characters (api.draw.bean) with big eyes, squash-and-stretch. Draw the product big and recognisable using api.product.color / accent / logoText (and variants if any). Make the background a real scene (not plain gradient only): ground, props, depth.
- The game must also score when a bot sends random taps/drags for 6 s (the checker does that), so random input should occasionally score.

## Test (server already running at http://localhost:5130; if `curl -s localhost:5130/api/health` fails, run `cd submission && PORT=5130 node server.js &`)
- `cd /Users/speedpowermac/.t3/projects/oai-sea/submission && node scripts/check-game.mjs <slug>` must pass.
- Screenshot: `node scripts/shot.mjs "http://localhost:5130/play/<slug>?autostart=1" /tmp/<slug>.png 7000` — then LOOK at the PNG (open/read the image) and judge it: is the product recognisable, is the scene rich, does it look like cap-toss quality? Iterate until yes. Also try 15000 ms.
- Play it at http://localhost:5130/play/<slug> mentally/by reading code: is skill rewarded? does it ramp?

## Done
Both games: checker passes + you looked at the ~7 s screenshot and it looks cap-toss quality. Final message: for each slug, one line on the mechanic, the target, and anything you're unsure about.

## Your two games
