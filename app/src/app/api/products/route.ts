import { connection } from 'next/server'
import { store } from '@/lib/server'
import type { ProductsResponse } from '@/lib/contracts/api'

export async function GET() {
  await connection()
  const body: ProductsResponse = [...store().products.values()]
  return Response.json(body)
}
