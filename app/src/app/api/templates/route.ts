import { connection } from 'next/server'
import '@/lib/server'
import { listTemplates } from '@/lib/server/tools/game'
import type { TemplatesResponse } from '@/lib/contracts/api'

export async function GET() {
  await connection()
  const body: TemplatesResponse = listTemplates()
  return Response.json(body)
}
