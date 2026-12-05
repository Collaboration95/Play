import type { NextRequest } from 'next/server'
import { buyerId, store } from '@/lib/server'
import type { VouchersResponse } from '@/lib/contracts/api'

export async function GET(req: NextRequest) {
  const id = await buyerId()
  const productId = req.nextUrl.searchParams.get('productId')
  const all = store().vouchers.get(id) ?? []
  const body: VouchersResponse = { vouchers: productId ? all.filter((v) => v.productId === productId) : all }
  return Response.json(body)
}
