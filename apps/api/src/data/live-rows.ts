import {
  fieldKey,
  fieldLabel,
  type DateGrain,
  type FieldType,
  type LiveRows,
  type PrepStep,
  type QueryFilter,
  UNREADABLE_SQL_TYPE,
} from '@dashboard/shared'
import { convert, privacyOfName } from '../engine/build.js'
import { makeTable, type Table } from '../engine/table.js'
import { streamQuery, type SourceAccess } from './mariadb.js'
import { DataProblem, ValueBuilder } from './raw.js'
import type { DatasetMeta } from './service.js'

/** One column of a source table, as a detail table shows it. */
export interface LiveColumn {
  /** Name in the source table. */
  name: string
  /** The key a dataset would give it, to line up with the filters of a page. */
  key: string
  label: string
  type: FieldType
  /** Stands in for a field id in filters and on the screen. */
  id: string
  /** A name or a NIK: hidden until somebody with level 2 opens it. */
  identity: boolean
  /** The collation of a text column, when it is one the connection can name. */
  collation?: string
}

/** Collations of the character set this website talks to a source in. */
const OWN_SET_COLLATION = /^utf8mb4_[a-z0-9_]+$/i

/** Ids of source columns start far above any id the database hands out. */
const BASE = 90_000_000_000_000_000_000n
export const liveId = (index: number): string => String(BASE + BigInt(index))
export function liveIndex(id: string): number {
  if (id.length !== 20 || !id.startsWith('9')) return -1
  const n = BigInt(id) - BASE
  return n >= 0n && n < 100_000n ? Number(n) : -1
}

const quote = (name: string) => `\`${name.replace(/`/g, '``')}\``

function typeOf(sqlType: string): FieldType | null {
  const t = sqlType.toLowerCase()
  if (UNREADABLE_SQL_TYPE.test(t)) return null
  if (/^(tinyint|smallint|mediumint|int|integer|bigint|year)\b/.test(t)) return 'INTEGER'
  if (/^(decimal|numeric|float|double|real|dec|fixed)\b/.test(t)) return 'DECIMAL'
  if (/^date\b/.test(t)) return 'DATE'
  if (/^(datetime|timestamp)\b/.test(t)) return 'DATETIME'
  return 'TEXT'
}

/** Words that never count as a value, the same as when a file is read. */
const NOTHING = ['', '-', '–', '—', 'n/a', 'null']

/** A row filter in SQL, with its values apart from the text. */
export interface LiveWhere {
  sql: string
  values: unknown[]
  /** Labels of filters this table cannot follow. */
  ignored: string[]
}

interface Part {
  sql: string
  values: unknown[]
}

type Row = (string | number | null)[]

/** A column the rows are put in order by, other than the key column. */
export interface LiveOrder {
  column: LiveColumn
  dir: 'ASC' | 'DESC'
}

const MINUTE = 60_000
/**
 * Rows read at once in another order than the key's. Without an index that order reads the
 * whole table (seconds on a million rows), so one reading serves the next pages too.
 */
const WINDOW = 50
/** Windows kept at most: a few megabytes of the latest pages. */
const MOST_WINDOWS = 60

/**
 * Detail rows read straight from a source table, for tables too large to hold in memory. The
 * answers that are slow to make (how many rows, the groups for masking) are kept a while.
 */
export class LiveRowsReader {
  private readonly known = new Map<string, { at: number; columns: LiveColumn[] }>()
  private readonly counts = new Map<string, { at: number; count: number }>()
  private readonly grouped = new Map<string, { at: number; table: Promise<Table> }>()
  private readonly windows = new Map<string, { at: number; rows: Promise<Row[]> }>()

  constructor(private readonly now: () => number = Date.now) {}

