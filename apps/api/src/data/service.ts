import {
  EMPTY_STAMP,
  parseFormula,
  type ChartQuery,
  type Classification,
  type DatasetSource,
  type DataStamp,
  type FieldRole,
  type FieldType,
  type Aggregation,
  type NumberFormat,
  type PrepStep,
  type QueryFilter,
  type QueryResult,
  type RowAccess,
} from '@dashboard/shared'
import type { Pool } from 'mysql2/promise'
import { iso, isoDate, parseJson, select, selectOne, type Db } from '../db/tx.js'
import type { FormulaNode } from '@dashboard/shared'
import { membersOf } from '../engine/members.js'
import { runQuery } from '../engine/query.js'
import { QueryProblem, type EngineData, type EngineField } from '../engine/select.js'
import type { TableStore } from '../engine/store.js'
import { gather, type Column, type Table } from '../engine/table.js'

export interface FieldMeta extends EngineField {
  dataset_id: string
  description: string | null
  description_en: string | null
  role: FieldRole
  aggregation: Aggregation | 'NONE'
  formula_text: string | null
  is_hidden: boolean
}

export interface RelationMeta {
  id: string
  left_dataset_id: string
  right_dataset_id: string
  left_key: string
  right_key: string
}

export interface DatasetMeta {
  id: string
  workspace_id: string
  connection_id: string
  name: string
  name_en: string | null
  source_kind: 'FILE' | 'TABLE' | 'SQL'
  source: DatasetSource
  source_file_id: string | null
  prep_steps: PrepStep[]
  source_label: string
  source_label_en: string | null
  classification: Classification
  is_people: boolean
  people_field_key: string | null
  min_cell_size: number
  row_access: RowAccess
  mask_order: string[]
  drop_alert_percent: number
  deleted: boolean
  fields: Map<string, FieldMeta>
  /** Lookups: this dataset on the left, another one with a unique key on the right. */
  relations: RelationMeta[]
  snapshot: { id: string; path: string; stamp: DataStamp; rows: number } | null
}

interface DatasetRow {
  id: string
  workspace_id: string
  connection_id: string
  name: string
  name_en: string | null
  source_kind: 'FILE' | 'TABLE' | 'SQL'
  source_json: unknown
  source_file_id: string | null
  prep_steps_json: unknown
  source_label: string
  source_label_en: string | null
  classification_code: Classification
  is_people: number
  people_field_key: string | null
  min_cell_size: number
  row_access_code: RowAccess
  mask_order_json: unknown
  drop_alert_percent: number
  deleted_at: Date | null
  snapshot_id: string | null
  file_path: string | null
  data_as_of: Date | string | null
  finished_at: Date | null
  row_count: string | null
}

interface FieldRow {
  id: string
  field_key: string
  label: string
  label_en: string | null
  description: string | null
  description_en: string | null
  field_role: FieldRole
  data_type: FieldType
  default_aggregation: Aggregation | 'NONE'
  formula: string | null
  format_json: unknown
  is_hidden: number
}

export const formulaType = (type: FieldType): 'number' | 'text' | 'date' | 'bool' =>
  type === 'INTEGER' || type === 'DECIMAL'
    ? 'number'
    : type === 'DATE' || type === 'DATETIME'
      ? 'date'
      : type === 'BOOLEAN'
        ? 'bool'
        : 'text'

/** Formulas may use columns and other formulas, as long as they never come back to themselves. */
export function compileFormulas(fields: FieldRow[]): Map<string, EngineField['formula']> {
  const byKey = new Map(fields.map((f) => [f.field_key, f]))
  const done = new Map<string, EngineField['formula']>()
  const busy = new Set<string>()
  const compile = (field: FieldRow): EngineField['formula'] => {
    if (!field.formula) return null
    const known = done.get(String(field.id))
    if (known !== undefined) return known
    if (busy.has(field.field_key)) return null
    busy.add(field.field_key)
    const parsed = parseFormula(field.formula, (key) => {
      const other = byKey.get(key)
      if (!other) return null
      const formula = compile(other)
      // A formula of totals cannot be totalled again, and a broken one cannot be used.
      if (other.formula && (!formula || formula.aggregate)) return null
      return { id: String(other.id), type: formulaType(other.data_type) }
    })
    busy.delete(field.field_key)
    const result: { node: FormulaNode; aggregate: boolean } | null = parsed.ok
      ? { node: parsed.node, aggregate: parsed.aggregate }
      : null
    done.set(String(field.id), result)
    return result
  }
  for (const field of fields) compile(field)
  return done
}

/** Datasets as the engine needs them, and every answer a chart gets. */
export class DataService {
  private readonly metas = new Map<string, Promise<DatasetMeta | null>>()
  private generation = 0

