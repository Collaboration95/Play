import { connection } from 'next/server'
import { engineConnected, store } from '@/lib/server'
import { chatEngineError, configuredChatEngine, configuredGameEngine, harnessReachable, harnessUrl } from '@/lib/server/engines/select'
import type { DemoStatusResponse } from '@/lib/contracts/api'

export async function GET() {
  await connection()
  const st = store()
  const chatEngine = configuredChatEngine()
  const harness: Pick<DemoStatusResponse, 'harnessUrl' | 'harnessReachable'> = chatEngine === 'harness' ? { harnessUrl: harnessUrl(), harnessReachable: await harnessReachable() } : {}
  const error = await chatEngineError(chatEngine)
  const body: DemoStatusResponse = {
    chatEngine, chatEngineConnected: !error, ...harness,
    ...(error ? { chatEngineError: error } : {}),
    gameEngine: configuredGameEngine(), gameEngineConnected: engineConnected('game'),
    packages: st.packages.size,
    plays: [...st.packages.values()].reduce((a, e) => a + e.plays, 0),
  }
  return Response.json(body)
}
