import { store } from '@/lib/server'
import { pushGameEvent } from '@/lib/server/bus'
import { markPlayStarted } from '@/lib/server/play'
import type { PlayEventsRequest, PlayEventsResponse } from '@/lib/contracts/api'

const TYPES = new Set(['ready', 'started', 'checkpoint'])

export async function POST(req: Request, { params }: { params: Promise<{ playId: string }> }) {
  const { playId } = await params
  const rec = store().plays.get(playId)
  if (!rec) return Response.json({ error: `Unknown playId ${playId}` }, { status: 404 })
  const body = (await req.json().catch(() => ({}))) as Partial<PlayEventsRequest>
  for (const e of (body.events ?? []).slice(0, 20)) {
    if (!e || !TYPES.has(e.type)) continue
    if (e.type === 'started') markPlayStarted(playId) // server clock for the pg elapsed checks in /api/complete
    pushGameEvent({ playId, packageId: rec.session.packageId, type: e.type, data: e.data ?? {} })
  }
  const res: PlayEventsResponse = { hints: rec.hints.map(({ id, label }) => ({ id, label })) }
  rec.hints = []
  store().plays.set(playId, rec)
  return Response.json(res)
}