  constructor(
    readonly pool: Pool,
    readonly store: TableStore,
  ) {}

  /** Call after every change to a dataset, its fields, relations or snapshots. */
  invalidate(datasetId?: string): void {
    this.generation += 1
    if (datasetId) this.metas.delete(datasetId)
    else this.metas.clear()
  }

  meta(id: string): Promise<DatasetMeta | null> {
    const known = this.metas.get(id)
    if (known) return known
    const load = loadMeta(this.pool, id)
    this.metas.set(id, load)
    load.catch(() => this.metas.delete(id))
    return load
  }

  /** The engine's view of one dataset, with the related columns a question needs. */
  async engine(meta: DatasetMeta, fieldIds: Iterable<string>): Promise<EngineData | null> {
    if (!meta.snapshot) return null
    const table = await this.store.table(meta.snapshot.path)
    const fields = new Map<string, EngineField>(meta.fields)
    const borrowed = new Map<string, Column>()
    for (const id of fieldIds) {
      if (fields.has(id)) continue
      const found = await this.relatedField(meta, table, id)
      if (!found) throw new QueryProblem('UNKNOWN_FIELD', id)
      fields.set(id, found.field)
      borrowed.set(id, found.column)
    }
    return {
      table,
      fields,
      related: (id) => borrowed.get(id) ?? null,
      people: meta.is_people
        ? { column: meta.people_field_key, min: Math.max(10, meta.min_cell_size) }
        : meta.min_cell_size > 1
          ? { column: meta.people_field_key, min: meta.min_cell_size }
          : null,
      stamp: meta.snapshot.stamp,
    }
  }

  private async relatedField(
    meta: DatasetMeta,
    table: Table,
    fieldId: string,
  ): Promise<{ field: EngineField; column: Column } | null> {
    for (const relation of meta.relations) {
      const right = await this.meta(relation.right_dataset_id)
      const field = right?.fields.get(fieldId)
      // Data about people is never looked up from another dataset.
      if (!right?.snapshot || !field || right.deleted || right.is_people || field.formula) continue
      const other = await this.store.table(right.snapshot.path)
      const left = table.columns.get(relation.left_key)
      const key = other.columns.get(relation.right_key)
      const source = other.columns.get(field.key)
      if (!left || !key || !source) continue
      const name = `lookup:${relation.id}:${right.snapshot.id}`
      let index = table.cache.get(name) as Int32Array | undefined
      if (!index) {
        index = lookupIndex(left, key)
        table.cache.set(name, index)
      }
      const cacheName = `${name}:${field.key}`
      let column = table.cache.get(cacheName) as Column | undefined
      if (!column) {
        column = gather(source, index)
        table.cache.set(cacheName, column)
      }
      return { field, column }
    }
    return null
  }

  /** Rows one person may see of this dataset, as extra filters. */
  async rulesFor(datasetId: string, userId: string | null): Promise<QueryFilter[]> {
    if (!userId) return []
    const rows = await select<{
      field_id: string
      operator_code: 'IN' | 'NOT_IN'
      values_json: unknown
    }>(
      this.pool,
      `SELECT field_id, operator_code, values_json FROM dataset_access_rules
        WHERE dataset_id = ? AND user_id = ?`,
      [datasetId, userId],
    )
    return rows.map((row) => ({
      field: String(row.field_id),
      op: row.operator_code,
      values: parseJson<(string | null)[]>(row.values_json) ?? [],
    }))
  }

  /** Answer one chart. null = the dataset has no figures yet. */
  async answer(
    datasetId: string,
    query: ChartQuery,
    rules: QueryFilter[] = [],
  ): Promise<QueryResult | null> {
    const meta = await this.meta(datasetId)
    if (!meta || meta.deleted) throw new QueryProblem('UNKNOWN_FIELD', datasetId)
    if (!meta.snapshot) return null
    const full: ChartQuery = rules.length
      ? { ...query, filters: [...query.filters, ...rules] }
      : query
    const key = `${this.generation}|${meta.snapshot.id}|${JSON.stringify(full)}`
    return this.store.answer(key, async () => {
      const data = await this.engine(meta, usedFields(full))
      if (!data) return null
      return runQuery(data, full)
    })
  }

  stampOf = async (datasetId: string): Promise<DataStamp> =>
    (await this.meta(datasetId))?.snapshot?.stamp ?? EMPTY_STAMP
}

