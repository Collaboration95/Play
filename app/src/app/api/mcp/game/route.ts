// Game MCP endpoint (Streamable HTTP, stateless). See HANDOFF.md.
import { createMcpHandler } from 'mcp-handler'
import { initGameServer, GAME_INSTRUCTIONS } from '@/lib/server/mcp/game-server'
import { withToken } from '@/lib/server/mcp/schemas'

// runtime is nodejs by default; the runtime/dynamic exports are rejected with cacheComponents.
export const maxDuration = 60

const handler = withToken(createMcpHandler(initGameServer, {
  serverInfo: { name: 'playable-commerce-game', version: '0.1.0' },
  instructions: GAME_INSTRUCTIONS,
}))

export { handler as GET, handler as POST, handler as DELETE }
