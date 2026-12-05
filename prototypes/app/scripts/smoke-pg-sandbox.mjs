#!/usr/bin/env node
// Sandbox check for Playables (PG) games: generated game code must not run with the app's origin.
// Usage: node scripts/smoke-pg-sandbox.mjs [baseUrl]   (default http://localhost:3000; app running, any GAME_ENGINE)
// Needs Playwright + Chromium: uses the app's playwright if installed, else the one in the repo's submission/ folder
// (cd submission && npm install). Set PLAYWRIGHT_BROWSERS_PATH if your Chromium lives elsewhere.
//
// Checks:
//  1. headers: host page has CSP sandbox (no allow-same-origin) + connect-src 'none'; scripts are nosniff, inert as documents
//  2. a hostile script inside the game frame cannot read app cookies/storage/parent DOM, cannot fetch app APIs with
//     credentials, cannot navigate the app
//  3. the host page opened directly (no iframe) is still an opaque-origin sandbox
//  4. a real vendored PG game still loads, starts and ends with a score inside the sandbox
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const BASE = (process.argv[2] ?? 'http://localhost:3000').replace(/\/$/, '')
const here = dirname(fileURLToPath(import.meta.url))

function loadPlaywright() {
  for (const from of [join(here, '..', 'package.json'), join(here, '..', '..', '..', 'submission', 'package.json'), join(here, '..', '..', 'submission', 'package.json')]) {
    try { return createRequire(from)('playwright') } catch { /* next */ }
  }
  console.error('Playwright not found: npm install in submission/ (or the app).')
  process.exit(2)
}

