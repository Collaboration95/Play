import { resetStore } from '@/lib/server'
import { resetBus } from '@/lib/server/bus'
import { ensureMockChatEngine } from '@/lib/server/engines/mock-chat'
import { ensureHarnessBridge } from '@/lib/server/engines/harness-bridge'

export async function POST() {
  resetBus()
  resetStore() // re-runs the registered seed hooks
  ensureMockChatEngine()
  ensureHarnessBridge()
  return Response.json({ ok: true })
}
