// node scripts/shot.mjs <url> <out.png> [waitMs] : phone-size screenshot
import { chromium } from 'playwright';
const [url, out, wait = '4500'] = process.argv.slice(2);
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true });
p.on('pageerror', e => console.error('pageerror', e.message));
await p.goto(url); await p.waitForTimeout(Number(wait)); await p.screenshot({ path: out }); await b.close();