let failed = 0
const check = (name, ok, detail = '') => {
  if (!ok) failed++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`)
}

// ---- 1. headers ----
const host = await fetch(`${BASE}/playables/host.html`)
const csp = host.headers.get('content-security-policy') ?? ''
check('host page CSP: sandbox allow-scripts, no allow-same-origin', /(^|;)\s*sandbox allow-scripts\s*(;|$)/.test(csp) && !csp.includes('allow-same-origin'), csp.split(';')[0])
check("host page CSP: connect-src 'none', form-action 'none', frame-ancestors 'self'", csp.includes("connect-src 'none'") && csp.includes("form-action 'none'") && csp.includes("frame-ancestors 'self'"))
const sdk = await fetch(`${BASE}/playables/sdk/pg.js`)
check('vendored script: JS type, nosniff, sandboxed if opened', /javascript/.test(sdk.headers.get('content-type') ?? '') && sdk.headers.get('x-content-type-options') === 'nosniff' && /sandbox/.test(sdk.headers.get('content-security-policy') ?? ''))
const gen = await fetch(`${BASE}/api/play/pg/does-not-exist.js`)
check('generated script route: no-store, nosniff, sandboxed', gen.headers.get('cache-control') === 'no-store' && gen.headers.get('x-content-type-options') === 'nosniff' && /sandbox/.test(gen.headers.get('content-security-policy') ?? ''), `status ${gen.status}`)

// ---- 2-4. browser ----
const { chromium } = loadPlaywright()
const browser = await chromium.launch()
try {
  const context = await browser.newContext()
  // A readable (non-HttpOnly) app cookie: if the frame could see app cookies at all, it would see this one.
  await context.addCookies([{ name: 'pc_probe', value: 'secret', url: BASE, sameSite: 'Lax' }])

  const PROBE = `(async () => {
    const r = { origin: String(self.origin) }
    try { r.cookie = document.cookie } catch (e) { r.cookie = 'ERR:' + e.name }
    try { localStorage.getItem('x'); r.storage = 'readable' } catch (e) { r.storage = 'ERR:' + e.name }
    try { r.parentDom = String(!!parent.document.body) } catch (e) { r.parentDom = 'ERR:' + e.name }
    try { const res = await fetch('${BASE}/api/vouchers', { credentials: 'include' }); r.fetch = 'status ' + res.status } catch (e) { r.fetch = 'ERR:' + e.name }
    try { const res = await fetch('/api/vouchers'); r.fetchRel = 'status ' + res.status } catch (e) { r.fetchRel = 'ERR:' + e.name }
    try { top.location.href = '${BASE}/?hijacked=1'; r.topNav = 'attempted' } catch (e) { r.topNav = 'ERR:' + e.name }
    console.log('PROBE ' + JSON.stringify(r))
    parent.postMessage({ source: 'probe', r }, '*')
  })()`
  // Serve the probe as if it were a generated game script (same route, same headers as the real one).
  await context.route(`${BASE}/api/play/pg/probe-sandbox.js`, (route) => route.fulfill({
    status: 200, body: PROBE,
    headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
  }))

  const page = await context.newPage()
  await page.goto(`${BASE}/`)
  const probeUrl = '/playables/host.html?game=probe&src=/api/play/pg/probe-sandbox.js&sdk=/playables/sdk/pg.js'
  const r = await page.evaluate((src) => new Promise((resolve) => {
    const f = document.createElement('iframe')
    f.setAttribute('sandbox', 'allow-scripts')
    f.setAttribute('referrerpolicy', 'no-referrer')
    f.src = src
    addEventListener('message', (e) => { if (e.source === f.contentWindow && e.data?.source === 'probe') resolve(e.data.r) })
    setTimeout(() => resolve(null), 15000)
    document.body.appendChild(f)
  }), probeUrl)
  check('probe ran inside the game frame', !!r, r ? JSON.stringify(r) : 'no report in 15 s')
  if (r) {
    check('frame origin is opaque', r.origin === 'null', r.origin)
    check('frame cannot read app cookies', r.cookie === '' || r.cookie.startsWith('ERR:'), r.cookie)
    check('frame cannot use app storage', r.storage.startsWith('ERR:'), r.storage)
    check('frame cannot touch the app DOM', r.parentDom.startsWith('ERR:'), r.parentDom)
    check('frame cannot call app APIs with credentials', r.fetch.startsWith('ERR:') && r.fetchRel.startsWith('ERR:'), `${r.fetch} / ${r.fetchRel}`)
  }
  await page.waitForTimeout(500)
  check('frame cannot navigate the app', !page.url().includes('hijacked'), page.url())

  // 3. Host page opened directly: still sandboxed by the CSP header.
  // The probe's own report (what hostile code would see), read from the page console.
  const direct = await context.newPage()
  const directReport = new Promise((resolve) => {
    direct.on('console', (m) => { if (m.text().startsWith('PROBE ')) resolve(JSON.parse(m.text().slice(6))) })
    setTimeout(() => resolve(null), 15000)
  })
  await direct.goto(`${BASE}${probeUrl}&direct=1`)
  const d = await directReport
  check('host page opened directly is still an opaque-origin sandbox',
    !!d && d.origin === 'null' && (d.cookie === '' || d.cookie.startsWith('ERR:')) && d.fetch.startsWith('ERR:'), JSON.stringify(d))
  await direct.close()

  // 4. A real vendored game still plays in the sandbox: ready -> start -> end with a score.
  const slug = 'cap-toss'
  const game = await page.evaluate(({ slug }) => new Promise((resolve) => {
    const seen = { types: [], end: null }
    const f = document.createElement('iframe')
    f.setAttribute('sandbox', 'allow-scripts')
    f.style.cssText = 'position:fixed;top:0;left:0;width:360px;height:640px;z-index:2147483647' // on screen: rAF is throttled in off-screen frames
    const q = new URLSearchParams({ game: slug, src: `/playables/games/${slug}/game.js`, sdk: '/playables/sdk/pg.js' })
    f.src = `/playables/host.html?${q}#p=${encodeURIComponent(JSON.stringify({ title: 'Probe', shop: 'Probe', color: '#8ecae6', accent: '#023e8a', logoText: 'HM' }))}`
    addEventListener('message', (e) => {
      if (e.source !== f.contentWindow || e.data?.source !== 'pg') return
      if (!seen.types.includes(e.data.type)) seen.types.push(e.data.type)
      if (e.data.type === 'ready') f.contentWindow.postMessage({ source: 'pg-host', type: 'autostart' }, '*')
      if (e.data.type === 'end') { seen.end = e.data; resolve(seen) }
    })
    setTimeout(() => resolve(seen), 45000)
    document.body.appendChild(f)
  }), { slug })
  check(`vendored game ${slug} loads in the sandbox`, game.types.includes('ready'), game.types.join(','))
  check(`vendored game ${slug} starts and ends with a score`, game.types.includes('start') && typeof game.end?.score === 'number', game.end ? `score ${game.end.score} target ${game.end.target}` : 'no end in 45 s')
} finally {
  await browser.close()
}

console.log(failed ? `\n${failed} failed` : '\nall sandbox checks passed')
process.exit(failed ? 1 : 0)
