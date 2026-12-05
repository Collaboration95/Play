// Smoke test for the chat and game MCP servers.
// Usage: node scripts/mcp-smoke.mjs [baseUrl]   (default http://localhost:3000; MCP_TOKEN env sent as bearer)
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'

const base = (process.argv[2] ?? 'http://localhost:3000').replace(/\/$/, '')
const token = process.env.MCP_TOKEN
const requestInit = token ? { headers: { Authorization: `Bearer ${token}` } } : undefined
let failed = 0

async function connect(name) {
  const client = new Client({ name: 'mcp-smoke', version: '0.1.0' })
  await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/api/mcp/${name}`), { requestInit }))
  return client
}

function text(r) { return (r.content ?? []).map((c) => c.text ?? '').join('\n') }
function check(label, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${label}${detail ? ` :: ${detail}` : ''}`)
  if (!cond) failed++
}

async function smoke(name, calls) {
  console.log(`\n== ${name} (${base}/api/mcp/${name})`)
  const c = await connect(name)
  const tools = (await c.listTools()).tools.map((t) => t.name)
  check('listTools', tools.length > 0, tools.join(', '))
  const res = (await c.listResources()).resources.map((r) => r.uri)
  check('listResources', res.length > 0, res.join(', '))
  const tpl = await c.listResourceTemplates().catch(() => ({ resourceTemplates: [] }))
  if (tpl.resourceTemplates.length) console.log(`     templates: ${tpl.resourceTemplates.map((t) => t.uriTemplate).join(', ')}`)
  const prompts = (await c.listPrompts()).prompts.map((p) => p.name)
  check('listPrompts', prompts.length > 0, prompts.join(', '))
  for (const step of calls) await step(c)
  await c.close()
}

await smoke('chat', [
  async (c) => {
    const r = await c.readResource({ uri: 'contract://chat-cards.ts' })
    const t = r.contents[0]?.text ?? ''
    check('read contract://chat-cards.ts', t.includes('ChatCard'), `${t.length} chars`)
  },
  async (c) => {
    const r = await c.callTool({ name: 'post_message', arguments: { sessionId: 'bogus', text: 'hi' } })
    check('post_message on bogus session -> tool error', r.isError === true, text(r))
  },
  async (c) => {
    const r = await c.callTool({ name: 'show_card', arguments: { sessionId: 'bogus', card: { kind: 'survey', title: 'x' } } })
    check('show_card with bad card -> rejected', r.isError === true, text(r).slice(0, 120).replace(/\s+/g, ' '))
  },
  async (c) => {
    const r = await c.callTool({ name: 'wait_for_seller_action', arguments: { timeoutMs: 500 } })
    check('wait_for_seller_action (500ms)', !r.isError, text(r).replace(/\s+/g, ' '))
  },
  async (c) => {
    const r = await c.getPrompt({ name: 'integrate-chat-engine' })
    check('prompt integrate-chat-engine', (r.messages[0]?.content?.text ?? '').includes('Runtime loop'))
  },
])

await smoke('game', [
  async (c) => {
    const r = await c.readResource({ uri: 'contract://game-module.md' })
    check('read contract://game-module.md', (r.contents[0]?.text ?? '').includes('GameModule'))
  },
  async (c) => {
    const r = await c.callTool({ name: 'list_templates', arguments: {} })
    console.log(`     list_templates -> ${r.isError ? 'tool error' : 'ok'}: ${text(r).slice(0, 160).replace(/\s+/g, ' ')}`)
    check('list_templates returns a result (not a 500)', Array.isArray(r.content))
  },
  async (c) => {
    const r = await c.callTool({ name: 'get_play_stats', arguments: { packageId: 'bogus' } })
    console.log(`     get_play_stats(bogus) -> ${r.isError ? 'tool error' : 'ok'}: ${text(r).slice(0, 160).replace(/\s+/g, ' ')}`)
    check('get_play_stats returns a result (not a 500)', Array.isArray(r.content))
  },
])

console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed')
process.exit(failed ? 1 : 0)
