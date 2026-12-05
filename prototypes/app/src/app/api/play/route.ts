import { buyerId } from '@/lib/server'
import { issuePlay, PlayError } from '@/lib/server/play'
import type { PlayRequest, PlayResponse } from '@/lib/contracts/api'

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Partial<PlayRequest>
  if (!body.packageId) return Response.json({ error: 'packageId is required' }, { status: 400 })
  try {
    const session: PlayResponse = issuePlay(body.packageId, await buyerId())
    return Response.json(session)
  } catch (e) {
    if (e instanceof PlayError && e.message === 'no_tries_left')
      return Response.json({ error: 'no_tries_left', message: 'No tries left for this game' }, { status: 409 })
    if (e instanceof PlayError) return Response.json({ error: e.message }, { status: e.status })
    throw e
  }
}