  /** The columns of the table, in the order of the table. */
  async columns(access: SourceAccess, live: LiveRows, aboutPeople: boolean): Promise<LiveColumn[]> {
    const name = `${access.config.host}:${access.config.port}/${access.config.database}/${live.table}`
    const kept = this.known.get(name)
    if (kept && this.now() - kept.at < 10 * MINUTE) return kept.columns
    const found: { name: string; type: string; collation: string | null }[] = []
    await streamQuery(
      access,
      `SELECT column_name, column_type, collation_name FROM information_schema.columns
        WHERE table_schema = DATABASE() AND table_name = ? ORDER BY ordinal_position`,
      [live.table],
      30,
      (row) => {
        found.push({
          name: String(row[0]),
          type: String(row[1]),
          collation: row[2] === null ? null : String(row[2]),
        })
      },
    )
    if (found.length === 0) throw new DataProblem('LIVE_TABLE_GONE', live.table)
    const marked = new Set(live.identity.map((n) => n.toLowerCase()))
    const taken = new Set<string>()
    const columns: LiveColumn[] = []
    found.forEach((column, index) => {
      const type = typeOf(column.type)
      if (!type) return
      const key = fieldKey(column.name, taken)
      columns.push({
        name: column.name,
        key,
        label: fieldLabel(column.name),
        type,
        id: liveId(index),
        // Marked by the administrator, or a column whose name only ever holds such things.
        identity:
          marked.has(column.name.toLowerCase()) || privacyOfName(key, aboutPeople) === 'PERSONAL',
        ...(type === 'TEXT' &&
          column.collation &&
          OWN_SET_COLLATION.test(column.collation) && { collation: column.collation }),
      })
    })
    if (!columns.some((c) => c.name.toLowerCase() === live.key.toLowerCase())) {
      throw new DataProblem('LIVE_KEY_GONE', live.key)
    }
    this.known.set(name, { at: this.now(), columns })
    return columns
  }

  /** How many rows a filter leaves; counting millions of rows takes seconds, so it is kept. */
  async count(access: SourceAccess, live: LiveRows, where: LiveWhere): Promise<number> {
    const name = JSON.stringify([access.config.database, live.table, where.sql, where.values])
    const kept = this.counts.get(name)
    if (kept && this.now() - kept.at < 10 * MINUTE) return kept.count
    let count = 0
    await streamQuery(
      access,
      `SELECT COUNT(*) FROM ${quote(live.table)}${where.sql ? ` WHERE ${where.sql}` : ''}`,
      where.values,
      Math.max(120, access.config.timeout_seconds),
      (row) => {
        count = Number(row[0] ?? 0)
      },
    )
    remember(this.counts, name, { at: this.now(), count })
    return count
  }

  /**
   * Rows from `offset` on, in the order of the key column, or of another column when the table
   * has its own order. Those orders are read in windows that are kept a while, and visitors who
   * ask at the same moment share one reading.
   */
  async page(
    access: SourceAccess,
    live: LiveRows,
    select: LiveColumn[],
    where: LiveWhere,
    at: { offset: number; count: number },
    order: LiveOrder | null = null,
  ): Promise<Row[]> {
    if (!order) {
      return this.read(access, live, select, where, `ORDER BY ${quote(live.key)}`, at, 60)
    }
    const first = Math.floor(at.offset / WINDOW) * WINDOW
    const rows: Row[] = []
    for (let start = first; start < at.offset + at.count; start += WINDOW) {
      const part = await this.window(access, live, select, where, order, start)
      rows.push(...part)
      if (part.length < WINDOW) break
    }
    return rows.slice(at.offset - first, at.offset - first + at.count)
  }

  private window(
    access: SourceAccess,
    live: LiveRows,
    select: LiveColumn[],
    where: LiveWhere,
    order: LiveOrder,
    start: number,
  ): Promise<Row[]> {
    const name = JSON.stringify([
      access.config.database,
      live.table,
      select.map((c) => c.name),
      where.sql,
      where.values,
      order.column.name,
      order.dir,
      start,
    ])
    const kept = this.windows.get(name)
    if (kept && this.now() - kept.at < 10 * MINUTE) return kept.rows
    const by = quote(order.column.name)
    const key = quote(live.key)
    // Empty values come last both ways, as when a copy of the data is sorted.
    const sql =
      order.dir === 'DESC'
        ? `ORDER BY ${by} DESC, ${key} DESC`
        : `ORDER BY ${by} IS NULL, ${by}, ${key}`
    const rows = this.read(access, live, select, where, sql, { offset: start, count: WINDOW }, 120)
    // A failed question is not kept: the next visitor asks again.
    rows.catch(() => this.windows.delete(name))
    remember(this.windows, name, { at: this.now(), rows }, MOST_WINDOWS)
    return rows
  }

  private async read(
    access: SourceAccess,
    live: LiveRows,
    select: LiveColumn[],
    where: LiveWhere,
    order: string,
    at: { offset: number; count: number },
    seconds: number,
  ): Promise<Row[]> {
    const rows: Row[] = []
    await streamQuery(
      access,
      `SELECT ${select.map((c) => quote(c.name)).join(', ')} FROM ${quote(live.table)}` +
        `${where.sql ? ` WHERE ${where.sql}` : ''} ${order}` +
        ` LIMIT ${Math.floor(at.count)} OFFSET ${Math.floor(at.offset)}`,
      where.values,
      Math.max(seconds, Math.min(120, access.config.timeout_seconds)),
      (row) => {
        rows.push(row.map((value, i) => cell(value, select[i] as LiveColumn)))
      },
    )
    return rows
  }