/** For every left row the first right row with the same key; -1 = none. */
function lookupIndex(left: Column, right: Column): Int32Array {
  const rightMembers = membersOf(right, null)
  const firstRow = new Map<string, number>()
  for (let row = 0; row < rightMembers.codes.length; row += 1) {
    const key = rightMembers.keys[rightMembers.codes[row] as number]
    if (key !== null && key !== undefined && !firstRow.has(key)) firstRow.set(key, row)
  }
  const leftMembers = membersOf(left, null)
  const target = leftMembers.keys.map((key) => (key === null ? -1 : (firstRow.get(key) ?? -1)))
  const index = new Int32Array(leftMembers.codes.length)
  for (let row = 0; row < index.length; row += 1) {
    index[row] = target[leftMembers.codes[row] as number] as number
  }
  return index
}

/** Every field a question mentions. */
export function usedFields(query: ChartQuery): Set<string> {
  const out = new Set<string>()
  for (const dim of query.dims) out.add(dim.field)
  if (query.series) out.add(query.series.field)
  for (const measure of query.measures) if (measure.field) out.add(measure.field)
  for (const filter of query.filters) out.add(filter.field)
  return out
}

const toSource = (value: unknown): DatasetSource =>
  parseJson<DatasetSource>(value) ?? { kind: 'FILE' }

export async function loadMeta(db: Db, id: string): Promise<DatasetMeta | null> {
  const row = await selectOne<DatasetRow>(
    db,
    `SELECT d.id, d.workspace_id, d.connection_id, d.name, d.name_en, d.source_kind, d.source_json,
            d.source_file_id, d.prep_steps_json, d.source_label, d.source_label_en,
            d.classification_code, d.is_people, d.people_field_key, d.min_cell_size,
            d.row_access_code, d.mask_order_json, d.drop_alert_percent, d.deleted_at,
            s.id AS snapshot_id, s.file_path, s.data_as_of, s.finished_at, s.row_count
       FROM datasets d
       LEFT JOIN dataset_snapshots s ON s.current_dataset_id = d.id
      WHERE d.id = ?`,
    [id],
  )
  if (!row) return null
  const [fieldRows, relationRows] = [
    await select<FieldRow>(
      db,
      `SELECT id, field_key, label, label_en, description, description_en, field_role, data_type,
              default_aggregation, formula, format_json, is_hidden
         FROM dataset_fields WHERE dataset_id = ? ORDER BY sort_order, id`,
      [id],
    ),
    await select<{
      id: string
      left_dataset_id: string
      right_dataset_id: string
      keys_json: unknown
    }>(
      db,
      `SELECT id, left_dataset_id, right_dataset_id, keys_json FROM dataset_relations
        WHERE left_dataset_id = ? ORDER BY id`,
      [id],
    ),
  ]
  const formulas = compileFormulas(fieldRows)
  const fields = new Map<string, FieldMeta>()
  for (const f of fieldRows) {
    const fieldId = String(f.id)
    fields.set(fieldId, {
      id: fieldId,
      dataset_id: String(row.id),
      key: f.field_key,
      label: f.label,
      label_en: f.label_en,
      description: f.description,
      description_en: f.description_en,
      type: f.data_type,
      role: f.field_role,
      aggregation: f.default_aggregation,
      format: parseJson<NumberFormat>(f.format_json) ?? {},
      formula: formulas.get(fieldId) ?? null,
      formula_text: f.formula,
      is_hidden: Number(f.is_hidden) === 1,
    })
  }
  const relations = relationRows.flatMap((r): RelationMeta[] => {
    const keys = parseJson<{ left: string; right: string }[]>(r.keys_json)?.[0]
    return keys
      ? [
          {
            id: String(r.id),
            left_dataset_id: String(r.left_dataset_id),
            right_dataset_id: String(r.right_dataset_id),
            left_key: keys.left,
            right_key: keys.right,
          },
        ]
      : []
  })
  return {
    id: String(row.id),
    workspace_id: String(row.workspace_id),
    connection_id: String(row.connection_id),
    name: row.name,
    name_en: row.name_en,
    source_kind: row.source_kind,
    source: toSource(row.source_json),
    source_file_id: row.source_file_id === null ? null : String(row.source_file_id),
    prep_steps: parseJson<PrepStep[]>(row.prep_steps_json) ?? [],
    source_label: row.source_label,
    source_label_en: row.source_label_en,
    classification: row.classification_code,
    is_people: Number(row.is_people) === 1,
    people_field_key: row.people_field_key,
    min_cell_size: Number(row.min_cell_size),
    row_access: row.row_access_code,
    mask_order: parseJson<string[]>(row.mask_order_json) ?? [],
    drop_alert_percent: Number(row.drop_alert_percent),
    deleted: row.deleted_at !== null,
    fields,
    relations,
    snapshot:
      row.snapshot_id && row.file_path
        ? {
            id: String(row.snapshot_id),
            path: row.file_path,
            rows: Number(row.row_count ?? 0),
            stamp: { as_of: isoDate(row.data_as_of), refreshed_at: iso(row.finished_at) },
          }
        : null,
  }
}
