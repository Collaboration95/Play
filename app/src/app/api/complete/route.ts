import { buyerId } from '@/lib/server'
import { complete, PlayError } from '@/lib/server/play'
import type { CompleteRequest, CompleteResponse } from '@/lib/contracts/api'

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Partial<CompleteRequest>
  if (!body.playId || !body.ended) return Response.json({ error: 'playId and ended are required' }, { status: 400 })
  try {
    const res: CompleteResponse = complete(body as CompleteRequest, await buyerId())
    return Response.json(res)
  } catch (e) {
    if (e instanceof PlayError) return Response.json({ error: e.message }, { status: e.status })
    throw e
  }
}
