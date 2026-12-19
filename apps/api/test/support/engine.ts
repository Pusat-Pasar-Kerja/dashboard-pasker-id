import {
  parseFormula,
  querySchema,
  type ChartQueryInput,
  type FieldType,
  type QueryResult,
} from '@dashboard/shared'
import { convert, TextBuilder } from '../../src/engine/build.js'
import { runQuery } from '../../src/engine/query.js'
import type { EngineData, EngineField } from '../../src/engine/select.js'
import { makeTable, type Column, type Table } from '../../src/engine/table.js'

/** Small made-up tables for tests of the engine. Fields are numbered '1', '2', … in order. */
export type Source = Record<string, [(string | null)[], FieldType]>

export const textColumn = (values: (string | null)[]): Column => {
  const builder = new TextBuilder()
  for (const v of values) builder.push(v)
  return builder.finish()
}

export function build(source: Source): { table: Table; fields: Map<string, EngineField> } {
  const columns = new Map<string, Column>()
  const fields = new Map<string, EngineField>()
  let rows = 0
  Object.entries(source).forEach(([key, [values, type]], i) => {
    columns.set(key, convert(textColumn(values), type).column)
    rows = values.length
    const id = String(i + 1)
    fields.set(id, { id, key, label: key, label_en: null, type, format: {}, formula: null })
  })
  return { table: makeTable(rows, columns), fields }
}

export const STAMP = { as_of: '2026-03-31', refreshed_at: null }

export const dataOf = (source: Source, people: EngineData['people'] = null): EngineData => ({
  ...build(source),
  people,
  stamp: STAMP,
})

export const askOf = (on: EngineData, input: ChartQueryInput) =>
  runQuery(on, querySchema.parse(input))

export const pairs = (result: QueryResult) =>
  result.rows.map((r) => [...r.d, ...r.m] as (string | number | null)[])

/** The same data with one calculated field, number '9'. */
export function withFormula(on: EngineData, text: string): EngineData {
  const parsed = parseFormula(text, (key) => {
    const field = [...on.fields.values()].find((f) => f.key === key)
    if (!field) return null
    const type =
      field.type === 'INTEGER' || field.type === 'DECIMAL'
        ? ('number' as const)
        : field.type === 'DATE'
          ? ('date' as const)
          : ('text' as const)
    return { id: field.id, type }
  })
  if (!parsed.ok) throw new Error(`${parsed.error} at ${parsed.at}`)
  const fields = new Map(on.fields)
  fields.set('9', {
    id: '9',
    key: 'hitung',
    label: 'Hitung',
    label_en: null,
    type: parsed.type === 'number' ? 'DECIMAL' : 'TEXT',
    format: {},
    formula: { node: parsed.node, aggregate: parsed.aggregate },
  })
  return { ...on, fields }
}
