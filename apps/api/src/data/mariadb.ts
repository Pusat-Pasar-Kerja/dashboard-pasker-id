import type { FieldType, MariadbConfig, SourceTable, SqlResult } from '@dashboard/shared'
import { UPLOAD_LIMITS } from '@dashboard/shared'
import mysql from 'mysql2'
import { DataProblem, ValueBuilder, type RawTable } from './raw.js'

/**
 * Reads somebody else's database. Three locks, one behind the other: the account may only
 * read, the session is read-only, and only a single SELECT is sent.
 */
export interface SourceAccess {
  config: MariadbConfig
  password: string
  /** Name of this website's own database, which nobody's SQL may mention. */
  own?: string
  /** The connection points at that database, which only lends out its sumber_ tables. */
  shared?: boolean
}

const FORBIDDEN =
  /\b(into\s+(outfile|dumpfile|@)|for\s+update|lock\s+in\s+share\s+mode|load_file\s*\(|sleep\s*\(|benchmark\s*\(|get_lock\s*\(|sys_exec|sys_eval)\b|\b(load_file|sleep|benchmark|get_lock)\s*\(/i

/** Quoted text and comments, found in one go: a quote inside a comment opens nothing. */
const QUOTED_OR_COMMENT =
  /'(?:[^'\\]|\\[\s\S]|'')*'|"(?:[^"\\]|\\[\s\S]|"")*"|`(?:[^`]|``)*`|\/\*[\s\S]*?\*\/|(?:--(?=\s|$)|#).*/g

/** Comments and quoted text removed, so words inside them never count. */
export const bareSql = (sql: string): string =>
  sql.replace(QUOTED_OR_COMMENT, (part) => (/^['"`]/.test(part) ? "''" : ' '))

/** The same, with quoted names still readable: `dashboard`.`users`. */
const withNames = (sql: string): string =>
  sql.replace(QUOTED_OR_COMMENT, (part) =>
    /^["`]/.test(part) ? part.slice(1, -1) : part.startsWith("'") ? "''" : ' ',
  )

export type SqlProblem =
  'NOT_SELECT' | 'MANY_STATEMENTS' | 'FORBIDDEN' | 'UNCLOSED' | 'OWN_DATABASE'

/** Why a text is not one plain question to the database, or null when it is. */
export function sqlProblem(sql: string, ownDatabase?: string): SqlProblem | null {
  // Conditional comments run on MariaDB even though they look like comments.
  if (/\/\*(!|m!)/i.test(sql)) return 'FORBIDDEN'
  const bare = bareSql(sql).trim().replace(/;\s*$/, '')
  // Left over: a quote or comment without an end. What the database makes of it is anyone's guess.
  if (/['"`]/.test(bare.replaceAll("''", '')) || /\/\*|\*\//.test(bare)) return 'UNCLOSED'
  if (bare.includes(';')) return 'MANY_STATEMENTS'
  if (!/^\(*\s*(select|with)\b/i.test(bare)) return 'NOT_SELECT'
  if (FORBIDDEN.test(bare)) return 'FORBIDDEN'
  if (ownDatabase) {
    const name = ownDatabase.replace(/[^\w]/g, '\\$&')
    if (new RegExp(`(?<![\\w$.])${name}\\s*\\.`, 'i').test(withNames(sql))) return 'OWN_DATABASE'
  }
  return null
}

const withoutEnd = (sql: string) => sql.trim().replace(/;\s*$/, '')

function translate(error: unknown): DataProblem {
  if (error instanceof DataProblem) return error
  const {
    code = '',
    errno = 0,
    sqlMessage = '',
  } = (error ?? {}) as {
    code?: string
    errno?: number
    sqlMessage?: string
  }
  if (errno === 1969 || code === 'PROTOCOL_SEQUENCE_TIMEOUT')
    return new DataProblem('SOURCE_TIMEOUT')
  if (code === 'ER_ACCESS_DENIED_ERROR' || code === 'ER_DBACCESS_DENIED_ERROR')
    return new DataProblem('SOURCE_DENIED')
  if (sqlMessage) return new DataProblem('SOURCE_SQL', sqlMessage.slice(0, 400))
  return new DataProblem('SOURCE_UNREACHABLE', /^E[A-Z_]+$/.test(code) ? code : '')
}

type Connection = mysql.Connection

async function withConnection<T>(
  access: SourceAccess,
  timeoutSeconds: number,
  work: (connection: Connection) => Promise<T>,
): Promise<T> {
  const { config, password } = access
  const connection = mysql.createConnection({
    host: config.host,
    port: config.port,
    user: config.user,
    password,
    database: config.database,
    charset: 'utf8mb4',
    connectTimeout: 10_000,
    multipleStatements: false,
    dateStrings: true,
    supportBigNumbers: true,
    bigNumberStrings: true,
    ...(config.tls && { ssl: { minVersion: 'TLSv1.2' } }),
  })
  // A dropped connection also reaches the running query; without this it ends the process.
  connection.on('error', () => undefined)
  try {
    // Quotes are read the way sqlProblem() reads them.
    await run(
      connection,
      "SET SESSION sql_mode = REPLACE(REPLACE(@@sql_mode, 'NO_BACKSLASH_ESCAPES', ''), 'ANSI_QUOTES', '')",
    )
    await run(connection, `SET SESSION max_statement_time = ${Math.max(1, timeoutSeconds)}`)
    await run(connection, 'SET SESSION TRANSACTION READ ONLY')
    await run(connection, 'START TRANSACTION READ ONLY')
    // Whatever address it is reached by, a database with accounts and versions of this website
    // is the website's own. It only lends out tables called sumber_..., to an account that
    // sees nothing else in it.
    const [seen] = await run(
      connection,
      `SELECT COUNT(CASE WHEN table_name IN ('user_sessions', 'content_revisions', 'share_links')
                         THEN 1 END) AS own,
              COUNT(CASE WHEN LEFT(table_name, 7) <> 'sumber_' THEN 1 END) AS other
         FROM information_schema.tables
        WHERE table_schema = DATABASE()`,
    )
    if (Number(seen?.own ?? 0) === 3 || (access.shared && Number(seen?.other ?? 0) > 0)) {
      throw new DataProblem('SOURCE_OWN')
    }
    return await work(connection)
  } catch (error) {
    throw withoutPassword(translate(error), password)
  } finally {
    connection.destroy()
  }
}

/**
 * The source's own words reach the screen, the log of a refresh and the activity log. Whatever
 * that server says, the password never comes back with them.
 */
export function withoutPassword(problem: DataProblem, password: string): DataProblem {
  if (!password || !problem.detail.includes(password)) return problem
  return new DataProblem(problem.code, problem.detail.replaceAll(password, '••••'))
}

function run(
  connection: Connection,
  sql: string,
  values: unknown[] = [],
): Promise<Record<string, unknown>[]> {
  return new Promise((resolve, reject) => {
    connection.query(sql, values, (error, rows) => {
      if (error) reject(error)
      else resolve(Array.isArray(rows) ? (rows as Record<string, unknown>[]) : [])
    })
  })
}

// MySQL protocol type numbers.
const NUMERIC = new Set([0, 1, 2, 3, 4, 5, 8, 9, 13, 246])
const DAYS = new Set([10, 14])
const TIMES = new Set([7, 12])
const BINARY = new Set([16, 249, 250, 251, 252, 255])

interface ResultField {
  name: string
  /** Name of the column in its table, also when the question renames it. */
  orgName?: string
  columnType?: number
  type?: number
  characterSet?: number
}

const typeNumber = (field: ResultField) => field.columnType ?? field.type ?? 253
/** Character set 63 = binary: pictures and files, never figures. */
const isBinary = (field: ResultField) => BINARY.has(typeNumber(field)) && field.characterSet === 63

const fieldType = (field: ResultField): FieldType => {
  const type = typeNumber(field)
  if (NUMERIC.has(type))
    return type === 0 || type === 246 || type === 4 || type === 5 ? 'DECIMAL' : 'INTEGER'
  if (DAYS.has(type)) return 'DATE'
  return TIMES.has(type) ? 'DATETIME' : 'TEXT'
}

/** Read a whole answer row by row, so a million rows never sit in memory as objects. */
function stream(
  connection: Connection,
  sql: string,
  onFields: (fields: ResultField[]) => void,
  onRow: (values: (string | null)[]) => boolean | void | Promise<void>,
  values: unknown[] = [],
): Promise<void> {
  return new Promise((resolve, reject) => {
    let stopped = false
    const query = connection.query({
      sql,
      values,
      rowsAsArray: true,
      typeCast: (field: { string(): string | null }) => field.string(),
    } as mysql.QueryOptions)
    query.on('fields', (fields: unknown) => {
      try {
        onFields((fields ?? []) as ResultField[])
      } catch (error) {
        stopped = true
        reject(error as Error)
      }
    })
    query.on('result', (row: unknown) => {
      if (stopped) return
      try {
        const out = onRow(row as (string | null)[])
        if (out === false) {
          stopped = true
          resolve()
        } else if (out instanceof Promise) {
          // Slow work, such as writing a file, is waited for before reading on, so millions of
          // rows never pile up in memory.
          connection.pause()
          out.then(
            () => connection.resume(),
            (error: unknown) => {
              stopped = true
              reject(error as Error)
            },
          )
        }
      } catch (error) {
        stopped = true
        reject(error as Error)
      }
    })
    query.on('error', (error: Error) => reject(error))
    query.on('end', () => resolve())
  })
}

const number = (value: string | null | undefined) =>
  value === null || value === undefined ? null : Number(value)

/** Everything a SELECT answers, as columns. */
export function readSource(access: SourceAccess, sql: string): Promise<RawTable> {
  const problem = sqlProblem(sql, access.own)
  if (problem) return Promise.reject(new DataProblem('SOURCE_SQL', problem))
  return withConnection(access, access.config.timeout_seconds, async (connection) => {
    let fields: ResultField[] = []
    let builders: ValueBuilder[] = []
    let rows = 0
    await stream(
      connection,
      withoutEnd(sql),
      (found) => {
        if (found.length > UPLOAD_LIMITS.columns) throw new DataProblem('TOO_MANY_COLUMNS')
        fields = found
        builders = found.map(() => new ValueBuilder())
      },
      (row) => {
        for (let i = 0; i < builders.length; i += 1) {
          const field = fields[i] as ResultField
          const value = row[i]
          builders[i]?.push(
            isBinary(field) ? null : NUMERIC.has(typeNumber(field)) ? number(value) : value,
          )
        }
        rows += 1
        if (rows > UPLOAD_LIMITS.rows) {
          throw new DataProblem('TOO_MANY_ROWS', UPLOAD_LIMITS.rows.toLocaleString('id-ID'))
        }
      },
    )
    const keep = fields.map((field) => !isBinary(field))
    return {
      headings: fields.map((f) => f.name).filter((_, i) => keep[i]),
      origins: fields.map((f) => f.orgName ?? '').filter((_, i) => keep[i]),
      columns: builders.filter((_, i) => keep[i]).map((b) => b.finish()),
      rows,
    }
  })
}

/** A first look at an answer, with the original name of every column. */
export async function sampleSource(
  access: SourceAccess,
  sql: string,
  limit: number,
): Promise<{ result: SqlResult; origins: string[] }> {
  const problem = sqlProblem(sql, access.own)
  if (problem) throw new DataProblem('SOURCE_SQL', problem)
  const started = performance.now()
  return withConnection(access, Math.min(60, access.config.timeout_seconds), async (connection) => {
    let fields: ResultField[] = []
    const rows: (string | number | null)[][] = []
    let truncated = false
    await stream(
      connection,
      withoutEnd(sql),
      (found) => {
        fields = found
      },
      (row) => {
        if (rows.length === limit) {
          truncated = true
          return false
        }
        rows.push(
          row.map((value, i) => {
            const field = fields[i] as ResultField
            if (value === null || isBinary(field)) return null
            return NUMERIC.has(typeNumber(field)) ? Number(value) : value.slice(0, 2000)
          }),
        )
        return true
      },
    )
    return {
      origins: fields.map((f) => f.orgName ?? ''),
      result: {
        columns: fields.map((f) => ({ name: f.name, type: fieldType(f) })),
        rows,
        row_count: rows.length,
        truncated,
        duration_ms: Math.round(performance.now() - started),
      },
    }
  })
}

/**
 * A question this website writes itself (never typed by a person), with its values apart from
 * the text. Rows come one by one; `onRow` answers false to stop early.
 */
export function streamQuery(
  access: SourceAccess,
  sql: string,
  values: unknown[],
  timeoutSeconds: number,
  onRow: (values: (string | number | null)[]) => boolean | void | Promise<void>,
  onFields?: (columns: { name: string; type: FieldType }[]) => void,
): Promise<void> {
  const problem = sqlProblem(sql, access.own)
  if (problem) return Promise.reject(new DataProblem('SOURCE_SQL', problem))
  return withConnection(access, timeoutSeconds, async (connection) => {
    let fields: ResultField[] = []
    await stream(
      connection,
      sql,
      (found) => {
        fields = found
        onFields?.(found.map((f) => ({ name: f.name, type: fieldType(f) })))
      },
      (row) =>
        onRow(
          row.map((value, i) => {
            const field = fields[i] as ResultField
            if (value === null || isBinary(field)) return null
            if (!NUMERIC.has(typeNumber(field))) return value
            // A NIK kept as a number is larger than a JavaScript number can hold exactly.
            const number = Number(value)
            return Number.isInteger(number) && !Number.isSafeInteger(number) ? value : number
          }),
        ),
      values,
    )
  })
}

const quoted = (name: string) => `\`${name.replace(/`/g, '``')}\``

export function tableSelect(table: string, columns?: string[]): string {
  const list = columns?.length ? columns.map(quoted).join(', ') : '*'
  return `SELECT ${list} FROM ${quoted(table)}`
}

export async function checkSource(access: SourceAccess): Promise<void> {
  await withConnection(access, 10, (connection) => run(connection, 'SELECT 1'))
}

/** Tables and columns the account may read: the structure only, no contents. */
export function describeSource(access: SourceAccess): Promise<SourceTable[]> {
  return withConnection(access, 30, async (connection) => {
    const tables = await run(
      connection,
      `SELECT table_name AS name, table_comment AS comment, table_rows AS n
         FROM information_schema.tables
        WHERE table_schema = DATABASE() ORDER BY table_name LIMIT 1000`,
    )
    const columns = await run(
      connection,
      `SELECT table_name AS t, column_name AS name, column_type AS type, column_comment AS comment
         FROM information_schema.columns
        WHERE table_schema = DATABASE() ORDER BY table_name, ordinal_position LIMIT 20000`,
    )
    const byTable = new Map<string, SourceTable['columns']>()
    for (const column of columns) {
      const list = byTable.get(String(column.t)) ?? []
      list.push({
        name: String(column.name),
        type: String(column.type),
        comment: column.comment ? String(column.comment) : null,
      })
      byTable.set(String(column.t), list)
    }
    return tables.map((table) => ({
      name: String(table.name),
      // InnoDB writes "InnoDB free: ..." here on old versions; views say "VIEW".
      comment: table.comment && table.comment !== 'VIEW' ? String(table.comment) : null,
      rows: table.n === null ? null : Number(table.n),
      columns: byTable.get(String(table.name)) ?? [],
    }))
  })
}
