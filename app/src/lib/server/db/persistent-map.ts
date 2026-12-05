// A Map backed by one SQLite key/value table (value = JSON).
//
// - Rows are loaded once, when the map is constructed (one SELECT per table on the first store() of a process).
// - set/delete/clear write through immediately.
// - Callers mutate stored objects in place (`a.used += 1`, `job.status = ...`). Every key handed out by get(), set()
//   or iteration is marked "touched" for TOUCH_TTL_MS; flushDirty() re-serialises touched keys and writes the ones
//   whose JSON changed. The store calls flushDirty on setImmediate after a touch, every 500ms, and on process exit,
//   so mutations made after an await (within the TTL) are still persisted.
import { db, type SqlDb } from './connection'
import type { KvTable } from './migrations'

/** How long a touched key keeps being re-checked. Covers long-polls (<= 25s) that mutate after an await. */
export const TOUCH_TTL_MS = 30_000

type Row = { key: string; value: string }

export class PersistentMap<V> extends Map<string, V> {
  readonly table: KvTable
  private touched = new Map<string, number>()   // key -> re-check until (ms epoch)
  private written = new Map<string, string>()   // key -> JSON last written
  private onTouch: () => void

  constructor(table: KvTable, onTouch: () => void) {
    super()
    this.table = table
    this.onTouch = onTouch
    for (const row of db().prepare(`SELECT key, value FROM ${table} ORDER BY rowid`).all() as Row[]) {
      try {
        super.set(row.key, JSON.parse(row.value) as V)
        this.written.set(row.key, row.value)
      } catch {
        // Corrupt row: skip it rather than failing every request.
      }
    }
  }

  private conn(): SqlDb { return db() }

  private touch(key: string) {
    this.touched.set(key, Date.now() + TOUCH_TTL_MS)
    this.onTouch()
  }

  private touchAll() {
    const until = Date.now() + TOUCH_TTL_MS
    for (const k of super.keys()) this.touched.set(k, until)
    if (super.size) this.onTouch()
  }

  private write(key: string, value: V) {
    const json = JSON.stringify(value ?? null)
    if (this.written.get(key) === json) return
    this.conn()
      .prepare(`INSERT INTO ${this.table} (key, value, updated_at) VALUES (?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`)
      .run(key, json, Date.now())
    this.written.set(key, json)
  }

  override get(key: string): V | undefined {
    const v = super.get(key)
    if (v !== undefined && typeof v === 'object' && v !== null) this.touch(key)
    return v
  }

  override set(key: string, value: V): this {
    super.set(key, value)
    // Constructor of Map never calls set without an iterable, but guard anyway: fields exist only after super().
    if (!this.written) return this
    this.write(key, value)
    if (typeof value === 'object' && value !== null) this.touch(key)
    return this
  }

  override delete(key: string): boolean {
    const had = super.delete(key)
    this.touched.delete(key)
    this.written.delete(key)
    this.conn().prepare(`DELETE FROM ${this.table} WHERE key = ?`).run(key)
    return had
  }

  override clear(): void {
    super.clear()
    this.touched.clear()
    this.written.clear()
    this.conn().exec(`DELETE FROM ${this.table}`)
  }

  override values(): MapIterator<V> { this.touchAll(); return super.values() }
  override entries(): MapIterator<[string, V]> { this.touchAll(); return super.entries() }
  override [Symbol.iterator](): MapIterator<[string, V]> { this.touchAll(); return super.entries() }
  override forEach(cb: (value: V, key: string, map: Map<string, V>) => void, thisArg?: unknown): void {
    this.touchAll()
    super.forEach(cb, thisArg)
  }

  /** Persist in-place mutations of touched values. force = check every key (exit). Call inside a transaction. */
  flushDirty(force = false): number {
    const now = Date.now()
    let writes = 0
    const keys = force ? [...super.keys()] : [...this.touched.keys()]
    for (const key of keys) {
      if (super.has(key)) {
        const before = this.written.get(key)
        this.write(key, super.get(key) as V)
        if (this.written.get(key) !== before) writes++
      }
      const until = this.touched.get(key)
      if (until === undefined || until <= now || !super.has(key)) this.touched.delete(key)
    }
    return writes
  }

  hasPending(): boolean { return this.touched.size > 0 }
}
