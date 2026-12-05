import { resetStore } from '@/lib/server'
import { resetBus } from '@/lib/server/bus'
import { ensureMockChatEngine } from '@/lib/server/engines/mock-chat'
import { ensureHarnessBridge } from '@/lib/server/engines/harness-bridge'
import { ensureMockGameEngine } from '@/lib/server/engines/mock-game'

// Wipes every SQLite table and reseeds the demo data (also used by `npm run db:seed`).
export async function POST() {
  resetBus()
  resetStore() // DELETE all rows, then re-run the registered seed hooks
  ensureMockChatEngine()
  ensureHarnessBridge()
  ensureMockGameEngine()
  return Response.json({ ok: true })
}
