// Shopper flow screenshots: node scripts/flow-shop.mjs <outdir> [base]
// Phone 390x844 @2x: home, feed, mid-game, end card ~1s and ~4s, product page, cart. Desktop 1440x900: home, feed.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const [out = 'shots', base = 'http://localhost:5130'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const errors = [];
const watch = (p, tag) => {
  p.on('pageerror', e => errors.push(`${tag} pageerror ${e.message}`));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(`${tag} console ${m.text()}`); });
};
const b = await chromium.launch();

// ---- phone ----
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const p = await ctx.newPage(); watch(p, 'phone');
await p.goto(base + '/'); await p.evaluate(() => localStorage.clear()); await p.reload();
await p.waitForSelector('.tile img'); await p.waitForTimeout(1200);
await p.screenshot({ path: `${out}/1-home.png` });

await p.click('.tabbar .tab-play'); await p.waitForTimeout(2500);
await p.screenshot({ path: `${out}/2-feed.png` });

// start the round by tapping the game canvas
await p.mouse.click(195, 380); await p.waitForTimeout(6000);
await p.screenshot({ path: `${out}/3-mid-game.png` });

// fake the end of the round from inside the active iframe
const slug = await p.evaluate(() => location.hash.split('/')[1]);
const fr = p.frames().find(f => f.url().includes('/play/' + slug));
await fr.evaluate(() => parent.postMessage({ source: 'pg', type: 'end', score: 420, target: 300 }, '*'));
await p.waitForTimeout(900 + 1000); await p.screenshot({ path: `${out}/4-end-1s.png` });
await p.waitForTimeout(1200); await p.screenshot({ path: `${out}/5-end-2s.png` });
await p.waitForTimeout(1800); await p.screenshot({ path: `${out}/6-end-4s.png` });

await p.click('#ec-see'); await p.waitForTimeout(700);
await p.screenshot({ path: `${out}/7-product.png` });
await p.click('#pp-add'); await p.waitForTimeout(300);
await p.click('#s-product [data-cart]'); await p.waitForTimeout(500);
await p.screenshot({ path: `${out}/8-cart.png` });

// back navigation: close sheet, back to feed
await p.click('#scrim', { position: { x: 20, y: 100 } }); await p.click('#s-product [data-back]'); await p.waitForTimeout(800);
const backTo = await p.evaluate(() => location.hash);
// home -> product without game voucher
await p.click('.tabbar .tab-home'); await p.waitForTimeout(400);
await p.click('.tile:nth-child(2)'); await p.waitForTimeout(500);
await p.screenshot({ path: `${out}/9-product-plain.png` });

// ---- desktop ----
const d = await b.newPage({ viewport: { width: 1440, height: 900 } }); watch(d, 'desktop');
await d.goto(base + '/'); await d.waitForSelector('.tile img'); await d.waitForTimeout(1000);
await d.screenshot({ path: `${out}/10-desktop-home.png` });
await d.goto(base + '/#play'); await d.waitForTimeout(2500);
await d.screenshot({ path: `${out}/11-desktop-feed.png` });
await d.keyboard.press('ArrowDown'); await d.waitForTimeout(1200);
const afterKey = await d.evaluate(() => location.hash);
await d.mouse.move(720, 450); await d.mouse.wheel(0, 120); await d.waitForTimeout(1200);
const afterWheel = await d.evaluate(() => location.hash);

console.log(JSON.stringify({ backTo, afterKey, afterWheel, errors }, null, 2));
await b.close();
