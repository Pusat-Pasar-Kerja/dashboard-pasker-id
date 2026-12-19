import type {
  DataStamp,
  DateGrain,
  FieldType,
  FormulaNode,
  NumberFormat,
  QueryFilter,
} from '@dashboard/shared'
import { rowColumn } from './evaluate.js'
import { membersOf, type Members } from './members.js'
import { dayNumber, NO_DAY, type Column, type Table } from './table.js'

export interface EngineField {
  id: string
  /** Column in the snapshot. */
  key: string
  label: string
  label_en: string | null
  type: FieldType
  format: NumberFormat
  /** Checked formula of a calculated field; it only reads plain columns. */
  formula: { node: FormulaNode; aggregate: boolean } | null
  /** Looked up in another dataset and lined up with this table's rows; `name` is its identity. */
  borrowed?: { name: string; column: Column }
}

/** Everything one question needs besides the question itself. */
export interface EngineData {
  table: Table
  fields: Map<string, EngineField>
  /** Set for data about people: groups below `min` are hidden, visitors get rounded figures. */
  people: { column: string | null; min: number; rounded?: boolean } | null
  stamp: DataStamp
}

export class QueryProblem extends Error {
  constructor(
    readonly code: 'UNKNOWN_FIELD' | 'NOT_A_NUMBER' | 'NOT_A_DATE' | 'AGGREGATE_AS_DIMENSION',
    readonly field: string,
  ) {
    super(code)
  }
}

/** Work out something about a table once and keep it as long as the table itself. */
export function cached<T>(table: Table, key: string, make: () => T): T {
  if (table.cache.has(key)) return table.cache.get(key) as T
  const value = make()
  table.cache.set(key, value)
  return value
}

export function fieldOf(data: EngineData, id: string): EngineField {
  const field = data.fields.get(id)
  if (!field) throw new QueryProblem('UNKNOWN_FIELD', id)
  return field
}

/**
 * Says what a field contains, not just which field it is: what is remembered about it stays
 * right when a formula or a looked-up dataset changes.
 */
export function nameOf(data: EngineData, id: string): string {
  const field = fieldOf(data, id)
  if (field.formula) return `formula:${JSON.stringify(field.formula.node)}`
  return field.borrowed?.name ?? `column:${field.key}`
}

export function columnFor(data: EngineData, id: string): Column {
  const field = fieldOf(data, id)
  if (field.formula) {
    if (field.formula.aggregate) throw new QueryProblem('AGGREGATE_AS_DIMENSION', id)
    const { node } = field.formula
    return cached(data.table, nameOf(data, id), () =>
      rowColumn(node, data.table.rows, (inner) => columnFor(data, inner)),
    )
  }
  const column = field.borrowed?.column ?? data.table.columns.get(field.key)
  if (!column) throw new QueryProblem('UNKNOWN_FIELD', id)
  return column
}

export function membersFor(data: EngineData, dim: { field: string; grain?: DateGrain }): Members {
  const column = columnFor(data, dim.field)
  if (dim.grain && column.kind !== 'date') throw new QueryProblem('NOT_A_DATE', dim.field)
  return cached(data.table, `members:${dim.grain ?? ''}:${nameOf(data, dim.field)}`, () =>
    membersOf(column, dim.grain ?? null),
  )
}

export function numbersFor(data: EngineData, id: string): Float64Array {
  const column = columnFor(data, id)
  if (column.kind !== 'number') throw new QueryProblem('NOT_A_NUMBER', id)
  return column.values
}

// ---------------------------------------------------------------------------- filters

const dayOf = (value: string | number): number => {
  const match = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?/.exec(String(value))
  return match ? dayNumber(Number(match[1]), Number(match[2] ?? 1), Number(match[3] ?? 1)) : NO_DAY
}

/** The last day a bound covers: "2026-03" means up to 31 March. */
const lastDayOf = (value: string | number): number => {
  const text = String(value)
  if (/^\d{4}$/.test(text)) return dayNumber(Number(text) + 1, 1, 1) - 1
  if (/^\d{4}-\d{2}$/.test(text)) {
    return dayNumber(Number(text.slice(0, 4)), Number(text.slice(5)) + 1, 1) - 1
  }
  return dayOf(value)
}

