import { connection } from 'next/server'
import { store } from '@/lib/server'
import type { FeedResponse } from '@/lib/contracts/api'

export async function GET() {
  await connection()
  const st = store()
  const all = [...st.packages.values()].filter((e) => e.pkg.status === 'published')
  const byNewest = (a: { publishedAt: number }, b: { publishedAt: number }) => b.publishedAt - a.publishedAt
  const ordered = [...all.filter((e) => !e.seed).sort(byNewest), ...all.filter((e) => e.seed).sort(byNewest)]
  const body: FeedResponse = {
    items: ordered.map((e) => ({
      pkg: e.pkg,
      plays: e.plays,
      rewardRemaining: e.pkg.reward.type === 'voucher' ? (st.budgets.get(e.pkg.id)?.remaining ?? 0) : null,
      seed: e.seed,
    })),
  }
  return Response.json(body)
}
