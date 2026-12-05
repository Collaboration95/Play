import { resetStore } from '@/lib/server'
import { resetBus } from '@/lib/server/bus'
import { ensureMockChatEngine } from '@/lib/server/engines/mock-chat'

export async function POST() {
  resetBus()
  resetStore() // re-runs the registered seed hooks
  ensureMockChatEngine()
  return Response.json({ ok: true })
}