  /**
   * The rows counted per combination of the given columns, as a small table with the count
   * in `weight`. Masking is worked out on this table, never on single rows.
   */
  groups(
    access: SourceAccess,
    live: LiveRows,
    by: LiveColumn[],
    where: LiveWhere,
    weight: string,
  ): Promise<Table> {
    const name = JSON.stringify([
      access.config.database,
      live.table,
      by.map((c) => c.name),
      where.sql,
      where.values,
    ])
    const kept = this.grouped.get(name)
    if (kept && this.now() - kept.at < 30 * MINUTE) return kept.table
    const list = by.map((c) => quote(c.name)).join(', ')
    const builders = by.map(() => new ValueBuilder())
    const counts: number[] = []
    const table = streamQuery(
      access,
      `SELECT ${list}, COUNT(*) FROM ${quote(live.table)}` +
        `${where.sql ? ` WHERE ${where.sql}` : ''} GROUP BY ${list}`,
      where.values,
      Math.max(300, access.config.timeout_seconds),
      (row) => {
        by.forEach((column, i) => builders[i]?.push(cell(row[i] ?? null, column)))
        counts.push(Number(row[by.length] ?? 0))
      },
    ).then(() => {
      const columns = new Map(
        by.map((column, i) => [
          column.key,
          convert((builders[i] as ValueBuilder).finish(), column.type).column,
        ]),
      )
      columns.set(weight, { kind: 'number', values: Float64Array.from(counts) })
      return makeTable(counts.length, columns)
    })
    // A failed question is not kept: the next visitor asks again.
    table.catch(() => this.grouped.delete(name))
    remember(this.grouped, name, { at: this.now(), table })
    return table
  }

  /** Every row of a filter, one by one, for a file. */
  stream(
    access: SourceAccess,
    live: LiveRows,
    select: LiveColumn[],
    where: LiveWhere,
    onRow: (row: (string | number | null)[]) => void | Promise<void>,
  ): Promise<void> {
    return streamQuery(
      access,
      `SELECT ${select.map((c) => quote(c.name)).join(', ')} FROM ${quote(live.table)}` +
        `${where.sql ? ` WHERE ${where.sql}` : ''} ORDER BY ${quote(live.key)}`,
      where.values,
      // A file of millions of rows takes a while to write.
      3600,
      (row) => onRow(row.map((value, i) => cell(value, select[i] as LiveColumn))),
    )
  }

  forget(): void {
    this.known.clear()
    this.counts.clear()
    this.grouped.clear()
    this.windows.clear()
  }
}

function remember<T>(map: Map<string, T>, name: string, value: T, most = 200) {
  map.set(name, value)
  // Only the latest questions are kept.
  while (map.size > most) map.delete(map.keys().next().value as string)
}

function cell(value: string | number | null, column: LiveColumn): string | number | null {
  if (value === null) return null
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  const text = value.trim()
  if (NOTHING.includes(text.toLowerCase())) return null
  if (column.type === 'DATE' || column.type === 'DATETIME') return text.slice(0, 10)
  return text.length > 5000 ? `${text.slice(0, 5000)}…` : text
}

// ---------------------------------------------------------------------------- filters

/**
 * The source values that end up as these members after the clean-up steps, or null when that
 * cannot be told. Upper and lower case need nothing: the database compares without them.
 */
export function sourceMembers(
  steps: PrepStep[],
  members: (string | null)[],
): (string | null)[] | null {
  let out = [...members]
  const same = (a: string | null, b: string) => a !== null && a.toLowerCase() === b.toLowerCase()
  const has = (value: string) => out.some((m) => same(m, value))
  // Walking back from the last step: each step says which earlier values become a member, and
  // which earlier values no longer show as themselves.
  for (const step of [...steps].reverse()) {
    if (step.step === 'TRIM' || step.step === 'CASE' || step.step === 'KEEP') continue
    if (step.step === 'REPLACE') {
      if (!step.whole) {
        if (step.find === '') continue
        return null
      }
      if (same(step.find, step.with)) continue
      const wanted = step.with.trim() === '' ? out.includes(null) : has(step.with)
      // The old text is shown as the new one, so asking for the old text finds nothing.
      out = out.filter((m) => !same(m, step.find))
      if (wanted) out.push(step.find)
    } else if (step.step === 'FILL') {
      const wanted = has(step.with)
      // Every empty value is shown filled, so asking for an empty value finds nothing.
      out = out.filter((m) => m !== null)
      if (wanted) out.push(null)
    } else {
      const wanted = has(step.into)
      const merged = step.values.filter((v) => !same(v, step.into))
      out = out.filter((m) => !merged.some((v) => same(m, v)))
      if (wanted) out.push(...merged)
    }
  }
  return out
}

