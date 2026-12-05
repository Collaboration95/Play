// Captures every demo step from a live base URL as JPEGs (for the flow guide). node scripts/capture-flows.mjs <outdir> [base]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const [out, base = 'https://playables.18-139-127-128.sslip.io'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const b = await chromium.launch();
const errs = [];
const shot = (p, name) => p.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 72 });
await fetch(base + '/api/demo-reset', { method: 'POST' });

// ---------- buyer (phone) ----------
const ph = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1.5, hasTouch: true });
ph.on('pageerror', e => errs.push('phone: ' + e.message));
await ph.goto(base + '/'); await ph.waitForTimeout(1800); await shot(ph, 'b1-home');
await ph.click('.tabbar [data-tab=play]'); await ph.waitForTimeout(2500); await shot(ph, 'b2-feed');
await ph.mouse.click(195, 470); await ph.waitForTimeout(8500); await shot(ph, 'b3-playing');
// finish the round with a winning score (same message the game sends at time-up)
const gf = ph.frames().find(f => f.url().includes('/play/cap-toss'));
await gf.evaluate(() => parent.postMessage({ source: 'pg', type: 'end', score: 420, target: 300 }, '*'));
await ph.waitForTimeout(2300); await shot(ph, 'b4-box');
await ph.waitForTimeout(2600); await shot(ph, 'b5-endcard');
await ph.click('#ec-see'); await ph.waitForTimeout(1200); await shot(ph, 'b6-product');
await ph.click('#pp-add'); await ph.waitForTimeout(500); await ph.click('#s-product [data-cart]'); await ph.waitForTimeout(700); await shot(ph, 'b7-cart');
await ph.goto(base + '/#play'); await ph.waitForTimeout(1500);
await ph.keyboard.press('ArrowDown'); await ph.waitForTimeout(1800); await shot(ph, 'b8-next');
await ph.keyboard.press('ArrowUp'); await ph.waitForTimeout(1200);

// ---------- seller (laptop) ----------
const st = await b.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
st.on('pageerror', e => errs.push('studio: ' + e.message));
await st.goto(base + '/studio'); await st.waitForTimeout(1500); await shot(st, 's1-dash');
await st.click('#plist [data-menu=cap-white]'); await st.waitForTimeout(500); await shot(st, 's2-menu');
await st.click('.sheet [data-act=game]'); await st.waitForTimeout(800); await shot(st, 's3-chat');
await st.click('#msgs [data-idea]'); await st.waitForTimeout(300); await shot(st, 's4-idea');
await st.click('#send'); await st.waitForTimeout(16000); await shot(st, 's5-building');
await st.waitForSelector('[data-preview]', { timeout: 180000 }); await st.waitForTimeout(2500); await shot(st, 's6-built');
await st.click('[data-preview]'); await st.waitForTimeout(1500); await shot(st, 's7-preview');
await st.click('#publish'); await st.waitForSelector('#pub-live:not([hidden])'); await st.waitForTimeout(1500);
// phone receives it
await ph.waitForTimeout(1500); await shot(ph, 'x1-phone-new');
const slug = await ph.evaluate(() => document.querySelector('.slide')?.dataset.slug);
for (const [name, score] of [['weiming88', 512], ['siti.n', 288]]) await fetch(base + '/api/plays', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ slug, score, name }) });
await st.waitForTimeout(1200); await shot(st, 's8-live');
await st.click('#done'); await st.waitForTimeout(1000); await shot(st, 's9-dash-after');
console.log(JSON.stringify({ slug, errors: errs }));
await b.close();
await fetch(base + '/api/demo-reset', { method: 'POST' });
