// Picks the chat engine for a new studio session. An MCP engine counts only if it polled within ENGINE_FRESH_MS (30s);
// otherwise we fall back to the built-in mock so the demo always works offline.
import { engineConnected } from '../store'

export function configuredChatEngine(): 'mock' | 'mcp' { return process.env.CHAT_ENGINE === 'mcp' ? 'mcp' : 'mock' }
export function configuredGameEngine(): 'mock' | 'mcp' { return process.env.GAME_ENGINE === 'mcp' ? 'mcp' : 'mock' }

export function selectChatEngine(): 'mock' | 'mcp' {
  return configuredChatEngine() === 'mcp' && engineConnected('chat') ? 'mcp' : 'mock'
}
