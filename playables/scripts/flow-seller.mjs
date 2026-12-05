// Seller flow e2e: node scripts/flow-seller.mjs <outdir> [base]
import { chromium } from 'playwright';
const [out, base = 'http://localhost:5130'] = process.argv.slice(2);
const b = await chromium.launch();
const s = await b.newPage({ viewport: { width: 1360, height: 860 }, deviceScaleFactor: 1 });
const ph = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true });
for (const p of [s, ph]) { p.on('pageerror', e => console.error('pageerror', e.message)); p.on('console', m => m.type() === 'error' && console.error('console', m.text())); }
await ph.goto(base + '/#play'); await ph.waitForTimeout(1000);
await s.goto(base + '/seller'); await s.waitForTimeout(1200); await s.screenshot({ path: `${out}/k1-seller.png` });
await s.click('#ideas [data-idea]'); await s.click('#create');
await s.waitForTimeout(20000); await s.screenshot({ path: `${out}/k2-building.png` });
const t0 = Date.now();
await s.waitForSelector('#publish:not([disabled])', { timeout: 180000 });
console.log('build done in', Math.round((Date.now() - t0) / 1000) + 20, 's');
await s.waitForTimeout(2500); await s.screenshot({ path: `${out}/k3-ready.png` });
await s.click('#publish'); await s.waitForSelector('#live:not([hidden])'); await s.waitForTimeout(800);
await s.screenshot({ path: `${out}/k4-published.png` });
await ph.waitForTimeout(1500); await ph.screenshot({ path: `${out}/k5-phone-new.png` });
console.log(await s.$$eval('#log li', l => l.map(x => x.innerText.replace(/\s+/g, ' ')).join('\n')));
await b.close();