function keepByCode(members: Members, keep: Uint8Array, test: (code: number) => boolean) {
  const allowed = new Uint8Array(members.keys.length)
  for (let code = 0; code < allowed.length; code += 1) allowed[code] = test(code) ? 1 : 0
  const { codes } = members
  for (let i = 0; i < keep.length; i += 1) {
    if (keep[i] && !allowed[codes[i] as number]) keep[i] = 0
  }
}

const compareText = new Intl.Collator('id', { numeric: true }).compare

function applyRange(data: EngineData, filter: QueryFilter, keep: Uint8Array): void {
  const column = columnFor(data, filter.field)
  const low = filter.op === 'LTE' ? undefined : filter.from
  const high = filter.op === 'GTE' ? undefined : filter.to
  if (column.kind === 'date') {
    const a = low === undefined ? -Infinity : dayOf(low)
    const b = high === undefined ? Infinity : lastDayOf(high)
    const { days } = column
    for (let i = 0; i < keep.length; i += 1) {
      const day = days[i] as number
      if (keep[i] && (day === NO_DAY || day < a || day > b)) keep[i] = 0
    }
    return
  }
  if (column.kind === 'number') {
    const a = low === undefined ? -Infinity : Number(low)
    const b = high === undefined ? Infinity : Number(high)
    const { values } = column
    for (let i = 0; i < keep.length; i += 1) {
      const v = values[i] as number
      if (keep[i] && !(v >= a && v <= b)) keep[i] = 0
    }
    return
  }
  const list = membersFor(data, filter)
  keepByCode(list, keep, (code) => {
    const key = list.keys[code]
    if (key === null || key === undefined) return false
    return (
      (low === undefined || compareText(key, String(low)) >= 0) &&
      (high === undefined || compareText(key, String(high)) <= 0)
    )
  })
}

export function applyFilter(data: EngineData, filter: QueryFilter, keep: Uint8Array): void {
  switch (filter.op) {
    case 'IN':
    case 'NOT_IN': {
      const wanted = new Set(filter.values ?? [])
      const list = membersFor(data, filter)
      const include = filter.op === 'IN'
      keepByCode(list, keep, (code) => wanted.has(list.keys[code] as string | null) === include)
      return
    }
    case 'CONTAINS': {
      const wanted = (filter.values ?? []).map((v) => (v ?? '').toLowerCase())
      const list = membersFor(data, filter)
      keepByCode(list, keep, (code) => {
        const key = list.keys[code]?.toLowerCase()
        return key !== undefined && wanted.some((w) => key.includes(w))
      })
      return
    }
    case 'IS_NULL':
    case 'NOT_NULL': {
      const empty = filter.op === 'IS_NULL'
      keepByCode(membersFor(data, filter), keep, (code) => (code === 0) === empty)
      return
    }
    case 'LAST': {
      const list = membersFor(data, filter)
      // The newest periods that really have rows under the other filters.
      const present = new Uint8Array(list.keys.length)
      for (let i = 0; i < keep.length; i += 1) if (keep[i]) present[list.codes[i] as number] = 1
      const newest = new Set(
        [...present.keys()]
          .filter((code) => code > 0 && present[code])
          .sort((a, b) => (list.rank[b] as number) - (list.rank[a] as number))
          .slice(0, filter.count ?? 1),
      )
      keepByCode(list, keep, (code) => newest.has(code))
      return
    }
    default:
      applyRange(data, filter, keep)
  }
}

/** Row numbers that pass every filter. "LAST" looks at what the other filters left over. */
export function selectRows(data: EngineData, filters: QueryFilter[]): Uint32Array {
  const keep = new Uint8Array(data.table.rows).fill(1)
  for (const filter of filters) if (filter.op !== 'LAST') applyFilter(data, filter, keep)
  for (const filter of filters) if (filter.op === 'LAST') applyFilter(data, filter, keep)
  let count = 0
  for (const k of keep) count += k
  const rows = new Uint32Array(count)
  let n = 0
  for (let i = 0; i < keep.length; i += 1) {
    if (!keep[i]) continue
    rows[n] = i
    n += 1
  }
  return rows
}
