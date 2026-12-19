import type { PrivateStorage } from '../files/storage.js'
import { decodeTable, tableBytes, type Table } from './table.js'

interface Entry {
  table: Table
  bytes: number
}

interface Answer {
  value: unknown
  bytes: number
}

const ANSWER_BYTES = 64 * 1024 * 1024

/**
 * Snapshots and finished answers kept in memory, least recently used ones leaving first.
 * Visitors that arrive together share one read from disk and one calculation.
 */
export class TableStore {
  private readonly tables = new Map<string, Entry>()
  private readonly loading = new Map<string, Promise<Table>>()
  private readonly answers = new Map<string, Answer>()
  private readonly working = new Map<string, Promise<unknown>>()
  private bytes = 0
  private answerBytes = 0

  constructor(
    private readonly storage: PrivateStorage,
    private readonly maxBytes: number,
    private readonly maxAnswerBytes = ANSWER_BYTES,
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

  /**
   * Let go of everything worked out about the tables. A calculation that is still running keeps
   * the table it started with, so it never writes into the new one.
   */
  forgetDerived(): void {
    for (const entry of this.tables.values()) {
      entry.table = { ...entry.table, cache: new Map() }
    }
    this.answers.clear()
    this.answerBytes = 0
  }

  /** Whether an answer is ready, or on its way because somebody else asked. */
  knows(key: string): boolean {
    return this.answers.has(key) || this.working.has(key)
  }

  /** Answers are worked out once per snapshot; a new snapshot has a new key. */
  async answer<T>(
    key: string,
    make: () => Promise<T>,
    bytesOf: (value: T) => number = () => 1000,
  ): Promise<T> {
    const known = this.answers.get(key)
    if (known) {
      this.answers.delete(key)
      this.answers.set(key, known)
      return known.value as T
    }
    const pending = this.working.get(key)
    if (pending) return pending as Promise<T>
    const work = make()
      .then((value) => {
        this.keep(key, { value, bytes: bytesOf(value) + key.length * 2 })
        return value
      })
      .finally(() => this.working.delete(key))
    this.working.set(key, work)
    return work
  }

  private keep(key: string, answer: Answer): void {
    this.answers.set(key, answer)
    this.answerBytes += answer.bytes
    for (const [oldest, { bytes }] of this.answers) {
      if (this.answerBytes <= this.maxAnswerBytes) break
      this.answers.delete(oldest)
      this.answerBytes -= bytes
    }
  }

  get usedBytes() {
    return this.bytes + this.answerBytes
  }
}
