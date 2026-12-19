/**
 * The statement being written, kept for this browser tab only: going to another page and back
 * (or a reload) never costs anyone their work, and nothing stays on a shared computer.
 */
export interface SqlDraft {
  connection: string | null
  sql: string
  /** The saved statement it started from. */
  saved: string | null
}

const keyOf = (code: string) => `dp.sql.${code}`
const EMPTY: SqlDraft = { connection: null, sql: '', saved: null }

const textOr = (value: unknown): string | null => (typeof value === 'string' ? value : null)

export function readDraft(code: string): SqlDraft {
  try {
    const value: unknown = JSON.parse(window.sessionStorage.getItem(keyOf(code)) ?? 'null')
    if (typeof value !== 'object' || value === null) return EMPTY
    const { connection, sql, saved } = value as Record<string, unknown>
    return { connection: textOr(connection), sql: textOr(sql) ?? '', saved: textOr(saved) }
  } catch {
    return EMPTY
  }
}

export function writeDraft(code: string, draft: SqlDraft): void {
  try {
    window.sessionStorage.setItem(keyOf(code), JSON.stringify(draft))
  } catch {
    // Not remembered; the statement is still on the screen.
  }
}

/** What "Jadikan Data" hands over to the new-dataset steps. */
export interface SqlHandover {
  connection_id: string
  sql: string
}

export const isHandover = (value: unknown): value is SqlHandover =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as Partial<SqlHandover>).connection_id === 'string' &&
  typeof (value as Partial<SqlHandover>).sql === 'string'
