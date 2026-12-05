// One SQLite connection per process (node:sqlite, Node >= 22.5), kept on globalThis so Next dev hot reload and
// separate route bundles share it. Path: DATABASE_URL (a file path, optional "file:" prefix) else data/shopee-play.db
// relative to the app directory (process.cwd()).
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { migrate } from './migrations'

export interface SqlStatement {
  run(...params: unknown[]): unknown
  get(...params: unknown[]): unknown
  all(...params: unknown[]): unknown[]
}
export interface SqlDb {
  exec(sql: string): void
  prepare(sql: string): SqlStatement
  close(): void
  readonly isTransaction?: boolean
}

// Loaded via getBuiltinModule so bundlers never try to resolve node:sqlite (no @types for it in @types/node 20).
type SqliteModule = { DatabaseSync: new (path: string) => SqlDb }
function sqlite(): SqliteModule {
  const get = (process as unknown as { getBuiltinModule?: (id: string) => unknown }).getBuiltinModule
  const mod = get?.('node:sqlite') as SqliteModule | undefined
  if (!mod) throw new Error('node:sqlite is unavailable: Node >= 22.5 is required for the SQLite store')
  return mod
}

export function databasePath(): string {
  const url = process.env.DATABASE_URL?.trim()
  if (url) return resolve(url.replace(/^file:(\/\/)?/, ''))
  return resolve(process.cwd(), 'data', 'shopee-play.db')
}

const g = globalThis as unknown as { __pcDb?: SqlDb; __pcDbPath?: string; __pcTxDepth?: number }

export function db(): SqlDb {
  if (g.__pcDb) return g.__pcDb
  const path = databasePath()
  mkdirSync(dirname(path), { recursive: true })
  const conn = new (sqlite().DatabaseSync)(path)
  conn.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;')
  migrate(conn)
  g.__pcDb = conn
  g.__pcDbPath = path
  return conn
}

/** Run fn in a transaction. Nested calls join the outer one (depth is global: route bundles share the connection). */
export function tx<T>(fn: () => T): T {
  const conn = db()
  if ((g.__pcTxDepth ?? 0) > 0) return fn()
  conn.exec('BEGIN IMMEDIATE')
  g.__pcTxDepth = 1
  try {
    const out = fn()
    conn.exec('COMMIT')
    return out
  } catch (e) {
    try { conn.exec('ROLLBACK') } catch { /* already rolled back */ }
    throw e
  } finally {
    g.__pcTxDepth = 0
  }
}
