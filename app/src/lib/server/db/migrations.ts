// Versioned schema migrations. PRAGMA user_version holds the applied version; each entry upgrades from index -> index+1.
// Add new migrations at the end; never edit an applied one.
import type { SqlDb } from './connection'

/** One key/value table per persisted Store map. Values are JSON. */
export const KV_TABLES = [
  'products', 'sessions', 'packages', 'templates', 'plays', 'budgets', 'vouchers', 'attempts',
  'plans', 'jobs', 'asks', 'sellers', 'product_context',
] as const
export type KvTable = (typeof KV_TABLES)[number]

const kv = (t: string) =>
  `CREATE TABLE IF NOT EXISTS ${t} (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL) STRICT;`

export const MIGRATIONS: string[] = [
  // v1: key/value tables for every Store map.
  KV_TABLES.map(kv).join('\n'),
]

export function migrate(db: SqlDb) {
  const current = (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version
  for (let v = current; v < MIGRATIONS.length; v++) {
    db.exec('BEGIN IMMEDIATE')
    try {
      db.exec(MIGRATIONS[v])
      db.exec(`PRAGMA user_version = ${v + 1}`)
      db.exec('COMMIT')
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }
  }
}
