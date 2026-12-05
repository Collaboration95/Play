// Cross-app e2e: studio (desktop) creates + publishes; Pasar (phone) receives it. node scripts/flow-e2e.mjs <outdir> [base]
import { chromium } from 'playwright';
const [out, base = 'http://localhost:5130'] = process.argv.slice(2);
const b = await chromium.launch();
const st = await b.newPage({ viewport: { width: 1440, height: 900 } });
const ph = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true });
const errs = []; for (const p of [st, ph]) { p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text())); }
await fetch(base + '/api/demo-reset', { method: 'POST' });
await ph.goto(base + '/#play'); await ph.waitForTimeout(1500);
await st.goto(base + '/studio'); await st.waitForTimeout(1000);
await st.click('[data-menu=cap-white]'); await st.click('.sheet [data-act=game]');
await st.fill('#input', 'people in different coloured shirts, throw the right cap'); await st.click('#send');
const t0 = Date.now(); await st.waitForSelector('[data-preview]', { timeout: 180000 }); console.log('built in', Math.round((Date.now() - t0) / 1000), 's');
await st.click('[data-preview]'); await st.waitForTimeout(800); await st.click('#publish'); await st.waitForSelector('#pub-live:not([hidden])');
await ph.waitForTimeout(3000); await ph.screenshot({ path: `${out}/e2e-phone.png` });
const top = await ph.evaluate(() => [...document.querySelectorAll('.slide')].slice(0, 2).map(s => s.dataset.slug));
console.log('phone feed top:', top.join(', '));
await st.screenshot({ path: `${out}/e2e-studio.png` });
console.log('errors:', errs.length ? errs : 'none');
await b.close();
