#!/usr/bin/env node
// Wipe and reseed the demo database through the running app: POST /api/demo/reset.
// Usage: npm run db:seed            (APP_URL defaults to http://localhost:3000)
//        APP_URL=http://localhost:3230 npm run db:seed
// The app must be running; it owns the SQLite file (DATABASE_URL or data/shopee-play.db). A fresh, empty
// database is also migrated and seeded automatically on the app's first request, so this is only needed to reset.
const base = (process.env.APP_URL ?? process.argv[2] ?? 'http://localhost:3000').replace(/\/$/, '')
try {
  const res = await fetch(`${base}/api/demo/reset`, { method: 'POST' })
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`)
  console.log(`Reseeded ${base}`, await res.json())
} catch (e) {
  console.error(`Seed failed against ${base}: ${e instanceof Error ? e.message : e}`)
  console.error('Is the app running? Start it with `npm run dev` (or set APP_URL).')
  process.exit(1)
}
