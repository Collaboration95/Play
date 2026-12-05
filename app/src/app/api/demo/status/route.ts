import { connection } from 'next/server'
import { engineConnected, store } from '@/lib/server'
import { configuredChatEngine, configuredGameEngine } from '@/lib/server/engines/select'
import type { DemoStatusResponse } from '@/lib/contracts/api'

export async function GET() {
  await connection()
  const st = store()
  const body: DemoStatusResponse = {
    chatEngine: configuredChatEngine(), chatEngineConnected: engineConnected('chat'),
    gameEngine: configuredGameEngine(), gameEngineConnected: engineConnected('game'),
    packages: st.packages.size,
    plays: [...st.packages.values()].reduce((a, e) => a + e.plays, 0),
  }
  return Response.json(body)
}
