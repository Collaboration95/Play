import { createServer } from 'node:http';
import { readFile, readdir, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const webRoot = join(root, 'web');
const gamesRoot = join(root, 'games');
const draftsRoot = join(root, 'drafts');
const dataRoot = join(root, 'data');
const port = Number(process.env.PORT ?? 5130);

const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.svg': 'image/svg+xml',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json' };

// ---------- env ----------
async function loadEnv() {
  for (const p of [join(root, '.env'), join(root, '..', '.env')]) {
    const txt = await readFile(p, 'utf8').catch(() => '');
    for (const line of txt.split('\n')) {
      const m = line.match(/^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s#]*))/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2] ?? m[3] ?? m[4];
    }
  }
}
await loadEnv();
process.on('uncaughtException', e => console.error('uncaughtException', e));
process.on('unhandledRejection', e => console.error('unhandledRejection', e));

// ---------- data ----------
const products = JSON.parse(await readFile(join(dataRoot, 'products.json'), 'utf8'));
const productById = id => products.find(p => p.id === id);
const boardsFile = join(dataRoot, 'leaderboards.json');
let boards = {};
try { boards = JSON.parse(await readFile(boardsFile, 'utf8')); } catch {}
const NAMES = ['aisyah_k', 'weiming88', 'kumar.r', 'nurul_h', 'jasonlim', 'farah.z', 'danish99', 'meiling', 'arjun_s', 'siti.n', 'hafiz_', 'tanyy', 'priya.k', 'zul_b', 'chloe.t'];

function seedBoard(slug, target) {
  const n = 180 + Math.floor(Math.random() * 120);
  const scores = [];
  for (let i = 0; i < n; i++) scores.push({ name: i < NAMES.length ? NAMES[i] : `shopper${1000 + Math.floor(Math.random() * 9000)}`, score: Math.round(Math.max(10, target * (0.25 + Math.random() * 1.1) * (i < 8 ? 1.5 : 1))) });
  return scores.sort((a, b) => b.score - a.score);
}

// published = games/<slug> + any published drafts (feed order: newest first)
const published = []; // {slug, dir, meta, product, createdAt, generated}
async function loadGames() {
  const next = [];
  const dirs = await readdir(gamesRoot, { withFileTypes: true }).catch(() => []);
  for (const d of dirs) {
    if (!d.isDirectory()) continue;
    const dir = join(gamesRoot, d.name);
    if (!existsSync(join(dir, 'game.js')) || !existsSync(join(dir, 'meta.json'))) continue;
    try {
      const meta = JSON.parse(await readFile(join(dir, 'meta.json'), 'utf8'));
      if (meta.hidden) continue;
      next.push({ slug: d.name, dir, meta, createdAt: meta.createdAt || 0, generated: !!meta.generated });
    } catch (e) { console.warn('bad meta', d.name, e.message); }
  }
  next.sort((a, b) => (b.createdAt - a.createdAt) || ((a.meta.order ?? 99) - (b.meta.order ?? 99)));
  published.splice(0, published.length, ...next);
}
await loadGames();

function feedItem(g) {
  const product = productById(g.meta.productId) || null;
  return { slug: g.slug, title: g.meta.title, howTo: g.meta.howTo, target: g.meta.target ?? 300, generated: g.generated, product };
}

// ---------- SSE ----------
const subscribers = new Set();
function broadcast(event, value) {
  const msg = `event: ${event}\ndata: ${JSON.stringify(value)}\n\n`;
  for (const s of subscribers) { if (s.destroyed || s.writableEnded) { subscribers.delete(s); continue; } try { s.write(msg); } catch { subscribers.delete(s); } }
}
function events(res) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', 'X-Accel-Buffering': 'no', 'Access-Control-Allow-Origin': '*' });
  res.write(': hi\n\n');
  subscribers.add(res);
  const hb = setInterval(() => res.write(': keepalive\n\n'), 15000);
  res.on('error', () => { subscribers.delete(res); clearInterval(hb); });
  res.on('close', () => { subscribers.delete(res); clearInterval(hb); });
}

// ---------- helpers ----------
function json(res, code, value) {
  res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
  res.end(JSON.stringify(value));
}
async function body(req) {
  let s = ''; for await (const c of req) { s += c; if (s.length > 2e6) throw new Error('too big'); }
  return s ? JSON.parse(s) : {};
}
async function serveFile(res, base, rel) {
  const file = resolve(base, '.' + sep + rel);
  if (!file.startsWith(base)) return json(res, 403, { error: 'forbidden' });
  try {
    const buf = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control': extname(file) === '.jpg' ? 'public, max-age=3600' : 'no-cache' });
    res.end(buf);
  } catch { json(res, 404, { error: 'not found' }); }
}

