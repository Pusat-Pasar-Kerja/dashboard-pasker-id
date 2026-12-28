import type { QueryFilter, RowsPage } from '@dashboard/shared'
import { membersOf, type Members } from './members.js'
import { cached, columnFor, selectRows, type EngineData, type EngineField } from './select.js'
import { cellValue, makeCodes, makeTable, NO_DAY, type Column, type Table } from './table.js'

/**
 * Rows about people, made safe to show: columns are blanked in the given order until every
 * row looks the same as at least `min` people. Rows that stay rarer are only counted.
 */
export interface SafeRows {
  /** For every row: how many of the ordered columns are blank; WITHHELD = not shown. */
  level: Uint8Array
  withheld: number
}

const WITHHELD = 255

/** The rows one person is limited to by an administrator; `name` tells two limits apart. */
export interface Allowed {
  name: string
  rows: Uint32Array
}

/**
 * Sameness is judged among the rows this person may see. Somebody limited to one province
 * knows the province of every row, also where it was left blank.
 */
export function makeSafe(
  table: Table,
  visible: string[],
  order: string[],
  people: { column: string | null; min: number },
  allowed: Allowed | null = null,
): SafeRows {
  const name = JSON.stringify([visible, order, people, allowed?.name ?? ''])
  return cached(table, `safe:${name}`, () => {
    const level = new Uint8Array(table.rows).fill(WITHHELD)
    const weight = people.column ? table.columns.get(people.column) : undefined
    const peopleOf = (row: number) => {
      if (weight?.kind !== 'number') return 1
      const v = weight.values[row] as number
      return Number.isNaN(v) ? 0 : v
    }
    const coded = new Map<string, Members>()
    for (const name of visible) {
      const column = table.columns.get(name)
      if (column && name !== people.column) coded.set(name, membersOf(column, null))
    }
    const blankable = order.filter((name) => coded.has(name))
    let open: number[] = allowed
      ? [...allowed.rows]
      : Array.from({ length: table.rows }, (_, i) => i)
    for (let blank = 0; blank <= blankable.length && open.length > 0; blank += 1) {
      const gone = new Set(blankable.slice(0, blank))
      const codes = [...coded].filter(([name]) => !gone.has(name)).map(([, m]) => m.codes)
      const sums = new Map<string, number>()
      const keys = open.map((row) => {
        let key = ''
        for (const c of codes) key += `${c[row]},`
        sums.set(key, (sums.get(key) ?? 0) + peopleOf(row))
        return key
      })
      const rest: number[] = []
      open.forEach((row, i) => {
        if ((sums.get(keys[i] as string) ?? 0) >= people.min) level[row] = blank
        else rest.push(row)
      })
      open = rest
    }
    return { level, withheld: open.reduce((sum, row) => sum + peopleOf(row), 0) }
  })
}

/** A column with the blanks filled in, so filters cannot find what is hidden. */
function blanked(column: Column, safe: SafeRows, at: number): Column {
  const n = safe.level.length
  const gone = (row: number) => (safe.level[row] as number) > at
  if (column.kind === 'text') {
    const codes = makeCodes(n, column.dict.length)
    for (let i = 0; i < n; i += 1) codes[i] = gone(i) ? 0 : (column.codes[i] as number)
    return { kind: 'text', codes, dict: column.dict }
  }
  if (column.kind === 'number') {
    return { kind: 'number', values: column.values.map((v, i) => (gone(i) ? NaN : v)) }
  }
  return { kind: 'date', days: column.days.map((v, i) => (gone(i) ? NO_DAY : v)) }
}

/** The table people may look at: only visible columns, with the blanks in place. */
export function safeTable(
  table: Table,
  visible: string[],
  order: string[],
  safe: SafeRows,
  allowed: Allowed | null = null,
): Table {
  const name = JSON.stringify([visible, order, allowed?.name ?? ''])
  return cached(table, `safe-table:${name}`, () => {
    const blankable = order.filter((name) => visible.includes(name) && table.columns.has(name))
    const columns = new Map<string, Column>()
    for (const name of visible) {
      const column = table.columns.get(name)
      if (!column) continue
      const at = blankable.indexOf(name)
      columns.set(name, at < 0 ? column : blanked(column, safe, at))
    }
    return makeTable(table.rows, columns)
  })
}

export interface RowsQuestion {
  filters: QueryFilter[]
  sort: { field: string; dir: 'ASC' | 'DESC' } | null
}

/** Row numbers for a detail table or a download, filtered and sorted. */
export function pickRows(
  data: EngineData,
  question: RowsQuestion,
  safe: SafeRows | null,
): Uint32Array {
  let rows = selectRows(data, question.filters)
  if (safe) rows = rows.filter((row) => safe.level[row] !== WITHHELD)
  if (!question.sort) return rows
  const { codes, rank } = membersOf(columnFor(data, question.sort.field), null)
  const sign = question.sort.dir === 'DESC' ? -1 : 1
  const place = (row: number) => {
    const code = codes[row] as number
    return code === 0 ? Infinity : (rank[code] as number) * sign
  }
  return rows.sort((a, b) => {
    const [x, y] = [place(a), place(b)]
    return x === y ? a - b : x < y ? -1 : 1
  })
}

/** A page as the engine makes it; who looks and how is added by the caller. */
export type PlainRowsPage = Omit<
  RowsPage,
  'level' | 'hidden_identity' | 'revealed' | 'sortable' | 'ignored' | 'people'
>

export function rowsPage(
  data: EngineData,
  fields: EngineField[],
  question: RowsQuestion & { page: number; pageSize: number; limit?: number | undefined },
  safe: SafeRows | null,
): PlainRowsPage {
  const rows = pickRows(data, question, safe)
  const columns = fields.map((field) => columnFor(data, field.id))
  const start = (question.page - 1) * question.pageSize
  // A visitor reads only so far from the top; the total still counts every row.
  const end = Math.max(start, Math.min(start + question.pageSize, question.limit ?? Infinity))
  return {
    columns: fields.map((f) => ({
      id: f.id,
      label: f.label,
      label_en: f.label_en,
      type: f.type,
      format: f.format,
    })),
    rows: Array.from(rows.subarray(start, end), (row) =>
      columns.map((column) => cellValue(column, row)),
    ),
    total: rows.length,
    page: question.page,
    page_size: question.pageSize,
    withheld: safe?.withheld ?? 0,
    masked: safe !== null,
    stamp: data.stamp,
  }
}
