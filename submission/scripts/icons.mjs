// Renders PWA icons: node scripts/icons.mjs
import { chromium } from 'playwright';
const b = await chromium.launch();
const icon = (bg, fg, ring, glyph) => `<html><body style="margin:0"><div style="width:512px;height:512px;background:${bg};display:grid;place-items:center">
<div style="width:300px;height:300px;border:22px solid ${ring};border-radius:70px;display:grid;place-items:center;box-shadow:18px 18px 0 ${ring};background:${fg}">${glyph}</div></div></body></html>`;
const play = c => `<svg width="150" height="150" viewBox="0 0 10 10"><path d="M3 1.8 L8.4 5 L3 8.2 Z" fill="${c}" stroke="${c}" stroke-width=".6" stroke-linejoin="round"/></svg>`;
const spark = c => `<svg width="160" height="160" viewBox="0 0 10 10"><path d="M5 .8 L6 4 L9.2 5 L6 6 L5 9.2 L4 6 L.8 5 L4 4 Z" fill="${c}"/></svg>`;
const sets = { shop: icon('#ff5a1f', '#f3eee4', '#141414', play('#141414')), studio: icon('#0d0d0f', '#151518', '#ff5a1f', spark('#ff5a1f')) };
const p = await b.newPage({ viewport: { width: 512, height: 512 } });
for (const [k, html] of Object.entries(sets)) {
  await p.setContent(html);
  await p.screenshot({ path: `web/img/icon-${k}-512.png` });
  await p.setViewportSize({ width: 512, height: 512 });
  const buf = await p.screenshot();
  const p2 = await b.newPage({ viewport: { width: 180, height: 180 } });
  await p2.setContent(`<img src="data:image/png;base64,${buf.toString('base64')}" style="width:180px;height:180px;display:block">`);
  await p2.screenshot({ path: `web/img/icon-${k}-180.png` }); await p2.close();
}
await b.close();