/** Steps that change values, rather than only their case or spaces. */
const changesValues = (steps: PrepStep[]) =>
  steps.some((s) => s.step === 'REPLACE' || s.step === 'FILL' || s.step === 'MERGE')

/**
 * Text to compare with a column, in the column's own collation. A view may make its words under
 * another collation than this connection's, and MariaDB refuses to compare two such texts
 * ("Illegal mix of collations"). Naming the column's collation also keeps its index in use.
 */
const asColumn = (column: LiveColumn, text = '?') =>
  column.collation ? `${text} COLLATE ${column.collation}` : text

function nothing(column: LiveColumn): string {
  const name = quote(column.name)
  return column.type === 'TEXT'
    ? `(${name} IS NULL OR TRIM(${name}) IN (${NOTHING.map(() => asColumn(column)).join(', ')}))`
    : `${name} IS NULL`
}
const nothingValues = (column: LiveColumn) => (column.type === 'TEXT' ? NOTHING : [])

/** The expression of a period, written the way the engine names periods. */
function periodOf(column: LiveColumn, grain: DateGrain): string | null {
  if (column.type !== 'DATE' && column.type !== 'DATETIME') return null
  const day = column.type === 'DATE' ? quote(column.name) : `DATE(${quote(column.name)})`
  switch (grain) {
    case 'YEAR':
      return `DATE_FORMAT(${day}, '%Y')`
    case 'QUARTER':
      return `CONCAT(YEAR(${day}), '-Q', QUARTER(${day}))`
    case 'MONTH':
      return `DATE_FORMAT(${day}, '%Y-%m')`
    case 'WEEK':
      return `DATE_FORMAT(${day} - INTERVAL WEEKDAY(${day}) DAY, '%Y-%m-%d')`
    case 'DAY':
      return `DATE_FORMAT(${day}, '%Y-%m-%d')`
    case 'DAY_OF_WEEK':
      return `CAST(WEEKDAY(${day}) + 1 AS CHAR)`
    case 'MONTH_OF_YEAR':
      return `CAST(MONTH(${day}) AS CHAR)`
  }
}

const likeText = (text: string) => `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`

/** One filter as SQL, or null when this table cannot follow it. */
export function filterSql(column: LiveColumn, filter: QueryFilter, steps: PrepStep[]): Part | null {
  const name = quote(column.name)
  // Tidied spaces show as one space and no edge, so the source is compared the same way.
  const tidied = column.type === 'TEXT' && steps.some((s) => s.step === 'TRIM')
  const value = tidied
    ? `TRIM(REGEXP_REPLACE(${name}, ${asColumn(column, "'[[:space:]]+'")}, ${asColumn(column, "' '")}))`
    : column.type === 'DATETIME' && !filter.grain
      ? `DATE(${name})`
      : name
  if (filter.grain) {
    const period = periodOf(column, filter.grain)
    if (!period) return null
    if (filter.op === 'IS_NULL') return { sql: `${name} IS NULL`, values: [] }
    if (filter.op === 'NOT_NULL') return { sql: `${name} IS NOT NULL`, values: [] }
    if (filter.op !== 'IN' && filter.op !== 'NOT_IN') return null
    const members = filter.values ?? []
    const filled = members.filter((m): m is string => m !== null)
    const parts = [
      ...(filled.length ? [`${period} IN (${filled.map(() => '?').join(', ')})`] : []),
      ...(members.includes(null) ? [`${name} IS NULL`] : []),
    ]
    const sql = parts.length ? `(${parts.join(' OR ')})` : '0'
    return {
      sql: filter.op === 'IN' ? sql : `NOT COALESCE(${sql}, 0)`,
      values: filled,
    }
  }
  switch (filter.op) {
    case 'IN':
    case 'NOT_IN': {
      const members = sourceMembers(steps, filter.values ?? [])
      if (!members) return null
      const filled = [...new Set(members.filter((m): m is string => m !== null))]
      const parts: Part[] = [
        ...(filled.length
          ? [
              {
                sql: `${value} IN (${filled.map(() => asColumn(column)).join(', ')})`,
                values: filled,
              },
            ]
          : []),
        ...(members.includes(null)
          ? [{ sql: nothing(column), values: nothingValues(column) }]
          : []),
      ]
      const sql = parts.length ? `(${parts.map((p) => p.sql).join(' OR ')})` : '0'
      const values = parts.flatMap((p) => p.values)
      return { sql: filter.op === 'IN' ? sql : `NOT COALESCE(${sql}, 0)`, values }
    }
    case 'CONTAINS': {
      const text = filter.values?.[0]
      if (typeof text !== 'string' || changesValues(steps)) return null
      return { sql: `${value} LIKE ${asColumn(column)}`, values: [likeText(text)] }
    }
    case 'BETWEEN':
    case 'GTE':
    case 'LTE': {
      if (changesValues(steps) || column.type === 'TEXT') return null
      const parts: Part[] = []
      if (filter.op !== 'LTE' && filter.from !== undefined) {
        parts.push({ sql: `${value} >= ?`, values: [filter.from] })
      }
      if (filter.op !== 'GTE' && filter.to !== undefined) {
        parts.push({ sql: `${value} <= ?`, values: [filter.to] })
      }
      if (parts.length === 0) return null
      return { sql: parts.map((p) => p.sql).join(' AND '), values: parts.flatMap((p) => p.values) }
    }
    case 'IS_NULL':
    case 'NOT_NULL': {
      if (steps.some((s) => s.step === 'FILL')) return null
      const sql = nothing(column)
      return {
        sql: filter.op === 'IS_NULL' ? sql : `NOT ${sql}`,
        values: nothingValues(column),
      }
    }
    default:
      return null
  }
}

