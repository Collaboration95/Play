# Game contract

Every Playables game is **one file**, `games/<slug>/game.js`, plus `games/<slug>/meta.json`.
The host page loads `web/sdk/pg.js` first, so the global `PG` exists when your file runs. Don't load any libraries, fetch anything, or touch the DOM. Draw only on the canvas the host gives you.

## Files

`games/<slug>/meta.json`
```json
{
  "slug": "cap-toss",
  "productId": "cap-white",
  "title": "Cap Toss",
  "howTo": "Flick the matching cap!",
  "mechanic": "flick",
  "target": 300,
  "music": "bouncy"
}
```
- `productId` must exist in `data/products.json`.
- `target` is the score a decent first-time player reaches. Beating it unlocks the voucher.
- `music` is one of `bouncy`, `chill`, `tense`, `silly`.

`games/<slug>/game.js`
```js
PG.start({
  meta: { title: 'Cap Toss', howTo: 'Flick the matching cap!', target: 300, music: 'bouncy' }, // same as meta.json
  init(api) { /* reset ALL state here; called again on replay */ },
  update(dt, api) { /* dt in seconds */ },
  draw(g, api) { /* g is a CanvasRenderingContext2D in 360x640 logical px; redraw everything */ },
  onDown(x, y, api) {}, onMove(x, y, api) {}, onUp(x, y, flick, api) {}, // flick = {vx, vy, dx, dy, ms}
});
```

## What the host does for you (don't re-implement these)
- 360×640 canvas, scaled to fit the screen. Tap to play, a 3-2-1 countdown, a **20-second timer**, and the score and timer bar along the top (keep the top 60 px free of important things). It also handles the "time's up" screen and postMessage to the feed.
- `api.t` (seconds played), `api.timeLeft`, `api.pace` (0→1 over the round), `api.stage` (0 = easy, 0–7 s; 1 = busy, 7–15 s; 2 = rush, the last 5 s). **Use `stage` or `pace` to ramp speed or how often things spawn.**
- `api.addScore(n, x, y)` adds points and shows a pop at x,y. Negative numbers are allowed.
- `api.sfx(name)`: `tap hit good miss whoosh splash coin pop boing`.
- `api.fx.burst(x,y,color)`, `api.fx.pop(x,y,text,color)`, `api.fx.shake(n)`, `api.fx.confetti()`.
- `api.pointer` = `{x, y, down, vx, vy}`.
- Helpers: `api.rand(a,b)`, `api.pick(arr)`, `api.clamp`, `api.lerp`, `api.dist`.
- Music starts and speeds up on its own. Don't make your own AudioContext.
- `api.end()` ends the round early. Usually you don't need it.

## Drawing kit: `api.draw` (use it, it's the house style)
- `bg(g, topColor, bottomColor)`: a gradient background.
- `bean(g, x, y, {color, s, mood, t, walk, look:{x,y}, facing, squash, hat:(g,x,y,s)=>{}})`: a round cartoon character standing at (x,y) with its feet there. `mood` is `neutral happy sad shock ko wet`. `t` should be `api.t` (plus a per-character offset) for the idle wobble. `walk: 1` makes it bounce and move its legs.
- `cap(g, x, y, {color, brim, logo, logoText, facing, s, rot})`: a baseball cap.
- `cloud(g,x,y,s,color)`, `sun(g,x,y,s,t)`, `blob(g,x,y,rx,ry,color,{lw,rot})`, `roundRect(g,x,y,w,h,r,color,lw)`, `text(g,str,x,y,{size,color,stroke})`, `eyes`, `mouth`, `shade(hex, -1..1)`, `INK` (the outline colour).
- To draw a product that has no helper, draw it yourself with thick `INK` outlines (lineWidth 3–4), flat fills, one highlight, and cute faces welcome.

## The product: `api.product`
`{ id, title, price, color, accent, logoText, variants:[{name,color}], photo, image }`. **The in-game product must look like the listing:** same main colour (`color`), same logo or accent colour (`accent`, `logoText`), same rough shape. If it has `variants`, use them (for example, colour matching). `image` is the real photo, which loads asynchronously and may be null. You may draw it small, but the cartoon version is preferred in game. The real photo gets its big reveal in the feed after the game.

## Design rules
1. **One verb** (tap, drag, flick, hold, swipe), with a **moving target**. Understood in 2 seconds without reading anything.
2. The product's benefit *is* the mechanic: the cap shades or matches, the raincoat keeps people dry, the bottle keeps ice cold.
3. Fun in 20 seconds: instant feedback on every action (sound, burst, pop), a visible ramp-up in stage 1 and a frantic stage 2, and characters reacting (moods).
4. Scores should land around 100–800. Set `target` so a first-timer just about beats it.
5. Must be playable by **touch on a phone and mouse**. Big hit areas (≥ 44 px).
6. No `Math.random`-only chaos: the player should feel skill matters.
7. Budget: under 350 lines, 60 fps on a phone, no allocations in hot loops beyond small arrays.

## Testing
`node scripts/check-game.mjs <slug>` (headless Chromium) loads the game, auto-starts it, sends random taps and drags for 6 s, and fails if there are any errors, no frames, or the score never changes. Every game must pass. Open `http://localhost:5130/play/<slug>` to play it yourself.
