// Headless check for one game (or all): node scripts/check-game.mjs <slug|all> [--draft] [--base http://localhost:5130]
// Exits 1 on failure and prints a JSON report per game. Also used by lib/generate.js.
import { chromium } from 'playwright';
import { readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export async function checkGame(url, { seconds = 6, browser: shared } = {}) {
  const browser = shared || await chromium.launch();
  const killer = setTimeout(() => (shared ? page?.close() : browser.close())?.catch?.(() => {}), (seconds + 20) * 1000);
  let page;
  try { page = await browser.newPage({ viewport: { width: 360, height: 640 }, hasTouch: true }); } catch (e) { clearTimeout(killer); if (!shared) await browser.close().catch(() => {}); return { url, ok: false, errors: ['could not open page: ' + e.message], frames: 0, maxScore: 0 }; }
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.stack || e.message || e)));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  const report = { url, ok: false, errors, frames: 0, scoreChanged: false, ended: false, maxScore: 0 };
  try {
    await page.goto(url + (url.includes('?') ? '&' : '?') + 'autostart=1', { waitUntil: 'load', timeout: 10000 });
    await page.waitForFunction(() => window.__pg, null, { timeout: 4000 });
    await page.waitForTimeout(3300); // countdown
    const t0 = Date.now();
    let i = 0;
    while (Date.now() - t0 < seconds * 1000) {
      const x = 30 + Math.random() * 300, y = i % 2 ? 480 + Math.random() * 140 : 120 + Math.random() * 480;
      if (i % 3 === 0) { await page.mouse.click(x, y); }
      else {
        await page.mouse.move(x, y); await page.mouse.down();
        await page.mouse.move(x + (Math.random() - 0.5) * 200, y - Math.random() * 300, { steps: 4 }); await page.mouse.up();
      }
      const s = await page.evaluate(() => window.__pg.api.score);
      report.maxScore = Math.max(report.maxScore, s);
      i++; await page.waitForTimeout(60);
    }
    const st = await page.evaluate(() => ({ frames: window.__pg.frames, phase: window.__pg.phase, score: window.__pg.api.score, errors: window.__pg.errors, scoreEvents: window.__pg.scoreEvents }));
    report.frames = st.frames; report.scoreChanged = st.scoreEvents > 0 || report.maxScore !== 0; report.phase = st.phase;
    const blank = await page.evaluate(() => { const c = document.querySelector('canvas'); const g = c.getContext('2d'); const d = g.getImageData(0, 0, c.width, c.height).data; let set = new Set(); for (let k = 0; k < d.length; k += 4 * 997) set.add(d[k] << 16 | d[k + 1] << 8 | d[k + 2]); return set.size < 4; });
    if (blank) errors.push('canvas looks blank (fewer than 4 colours)');
    if (st.frames < 60) errors.push(`only ${st.frames} frames drawn`);
    if (!report.scoreChanged) errors.push('addScore was never called during 6 s of random taps and flicks (random input should be able to score or lose points)');
    report.ok = errors.length === 0;
  } catch (e) { errors.push(String(e.message || e)); }
  clearTimeout(killer);
  await page.close().catch(() => {});
  if (!shared) await browser.close().catch(() => {});
  return report;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const base = args.includes('--base') ? args[args.indexOf('--base') + 1] : 'http://localhost:5130';
  const draft = args.includes('--draft');
  let slugs = args.filter(a => !a.startsWith('--') && !a.startsWith('http'));
  const gamesDir = fileURLToPath(new URL('../games', import.meta.url));
  if (slugs[0] === 'all') slugs = readdirSync(gamesDir).filter(s => existsSync(`${gamesDir}/${s}/game.js`));
  const browser = await chromium.launch();
  let fail = 0;
  for (const s of slugs) {
    const r = await checkGame(`${base}/play/${draft ? 'draft/' : ''}${s}`, { browser });
    console.log(JSON.stringify({ slug: s, ok: r.ok, frames: r.frames, maxScore: r.maxScore, errors: r.errors.slice(0, 5) }));
    if (!r.ok) fail++;
  }
  await browser.close();
  process.exit(fail ? 1 : 0);
}
