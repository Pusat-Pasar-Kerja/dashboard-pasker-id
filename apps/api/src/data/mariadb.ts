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
}

const FORBIDDEN =
  /\b(into\s+(outfile|dumpfile|@)|for\s+update|lock\s+in\s+share\s+mode|load_file\s*\(|sleep\s*\(|benchmark\s*\(|get_lock\s*\(|sys_exec|sys_eval)\b|\b(load_file|sleep|benchmark|get_lock)\s*\(/i

/** Comments and quoted text removed, so words inside them never count. */
export function bareSql(sql: string): string {
  return sql
    .replace(/'(?:[^'\\]|\\.|'')*'|"(?:[^"\\]|\\.|"")*"|`(?:[^`]|``)*`/g, "''")
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|\s)(--\s|#).*$/gm, ' ')
}

/** Why a text is not one plain question to the database, or null when it is. */
export function sqlProblem(sql: string): 'NOT_SELECT' | 'MANY_STATEMENTS' | 'FORBIDDEN' | null {
  // Conditional comments run on MariaDB even though they look like comments.
  if (/\/\*(!|m!)/i.test(sql)) return 'FORBIDDEN'
  const bare = bareSql(sql).trim().replace(/;\s*$/, '')
  if (bare.includes(';')) return 'MANY_STATEMENTS'
  if (!/^\(*\s*(select|with)\b/i.test(bare)) return 'NOT_SELECT'
  if (FORBIDDEN.test(bare)) return 'FORBIDDEN'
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
    await run(connection, `SET SESSION max_statement_time = ${Math.max(1, timeoutSeconds)}`)
    await run(connection, 'SET SESSION TRANSACTION READ ONLY')
    await run(connection, 'START TRANSACTION READ ONLY')
    return await work(connection)
  } catch (error) {
    throw translate(error)
  } finally {
    connection.destroy()
  }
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
  onRow: (values: (string | null)[]) => boolean | void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    let stopped = false
    const query = connection.query({
      sql,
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
        if (onRow(row as (string | null)[]) === false) {
          stopped = true
          resolve()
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
  const problem = sqlProblem(sql)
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
      columns: builders.filter((_, i) => keep[i]).map((b) => b.finish()),
      rows,
    }
  })
}

/** A first look at an answer, for the SQL Lab and the dataset wizard. */
export async function sampleSource(
  access: SourceAccess,
  sql: string,
  limit: number,
): Promise<SqlResult> {
  const problem = sqlProblem(sql)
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
      columns: fields.map((f) => ({ name: f.name, type: fieldType(f) })),
      rows,
      row_count: rows.length,
      truncated,
      duration_ms: Math.round(performance.now() - started),
    }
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
