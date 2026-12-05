import { connection } from 'next/server'
import { engineConnected, store } from '@/lib/server'
import { activeChatEngine, configuredChatEngine, configuredGameEngine, harnessReachable, harnessUrl } from '@/lib/server/engines/select'
import type { DemoStatusResponse } from '@/lib/contracts/api'

export async function GET() {
  await connection()
  const st = store()
  const chatEngine = configuredChatEngine()
  const harness: Pick<DemoStatusResponse, 'harnessUrl' | 'harnessReachable'> = chatEngine === 'harness' ? { harnessUrl: harnessUrl(), harnessReachable: await harnessReachable() } : {}
  const active = await activeChatEngine()
  const body: DemoStatusResponse = {
    chatEngine, chatEngineConnected: harness.harnessReachable ?? engineConnected('chat'), ...harness,
    activeChatEngine: active, chatFallback: active !== chatEngine,
    gameEngine: configuredGameEngine(), gameEngineConnected: engineConnected('game'),
    packages: st.packages.size,
    plays: [...st.packages.values()].reduce((a, e) => a + e.plays, 0),
  }
  return Response.json(body)
}
