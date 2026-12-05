import { buyerId } from '@/lib/server'
import { PlayError, takeConsolation } from '@/lib/server/play'
import type { ConsolationRequest, ConsolationResponse } from '@/lib/contracts/api'

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Partial<ConsolationRequest>
  if (!body.packageId) return Response.json({ error: 'packageId is required' }, { status: 400 })
  try {
    const res: ConsolationResponse = { voucher: takeConsolation(body.packageId, await buyerId()) }
    return Response.json(res)
  } catch (e) {
    if (e instanceof PlayError) return Response.json({ error: e.message }, { status: e.status })
    throw e
  }
}
