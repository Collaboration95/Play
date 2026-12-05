// Chat MCP endpoint (Streamable HTTP, stateless). See HANDOFF.md.
import { createMcpHandler } from 'mcp-handler'
import { initChatServer, CHAT_INSTRUCTIONS } from '@/lib/server/mcp/chat-server'
import { withToken } from '@/lib/server/mcp/schemas'

// runtime is nodejs by default; the runtime/dynamic exports are rejected with cacheComponents.
export const maxDuration = 60

const handler = withToken(createMcpHandler(initChatServer, {
  serverInfo: { name: 'playable-commerce-chat', version: '0.1.0' },
  instructions: CHAT_INSTRUCTIONS,
}))

export { handler as GET, handler as POST, handler as DELETE }
