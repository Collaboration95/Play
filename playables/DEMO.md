# Playables: demo, worked backwards (v1, 5 Dec)

This is the source of truth for scope. If a feature doesn't appear in this script, it's out.
Where it disagrees with `SPEC.md`, this file wins.

## The pitch in one line
A boring product becomes a 20-second game. You play it, and the payoff is the real product revealed like opening a mystery box.

## Demo (v3): Studio creates the game first, then the phone plays it
**Setup:** the MacBook browser runs **Seller Studio** at `https://playables.18-139-127-128.sslip.io/studio` (screen share). The iPhone runs **Play** from the home screen (Safari → Share → Add to Home Screen on `/`), mirrored. Both use one server; a publish reaches the phone in under a second. Before going on stage, run `curl -XPOST <url>/api/demo-reset` to clear rehearsal games.

| Time | Device | What happens |
|---|---|---|
| 0:00–0:40 | Slides | The problem: small sellers' listings get scrolled past; Shopee's games hold attention but sell nothing in particular. |
| 0:40–2:40 | MacBook, Studio | Dashboard, "Welcome back, Aiman" → **Create a game for this product** (cap) → **tap the mic and say the idea**, or tap an idea chip (sends on one tap) → build steps (reading the listing → designing → writing → testing on a virtual phone) → **play it right in the chat** → **Publish to Play** on the card → live screen: plays / best / vouchers and a QR code. |
| 2:40–4:30 | iPhone, Play + judge | Home → orange **"Play a game, win a voucher"** banner (or the **Play** tab) → the new game is at the top of the feed with **"New game ↑"** → play (20 s) → **mystery box opens to the real product** → voucher → **See product** → Add to cart. The judge can scan the Studio's QR and play; plays show up live in the Studio stats. |
| 4:30–6:00 | Slides | How it works: game director prompt → code → headless test and repair → publish. Track 2, plus how we used Codex. |

**Fallbacks:** keep a finished build open in a spare Studio tab in case a live build stalls; if the mic fails, tap an idea chip; open the Studio on the public URL (a localhost Studio still points its QR at the public URL).

## Products (to make random things interesting)
Use boring products, so the game is where the surprise comes from.

| Product | Game | Role |
|---|---|---|
| Dish sponge | Scrub the greasy pans (tap or rub) | Seeded, the one played in the demo |
| **Cap (white, red logo; variants in red / navy / black)** | Cap colour toss: flick the right-colour cap onto the right person in a moving crowd | **Hero product for the live build** |
| Water bottle | Catch the ice cubes before they melt | Seeded |
| Socks | Match the pairs from the laundry (tap pairs) | Seeded |
| Power bank | Keep the phone alive, catch the bolts | Seeded |
| Raincoat | Raincloud chase: rain on the one person without a raincoat | Seeded |
| Instant noodles | Stop the timer at 3:00 exactly (tap timing) | Seeded |

## What we build (scope)
**Shopper app (phone, `/`):**
- Shopee-style home grid with a bottom nav: Home · **Play** · Cart · Me.
- Play feed: vertical swipe; each card is a sandboxed iframe running a game, with a product/price chip.
- Game flow: tap to start → 3-2-1 → 20 s → end.
- End card: score → coins → mystery-box reveal of the real product photo → voucher (if over the target) → leaderboard rank → Add to cart.
- Cart: the item with the voucher line applied. No checkout.
- Leaderboard: per game, seeded with fake names, and real plays get added.

**Seller app (laptop, `/seller`):**
- Seller Centre product list → product page (title, photo, price) → **Create a Game** playground.
- Playground: a prompt box, a live build-steps log, a preview iframe, one tweak box, and **Publish to feed** (pushed to all phones over SSE).

**Games (simple rules, real charm):**
- **Product fidelity:** the in-game product must match the listing: same colour, same logo or mark, same shape. A white cap with a red logo is a white cap with a red logo in the game. If a listing has variants (colours), the game can use them all.
- **Mechanics are primitive but fun:** one verb, a moving target. Examples:
  - Cap colour toss: a crowd of moving people, each wearing a colour. Flick the matching-colour cap onto the right person.
  - Raincloud chase: you are a cloud under your fingertip. Rain on the one person *not* wearing the raincoat as they run around.
  - Catch, dodge, match, stop-the-timer, follow-the-target: the same idea, re-skinned to suit the product.
- **Art style:** bold flat cartoon with chunky outlines, round bean-shaped characters with big eyes, bright flat colours, squash-and-stretch, and silly reactions. Cartoonish, not bare primitive shapes, and not copied from any existing game. The host SDK ships the character and effects helpers so generated code stays short.
- The real product photo appears only in the end reveal.
- A host SDK gives every game the same feel for free: 360×640 canvas, a 20 s timer, a 3-2-1 countdown, a three-stage pace ramp (easy → busy → final 5 s rush), score pops, **background music and sound effects** (WebAudio chiptune loop with a few moods, no audio files), and `PG.score()` / `PG.end()`.

## How generation works (start simple, step up only if needed)
1. **Step 1, try first:** Responses API (`gpt-6.2-sol`), plus our own loop. Design call (structured) → code call → headless test (Playwright: no errors, frames drawn, input works, `score` and `end` are called) → on failure, send the errors back, max 2 repairs → fall back to a template.
2. **Step 2, only if step 1 makes bad games:** a game-maker agent (Agents SDK or Codex SDK) that writes, runs, and fixes `game.js` in a sandbox folder.
- Target: prompt to playable preview in under 45 s, with each step visible as it happens.

## Optional polish
- ElevenLabs voice lines for the announcer ("Three, two, one!", "Box unlocked!", "You're number seven!"), generated once and cached as audio files. This is extra; the WebAudio music and sound effects come first.

## Hosting
Develop on localhost. Once the full flow works end to end: deploy to Lightsail with an sslip.io URL (`deploy-fast`), and use that URL for the QR code, agent-driven testing, and the submission.

## Out of scope
Real Shopee, payments, accounts, analytics, a full chat editor, putting the product into real-world footage, Genie or world models.
