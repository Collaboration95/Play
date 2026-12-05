import type { NextRequest } from 'next/server'
import { buyerId } from '@/lib/server'
import { PlayError, playStatus } from '@/lib/server/play'
import type { PlayStatusResponse } from '@/lib/contracts/api'

export async function GET(req: NextRequest) {
  const packageId = req.nextUrl.searchParams.get('packageId')
  if (!packageId) return Response.json({ error: 'packageId is required' }, { status: 400 })
  try {
    const body: PlayStatusResponse = playStatus(packageId, await buyerId())
    return Response.json(body)
  } catch (e) {
    if (e instanceof PlayError) return Response.json({ error: e.message }, { status: e.status })
    throw e
  }
}