// The host page for one game. Games run inside a sandboxed iframe on this page.
function hostPage({ product, scriptUrl, slug }) {
  const p = product ? { ...product } : {};
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<title>${slug}</title>
<link href="https://fonts.googleapis.com/css2?family=Baloo+2:wght@700;800&display=swap" rel="stylesheet">
<style>html,body{margin:0;height:100%;background:#1b1b2f;overflow:hidden;touch-action:none;-webkit-user-select:none;user-select:none}body{display:flex;align-items:center;justify-content:center}canvas{display:block;touch-action:none}</style>
</head><body><script>window.PG_PRODUCT=${JSON.stringify(p).replace(/</g, '\\u003c')};</script>
<script src="/sdk/pg.js"></script><script src="${scriptUrl}"></script></body></html>`;
}

// ---------- generation (lib/generate.js, loaded lazily so the app runs without it) ----------
let gen = null;
async function generator() {
  if (!gen) gen = await import('./lib/generate.js');
  return gen;
}
const jobs = new Map(); // id -> {id, productId, steps:[], status, draftId}

// ---------- realtime voice token (seller voice prompt; transcription only, model never speaks) ----------
async function token(res) {
  if (!process.env.OPENAI_API_KEY) return json(res, 500, { error: 'no OPENAI_API_KEY' });
  for (const model of ['gpt-realtime-2.1', 'gpt-realtime-2.1-mini']) {
    const r = await fetch('https://api.openai.com/v1/realtime/client_secrets', {
      method: 'POST', headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ expires_after: { anchor: 'created_at', seconds: 600 }, session: { type: 'realtime', model, output_modalities: ['text'],
        audio: { input: { transcription: { model: 'gpt-live-transcribe' }, turn_detection: { type: 'server_vad', silence_duration_ms: 700, create_response: false, interrupt_response: false } } } } }),
    });
    const t = await r.text();
    if (r.ok) { const j = JSON.parse(t); return json(res, 200, { value: j.value, expires_at: j.expires_at, model }); }
    console.warn('token', model, r.status, t.slice(0, 200).replace(/sk-[A-Za-z0-9_-]+/g, 'sk-***'));
  }
  return json(res, 502, { error: 'could not mint realtime token' });
}

// ---------- routes ----------
const server = createServer(async (req, res) => {
  req.on('error', () => {}); res.on('error', () => {});
  let url, path;
  try { url = new URL(req.url, 'http://x'); path = decodeURIComponent(url.pathname); } catch { res.writeHead(400); return res.end('bad url'); }
  try {
    if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Allow-Methods': 'GET,POST' }); return res.end(); }
    if (path === '/api/health') return json(res, 200, { ok: true, games: published.length, ai: !!process.env.OPENAI_API_KEY });
    if (path === '/api/events') return events(res);
    if (path === '/api/products') return json(res, 200, products);
    if (path === '/api/feed') { if (url.searchParams.get('reload')) await loadGames(); return json(res, 200, published.map(feedItem)); }

    if (path.startsWith('/api/leaderboard/')) {
      const slug = path.split('/')[3]; const g = published.find(x => x.slug === slug);
      boards[slug] ||= seedBoard(slug, g?.meta.target ?? 300);
      return json(res, 200, { total: boards[slug].length, top: boards[slug].slice(0, 10) });
    }
    if (path === '/api/plays' && req.method === 'POST') {
      const { slug, score, name } = await body(req);
      const g = published.find(x => x.slug === slug) || { meta: { target: 300 } };
      const list = (boards[slug] ||= seedBoard(slug, g.meta.target ?? 300));
      const entry = { name: String(name || 'you').slice(0, 16), score: Math.max(0, Math.round(Number(score) || 0)), you: true, at: Date.now() };
      list.push(entry); list.sort((a, b) => b.score - a.score);
      const rank = list.indexOf(entry) + 1;
      writeFile(boardsFile, JSON.stringify(boards)).catch(() => {});
      broadcast('play', { slug, score: entry.score, rank, name: entry.name });
      return json(res, 200, { rank, total: list.length, target: g.meta.target ?? 300, top: list.slice(0, 5) });
    }

    // demo reset: hide every seller-made game so the feed is back to the handmade set
    if (path === '/api/demo-reset' && req.method === 'POST') {
      let n = 0;
      for (const g of published.filter(x => x.generated)) {
        await writeFile(join(g.dir, 'meta.json'), JSON.stringify({ ...g.meta, hidden: true }, null, 2)); n++;
      }
      await loadGames(); broadcast('reset', {});
      return json(res, 200, { hidden: n, games: published.length });
    }

    // seller: generate / tweak / publish
    if (path === '/api/generate' && req.method === 'POST') {
      const { productId, prompt, fromDraft } = await body(req);
      const product = productById(productId);
      if (!product) return json(res, 400, { error: 'unknown product' });
      if ([...jobs.values()].filter(j => j.status === 'running').length >= 2) return json(res, 429, { error: 'Two games are already building. Try again in a moment.' });
      if (typeof prompt !== 'string' || prompt.length > 2000) return json(res, 400, { error: 'prompt must be a string under 2000 chars' });
      const id = Math.random().toString(36).slice(2, 10);
      const job = { id, productId, prompt, steps: [], status: 'running', draftId: null };
      jobs.set(id, job);
      const onStep = step => { job.steps.push({ ...step, at: Date.now() }); broadcast('gen', { id, step }); };
      (await generator()).run({ product, prompt, fromDraft, draftsRoot, port, onStep })
        .then(r => { job.status = 'done'; job.draftId = r.draftId; job.meta = r.meta; broadcast('gen', { id, step: { kind: 'done', draftId: r.draftId, meta: r.meta } }); })
        .catch(e => { job.status = 'error'; console.error(e); broadcast('gen', { id, step: { kind: 'error', text: String(e.message || e) } }); });
      return json(res, 200, { id });
    }
    if (path.startsWith('/api/jobs/')) { const j = jobs.get(path.split('/')[3]); return j ? json(res, 200, j) : json(res, 404, { error: 'no job' }); }
    if (path === '/api/publish' && req.method === 'POST') {
      const { draftId } = await body(req);
      const dir = join(draftsRoot, String(draftId).replace(/[^a-z0-9-]/gi, ''));
      if (!existsSync(join(dir, 'game.js'))) return json(res, 404, { error: 'no draft' });
      const meta = JSON.parse(await readFile(join(dir, 'meta.json'), 'utf8'));
      const slug = `${meta.slug || 'game'}-${draftId}`.toLowerCase().replace(/[^a-z0-9-]/g, '-');
      const out = join(gamesRoot, slug);
      await mkdir(out, { recursive: true });
      await writeFile(join(out, 'game.js'), await readFile(join(dir, 'game.js')));
      await writeFile(join(out, 'meta.json'), JSON.stringify({ ...meta, slug, generated: true, createdAt: Date.now() }, null, 2));
      await loadGames();
      const item = feedItem(published.find(g => g.slug === slug));
      broadcast('published', item);
      return json(res, 200, item);
    }

    // game host pages
    if (path.startsWith('/play/')) {
      const parts = path.split('/').filter(Boolean); // play/<slug> | play/draft/<id>
      let dir, scriptUrl, slug;
      if (parts[1] === 'draft') { slug = parts[2].replace(/[^a-z0-9-]/gi, ''); dir = join(draftsRoot, slug); scriptUrl = `/draft-src/${slug}/game.js?v=${Date.now()}`; }
      else { slug = parts[1].replace(/[^a-z0-9-]/gi, ''); dir = join(gamesRoot, slug); scriptUrl = `/games/${slug}/game.js`; }
      const meta = JSON.parse(await readFile(join(dir, 'meta.json'), 'utf8').catch(() => '{}'));
      const product = productById(url.searchParams.get('product') || meta.productId);
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(hostPage({ product, scriptUrl, slug }));
    }
    if (path.startsWith('/games/')) return serveFile(res, gamesRoot, path.slice('/games/'.length));
    if (path.startsWith('/draft-src/')) return serveFile(res, draftsRoot, path.slice('/draft-src/'.length));

    // apps
    if (path === '/' || path === '/shop') return serveFile(res, webRoot, 'index.html');
    if (path === '/studio' || path === '/seller') return serveFile(res, webRoot, 'studio.html');
    if (path === '/home' || path === '/start') return serveFile(res, webRoot, 'start.html'); // one link for judges: pick shopper or seller
    if (path === '/token') return token(res);
    return serveFile(res, webRoot, path.slice(1));
  } catch (e) {
    console.error(e);
    if (!res.headersSent) json(res, 500, { error: String(e.message || e) });
  }
});
server.listen(port, () => console.log(`playables on http://localhost:${port}  (shop /  seller /seller)`));
