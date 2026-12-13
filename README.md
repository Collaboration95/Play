<p align="center">
  <img src="docs/images/banner.gif" width="880" alt="Three cartoon beans: one bonks another on the head with a baseball bat, his cap flies onto a shopper who wins RM5 off, then the scene swipes up to the next game.">
</p>

# Shopee Play: every product is a 20-second game

**Sea × OpenAI Regional Codex Hackathon · Malaysia · Team Bridge**

A cap, a sponge, a raincoat. Boring things get scrolled past. Shopee Play turns each one into a tiny game in a swipe feed. **Play for 20 seconds, a mystery box opens to the real product, and a good score unlocks a voucher.** Sellers make the game by describing it in a chat, and it reaches every shopper's phone the moment they hit publish.

[**Play the 16 minigames ↗**](https://18-139-127-128.sslip.io/arcade/mini/play/) · [**All games ↗**](https://18-139-127-128.sslip.io/arcade/)

[**Open Shopee Play ↗**](https://playables.18-139-127-128.sslip.io/home) (pick shopper or seller) · [**Shop ↗**](https://playables.18-139-127-128.sslip.io) · [**Seller Studio ↗**](https://playables.18-139-127-128.sslip.io/studio)

> **Everything runs from [`playables/`](playables/)**, the source code for our submission.

### Pitch deck

[**▶ View the slides**](https://raw.githack.com/frankiekyt/Team_Bridge/main/pitch/index.html) · [**PDF**](pitch/Shopee-Play-pitch.pdf) · [Script](pitch/script.txt) · [FAQ](pitch/faq.txt)

[![Shopee Play pitch deck](pitch/cover.jpg)](https://raw.githack.com/frankiekyt/Team_Bridge/main/pitch/index.html)

<details><summary>All slides</summary>

![All slides](pitch/slides.jpg)

Keys: → next · 1–8 jump · 9 appendix · 0 intro · n notes · f fullscreen. The HTML is self-contained and works offline.
</details>

![The shopper app: tap Play on the home page, play a 20-second cap game, the box opens to the real cap with an RM5 voucher, then the product page shows the voucher applied](docs/images/shop.jpg)

## How to play

1. **Tap Play.** One banner on the home page opens the feed. Every card is a real game for a real product.
2. **Play for 20 seconds.** One finger, one verb: flick, tap, catch or rub. Swipe the bar at the bottom to skip to the next game at any time.
3. **Open the box.** Your score counts up, the box shakes, and out comes the real product. Beat the target and the voucher is yours, along with your rank on the game's leaderboard.
4. **Shop it.** The product page already has the voucher applied. Add to cart, or swipe on to the next game.

## Make a game in a minute

![The Seller Studio: pick a product, say the idea, play the built game in the chat, then publish it to Shopee Play](docs/images/studio.jpg)

The seller picks a product and says an idea out loud, or taps one. About 45 seconds later the game is playable inside the chat. **Publish to Play** puts it at the top of every shopper's feed, and a QR code lets anyone in the room play it straight away. Plays and vouchers then show up live in the Studio.

## Inside

**The Studio is a game director.** One structured call designs the game from the listing (colours, logo, variants) and the seller's idea. A second call writes the code. A headless phone then plays it and checks that it draws, takes input and finishes with a score. Failures go back for up to two repairs, and if it still fails the seller gets a tested template for that product, never a broken game.

**Every game is one file on a shared kit.** [`pg.js`](playables/web/sdk/pg.js) owns the canvas, touch, the 3-2-1 countdown, the 20-second timer, the pace ramp, the bean characters, sound effects and chiptune music. Generated games only write the rules, so they stay short and always look like they belong together. The cap in the game is the cap in the listing.

**One Node server, no framework.** It serves both apps, the feed, the leaderboards and the game pages, and pushes new games to phones over server-sent events. GPT-6.2 Sol (Responses API) generates the games. GPT Realtime transcribes the seller's voice and never talks back.

## Run locally

Requires **Node.js 24+**.

```sh
gh repo clone frankiekyt/Team_Bridge
cd Team_Bridge/playables
npm install && npx playwright install chromium
echo "OPENAI_API_KEY=sk-..." > .env
node --env-file=.env server.js
```

Open **http://localhost:5130/home** to pick a side, or go straight to **http://localhost:5130** for the shop and **http://localhost:5130/studio** for the Studio. The 16 handmade games and the shop work without a key. Building new games and voice input need one. Before a demo, `curl -XPOST localhost:5130/api/demo-reset` hides every game made in rehearsal.

Generating games runs a headless Chromium check, so keep `npx playwright install chromium` in the setup (the shop and the 16 handmade games run without it).

## Repository guide

| Path | What's there |
| --- | --- |
| [`playables/`](playables/) | Source code for the submission |
| [`pitch/`](pitch/) | Pitch deck, presentation script and FAQ |

---

Built in a day by **Frankie Kok, Guru Prasath, Xavier Loo and Syafiq Daniel**. Products, prices and vouchers are demo data; vouchers are simulated and never charge or pay anything. Every character and game is drawn in code.
