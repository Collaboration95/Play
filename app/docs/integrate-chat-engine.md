# Integrate the chat engine (Raqmi)

Goal: your engine drives the seller studio at `/seller/studio` through the chat MCP. The app renders; your engine decides.

## 1. Run the app
```bash
cd app && npm install && npm run dev        # http://localhost:3000
```
Windows: if npm installs Linux binaries, run `npm install --os=win32 --cpu=x64`.

## 2. Connect your coding agent (reads contracts + skill)
```bash
claude mcp add --transport http playable-chat http://localhost:3000/api/mcp/chat
```
Then ask it to read prompt `integrate-chat-engine` and resources `contract://chat-cards.ts`, `contract://studio.ts`, `contract://studio-phases.md`. Codex: see [mcp.md](mcp.md).

## 3. Tools and resources
Full list in [mcp.md](mcp.md). The loop uses: `wait_for_seller_action`, `get_seller_context`, `post_message`, `show_card`, `update_draft`, `show_progress`, `set_preview`, `publish_game`, `end_turn`. Dev: `simulate_seller`.

## 4. Engine loop (runtime)
```ts
let cursor = 0
for (;;) {
  const { actions, cursor: next } = await call('wait_for_seller_action', { since: cursor, timeoutMs: 20000 })
  cursor = next
  for (const { sessionId, action } of actions) {
    const ctx = await call('get_seller_context', { sessionId })
    // decide deterministically: which card + options (your harness). LLM only writes copy.
    await call('post_message', { sessionId, text })
    await call('show_card', { sessionId, card })          // ChatCard from chat-cards.ts
    await call('update_draft', { sessionId, draft, phase })
    await call('end_turn', { sessionId })                 // closes the seller's stream
  }
}
```
Use a local MCP client (TypeScript SDK). Do not use OpenAI's hosted MCP tool: it cannot reach localhost.

## 5. Swap mock for real
| Env | Effect |
| --- | --- |
| `CHAT_ENGINE` unset or `harness` (default) + `HARNESS_URL` | app drives your existing HTTP harness directly (no MCP needed); falls back to mock if `/health` fails |
| `CHAT_ENGINE=mock` | built-in scripted engine only |
| `CHAT_ENGINE=mcp` | your MCP engine; falls back to mock if it hasn't polled in 30 s |
| `MCP_TOKEN` | if set, send `Authorization: Bearer <token>` |

## 6. Test
```bash
node scripts/mcp-smoke.mjs http://localhost:3000       # MCP surface
node scripts/smoke-api.mjs http://localhost:3000       # full loop (harness if running, else mock fallback)
npm run dev; node scripts/smoke-harness.mjs http://localhost:3000   # needs the harness on HARNESS_URL
```
`GET /api/demo/status` shows the configured engine (`chatEngine`), the one a new session gets (`activeChatEngine`) and `chatFallback`.

## Definition of done
- [ ] With `CHAT_ENGINE=mcp`, a seller goes start, template, customise, Build it, preview, publish in `/seller/studio` with your engine only.
- [ ] Published game appears first in `/games` and is playable to a voucher.
- [ ] `simulate_seller` passes the 3 scripts (clear goal, vague goal, change template).
- [ ] No price, reward rules or links in LLM prompts.
