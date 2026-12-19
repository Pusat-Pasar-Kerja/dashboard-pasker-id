import type { PrivateStorage } from '../files/storage.js'
import { decodeTable, tableBytes, type Table } from './table.js'

interface Entry {
  table: Table
  bytes: number
}

/**
 * Snapshots kept in memory, least recently used ones leaving first. Visitors that arrive
 * together share one read from disk.
 */
export class TableStore {
  private readonly tables = new Map<string, Entry>()
  private readonly loading = new Map<string, Promise<Table>>()
  private readonly results = new Map<string, unknown>()
  private bytes = 0

  constructor(
    private readonly storage: PrivateStorage,
    private readonly maxBytes: number,
    private readonly maxResults = 2000,
  ) {}

  async table(path: string): Promise<Table> {
    const known = this.tables.get(path)
    if (known) {
      this.tables.delete(path)
      this.tables.set(path, known)
      return known.table
    }
    const pending = this.loading.get(path)
    if (pending) return pending
    const load = this.storage
      .read(path)
      .then(decodeTable)
      .then((table) => {
        this.put(path, table)
        return table
      })
      .finally(() => this.loading.delete(path))
    this.loading.set(path, load)
    return load
  }

  put(path: string, table: Table): void {
    this.drop(path)
    // Member lists and calculated columns come on top of the plain columns.
    const bytes = Math.round(tableBytes(table) * 1.5)
    this.tables.set(path, { table, bytes })
    this.bytes += bytes
    for (const [key, entry] of this.tables) {
      if (this.bytes <= this.maxBytes || key === path) break
      this.tables.delete(key)
      this.bytes -= entry.bytes
    }
  }

  drop(path: string): void {
    const entry = this.tables.get(path)
    if (!entry) return
    this.tables.delete(path)
    this.bytes -= entry.bytes
  }

  /** Answers are worked out once per snapshot; a new snapshot has a new key. */
  async answer<T>(key: string, make: () => Promise<T>): Promise<T> {
    if (this.results.has(key)) {
      const known = this.results.get(key) as T
      this.results.delete(key)
      this.results.set(key, known)
      return known
    }
    const value = await make()
    this.results.set(key, value)
    if (this.results.size > this.maxResults) {
      const oldest = this.results.keys().next().value
      if (oldest !== undefined) this.results.delete(oldest)
    }
    return value
  }

  get usedBytes() {
    return this.bytes
  }
}