/** A filter that may never be left out, such as the rows an administrator limits somebody to. */
export class LiveRuleProblem extends Error {
  constructor(readonly field: string) {
    super('A limit on the rows cannot be applied to the source table.')
  }
}

/**
 * Everything that narrows the rows, as one SQL condition: the dataset's own steps that keep
 * rows, the limits an administrator set (never left out) and the filters of the page or the
 * table (left out with a notice when they cannot be followed).
 */
export function liveWhere(
  meta: Pick<DatasetMeta, 'fields' | 'prep_steps'>,
  columns: LiveColumn[],
  filters: QueryFilter[],
  rules: QueryFilter[],
): LiveWhere {
  const parts: Part[] = []
  const ignored: string[] = []
  const byKey = new Map(columns.map((c) => [c.key, c]))
  const stepsOf = (key: string, before = Infinity) =>
    meta.prep_steps.filter((s, i) => s.field === key && i < before)

  const target = (
    fieldId: string,
  ): { column: LiveColumn; steps: PrepStep[]; label: string } | null => {
    const index = liveIndex(fieldId)
    if (index >= 0) {
      // The table shows values after the clean-up, so a search on it goes through it too.
      const column = columns.find((c) => c.id === fieldId)
      return column ? { column, steps: stepsOf(column.key), label: column.label } : null
    }
    const field = meta.fields.get(fieldId)
    if (!field || field.formula) return null
    const column = byKey.get(field.key)
    return column ? { column, steps: stepsOf(field.key), label: field.label } : null
  }
  const labelOf = (fieldId: string) =>
    meta.fields.get(fieldId)?.label ?? columns.find((c) => c.id === fieldId)?.label ?? fieldId

  meta.prep_steps.forEach((step, i) => {
    if (step.step !== 'KEEP') return
    const column = byKey.get(step.field)
    const label = column?.label ?? fieldLabel(step.field)
    const part =
      column &&
      filterSql(
        column,
        step.op === 'NOT_EMPTY'
          ? { field: column.id, op: 'NOT_NULL' }
          : { field: column.id, op: step.op, values: step.values },
        stepsOf(step.field, i),
      )
    if (part) parts.push(part)
    else ignored.push(label)
  })
  for (const rule of rules) {
    const found = target(rule.field)
    const part = found && filterSql(found.column, rule, found.steps)
    if (!part) throw new LiveRuleProblem(labelOf(rule.field))
    parts.push(part)
  }
  for (const filter of filters) {
    const found = target(filter.field)
    const part = found && filterSql(found.column, filter, found.steps)
    if (part) parts.push(part)
    else ignored.push(labelOf(filter.field))
  }
  return {
    sql: parts.map((p) => `(${p.sql})`).join(' AND '),
    values: parts.flatMap((p) => p.values),
    ignored: [...new Set(ignored)],
  }
}
