# Playables — spec v1 (11:50, 5 Dec)

**One line:** a swipeable feed of 20-second mini-games instead of Shopee Live. Each game is generated from one product listing, playing it *is* trying the product, and your score unlocks its voucher.

**Person / moment / workaround**
- **Seller:** Aiman sells a RM49 raincoat from home. His product video gets scrolled past in under a second. A real ad or a playable ad needs a studio, so it's out of reach.
- **Buyer:** shoppers already play games inside the Shopee app for vouchers (Shopee Candy, Shopee Farm), but those games sell nothing in particular. Attention goes to the game, not the product.
- **The gap:** games hold attention, and products need it. Nobody connects them for each product, because making a game per product costs a studio.

**Track:** 2, AI-Native. Every small seller gets a custom playable ad for every listing in seconds, which wasn't possible before. The Shopee × Garena story is unique to Sea.

**The one moment:** a judge names any product from their bag (say, an umbrella). The seller studio shows *"Designing: dodge the rain, the umbrella protects you… writing game… testing… fixed 1 error… live"*. About 30 seconds later the judge swipes the feed on a phone, and their umbrella is a game. They play, score 820, unlock RM5 off and tap Add to cart.

## Screens (max 2)

| Code | Screen | Primary action |
|---|---|---|
| S1 | **Feed** (phone, vertical, swipe): each card is a live game in a sandboxed iframe with a product/price overlay, then an end card (score → voucher → Add to cart) | Swipe, play |
| S2 | **Seller studio** (laptop): product title, photo and one selling point → visible build steps → "Live in feed" | Generate |

## How it works
1. **Design** (`gpt-6.2-sol`, structured output): listing → `{mechanic, how the product's benefit maps to the mechanic, win condition, copy, palette}`. Examples: raincoat → dodge the rain; power bank → keep the phone alive; non-stick pan → flip pancakes; tumbler → keep the drink cold.
2. **Write:** the model writes one single-file JS game against a tiny host SDK. `PG.canvas` is 360×640, `PG.product` is the product image, `PG.score(n)`, `PG.end()`, and the host enforces a 20-second timer.
3. **Test and repair loop** (plain code): run it in a hidden sandboxed iframe for 3 seconds with simulated input. Catch errors, check that it draws frames and that `score` and `end` are called. On failure, send the error log back to the model to fix, up to 2 tries. The room sees this happen, and it's the Codex-style self-repair story.
4. **Fallback:** 4 hand-built templates (catch, dodge, stack, tap-timing) that the model fills with parameters, used if generated code still fails.
5. **Product sprite:** the photo, masked into a circle. Background removal with `gpt-image-2.6-flare` is a stretch goal.
6. **Feed:** pre-seed 6 games so the feed is full. New games are pushed to the top over SSE.

## Done means
- [ ] Feed swipes smoothly on a phone, games are playable by touch, and the end card shows the voucher.
- [ ] Any product title and photo becomes a playable game in under 45 seconds, with build steps visible.
- [ ] A broken generation is repaired, or falls back to a template; the feed never shows a broken game.
- [ ] 6 pre-seeded games are good enough to demo even with no network.

## Out of scope
Genie or world models (too slow and risky; this is the "very small games" version), real Shopee, analytics, accounts. Stretch (Track 1): track plays → add-to-cart for each mechanic and favour the mechanics that sell.
