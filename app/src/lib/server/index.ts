// Server entry for route handlers: importing this guarantees the demo seed is registered.
import './fixtures'
export * from './store'

import { cookies } from 'next/headers'
import { newId } from './store'

/** Anonymous buyer id from the pc_buyer cookie; sets the cookie when missing. Route handlers only. */
export async function buyerId(): Promise<string> {
  const jar = await cookies()
  const existing = jar.get('pc_buyer')?.value
  if (existing) return existing
  const id = newId('buyer')
  jar.set('pc_buyer', id, { path: '/', httpOnly: true, sameSite: 'lax', maxAge: 60 * 60 * 24 * 30 })
  return id
}
