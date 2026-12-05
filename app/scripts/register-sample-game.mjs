// Reference engine flow for the game MCP: register the Perfect Fill module, validate a package, simulate plays.
// Usage: node scripts/register-sample-game.mjs [baseUrl]   (default http://localhost:3000; MCP_TOKEN env sent as bearer)
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { descriptor, tapTimeForPct } from '../public/games/perfect-fill@0.2.0.js'

const base = (process.argv[2] ?? 'http://localhost:3000').replace(/\/$/, '')
const token = process.env.MCP_TOKEN
const requestInit = token ? { headers: { Authorization: `Bearer ${token}` } } : undefined
const moduleUrl = `/games/${descriptor.id}@${descriptor.version}.js`
let failed = 0

function check(label, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${label}${detail ? ` :: ${detail}` : ''}`)
  if (!cond) failed++
}
async function call(c, name, args) {
  const r = await c.callTool({ name, arguments: args })
  const text = (r.content ?? []).map((x) => x.text ?? '').join('\n')
  if (r.isError) throw new Error(`${name}: ${text}`)
  return JSON.parse(text)
}

const c = new Client({ name: 'register-sample-game', version: '0.1.0' })
await c.connect(new StreamableHTTPClientTransport(new URL(`${base}/api/mcp/game`), { requestInit }))

// 1. Register: the server also imports the file and registers its replay().
const reg = await call(c, 'register_template', { descriptor, moduleUrl })
check('register_template', reg.ok && reg.template.moduleUrl === moduleUrl, JSON.stringify(reg.template))
check('server loaded replay() (deterministic)', reg.replay === true && reg.template.deterministic === true)

const list = await call(c, 'list_templates', {})
const tpl = list.find((t) => t.id === descriptor.id)
check('list_templates shows engine module', tpl?.source === 'engine' && tpl.version === descriptor.version)

// 2. Pick a published Perfect Fill package from the feed.
const feed = JSON.parse((await c.readResource({ uri: 'feed://packages.json' })).contents[0].text)
const pkg = feed.map((e) => e.pkg).find((p) => p.gameTemplate === descriptor.id)
check('found a perfect-fill package', !!pkg, pkg?.id)
if (!pkg) process.exit(1)

const perfect = [{ t: tapTimeForPct(pkg.gameConfig), kind: 'tap', x: 0.5, y: 0.5 }]
const poor = [{ t: tapTimeForPct(pkg.gameConfig, (pkg.gameConfig.templateParams.targetPct ?? 75) * 0.68), kind: 'tap', x: 0.5, y: 0.5 }]

// 3. validate_package replays the inputs on the server.
const v = await call(c, 'validate_package', { gamePackage: pkg, inputs: perfect })
check('validate_package perfect inputs', v.ok && v.deterministic && v.score === 100, JSON.stringify(v))
const v2 = await call(c, 'validate_package', { gamePackage: pkg, inputs: poor })
check('validate_package poor inputs score low', v2.score <= 30, `score ${v2.score}`)

// 4. simulate_play: full /api/play + /api/complete round trip.
const win = await call(c, 'simulate_play', { packageId: pkg.id, inputs: perfect, claimedScore: 100 })
check('simulate_play perfect -> win', win.verifiedOutcome === 'win' && win.verifiedScore === 100, JSON.stringify(win))
const cheat = await call(c, 'simulate_play', { packageId: pkg.id, inputs: poor, claimedScore: 100 })
check('simulate_play claim 100 with poor inputs -> rejected', cheat.verifiedOutcome === 'rejected' && cheat.rejectReason === 'replay_mismatch', JSON.stringify(cheat))

await c.close()
console.log(failed ? `\n${failed} check(s) failed` : `\nall checks passed. Play it: ${base}/games?start=${pkg.id}`)
process.exit(failed ? 1 : 0)
