import {
  EMPTY_STAMP,
  parseFormula,
  type BundleField,
  type ChartQuery,
  type Classification,
  type DatasetSource,
  type DataStamp,
  type FieldRole,
  type FieldType,
  type Aggregation,
  type FormulaNode,
  type NumberFormat,
  type PeopleRule,
  type PrepStep,
  type QueryDim,
  type QueryFilter,
  type QueryResult,
  type RowAccess,
} from '@dashboard/shared'
import type { Pool } from 'mysql2/promise'
import { iso, isoDate, parseJson, select, selectOne, type Db } from '../db/tx.js'
import { membersOf } from '../engine/members.js'
import { offeredMembers, runQuery } from '../engine/query.js'
import { cached, QueryProblem, type EngineData, type EngineField } from '../engine/select.js'
import type { TableStore } from '../engine/store.js'
import { gather, type Column, type Table } from '../engine/table.js'
import { sha256Hex } from '../lib/crypto.js'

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

interface FormulaRow {
  id: string
  field_key: string
  data_type: FieldType
  formula: string | null
}

interface FieldRow extends FormulaRow {
  label: string
  label_en: string | null
  description: string | null
  description_en: string | null
  field_role: FieldRole
  default_aggregation: Aggregation | 'NONE'
  format_json: unknown
  is_hidden: number
}

/** Who is asking, and about which version of the fields. */
export interface AskOptions {
  /** Rows this person may see. */
  rules?: QueryFilter[]
  /** Somebody without an account: figures about people are rounded. */
  visitor?: boolean
  /** Names, formats and formulas of a saved version; later edits of a field do not reach it. */
  version?: Record<string, BundleField>
  /** Limits the work one visitor may cause. Answers that are already known cost nothing. */
  meter?: Meter
}

export interface Meter {
  /** Throws when the time is used up. */
  check: () => void
  spend: (milliseconds: number) => void
}

export const formulaType = (type: FieldType): 'number' | 'text' | 'date' | 'bool' =>
  type === 'INTEGER' || type === 'DECIMAL'
    ? 'number'
    : type === 'DATE' || type === 'DATETIME'
      ? 'date'
      : type === 'BOOLEAN'
        ? 'bool'
        : 'text'

/** Parts a formula may have once the formulas inside it are written out. */
const MAX_PARTS = 5000

const childrenOf = (node: FormulaNode): FormulaNode[] =>
  node.t === 'neg' || node.t === 'not'
    ? [node.a]
    : node.t === 'bin'
      ? [node.a, node.b]
      : node.t === 'call'
        ? node.args
        : []

/** Does a formula ask for a smallest or largest value? That value belongs to one person. */
export const asksForOne = (node: FormulaNode): boolean =>
  (node.t === 'call' && (node.fn === 'MIN' || node.fn === 'MAX')) ||
  childrenOf(node).some(asksForOne)

/** Put the formulas a formula uses in its place, so that it only reads plain columns. */
function writeOut(node: FormulaNode, formulas: Map<string, EngineField['formula']>): FormulaNode {
  const inner = (n: FormulaNode) => writeOut(n, formulas)
  if (node.t === 'field') return formulas.get(node.id)?.node ?? node
  if (node.t === 'neg' || node.t === 'not') return { ...node, a: inner(node.a) }
  if (node.t === 'bin') return { ...node, a: inner(node.a), b: inner(node.b) }
  return node.t === 'call' ? { ...node, args: node.args.map(inner) } : node
}

/** Formulas may use columns and other formulas, as long as they never come back to themselves. */
export function compileFormulas(fields: FormulaRow[]): Map<string, EngineField['formula']> {
  const byKey = new Map(fields.map((f) => [f.field_key, f]))
  const done = new Map<string, EngineField['formula']>()
  const busy = new Set<string>()
  // Counted before writing out: a formula that doubles another one thirty times is a billion parts.
  const parts = new Map<string, number>()
  const partsOf = (node: FormulaNode): number =>
    node.t === 'field'
      ? (parts.get(node.id) ?? 1)
      : childrenOf(node).reduce((sum, child) => sum + partsOf(child), 1)
  const compile = (field: FormulaRow): EngineField['formula'] => {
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
    const size = parsed.ok ? partsOf(parsed.node) : 0
    parts.set(String(field.id), size)
    const result =
      parsed.ok && size <= MAX_PARTS
        ? { node: writeOut(parsed.node, done), aggregate: parsed.aggregate }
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
    this.store.forgetDerived()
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
  async engine(
    meta: DatasetMeta,
    fieldIds: Iterable<string>,
    { visitor = false, version }: Pick<AskOptions, 'visitor' | 'version'> = {},
  ): Promise<EngineData | null> {
    if (!meta.snapshot) return null
    const table = await this.store.table(meta.snapshot.path)
    const fields = new Map<string, EngineField>(meta.fields)
    for (const id of fieldIds) {
      const now = fields.get(id) ?? (await this.relatedField(meta, table, id))
      if (!now) throw new QueryProblem('UNKNOWN_FIELD', id)
      fields.set(id, version?.[id] ? asSaved(now, version[id]) : now)
    }
    const rule = peopleRule(meta, visitor)
    return {
      table,
      fields,
      people: rule && { column: meta.people_field_key, ...rule },
      stamp: { ...meta.snapshot.stamp, people: rule },
    }
  }

  /** The related dataset a looked-up field belongs to. */
  private async sourceOf(
    meta: DatasetMeta,
    fieldId: string,
  ): Promise<{ relation: RelationMeta; right: DatasetMeta; field: FieldMeta } | null> {
    for (const relation of meta.relations) {
      const right = await this.meta(relation.right_dataset_id)
      const field = right?.fields.get(fieldId)
      // Data about people is never looked up from another dataset.
      if (!right || !field || right.deleted || right.is_people || field.formula_text) continue
      return { relation, right, field }
    }
    return null
  }

  private async relatedField(
    meta: DatasetMeta,
    table: Table,
    fieldId: string,
  ): Promise<EngineField | null> {
    const found = await this.sourceOf(meta, fieldId)
    const snapshot = found?.right.snapshot
    if (!found || !snapshot) return null
    const { relation, field } = found
    const other = await this.store.table(snapshot.path)
    const left = table.columns.get(relation.left_key)
    const key = other.columns.get(relation.right_key)
    const source = other.columns.get(field.key)
    if (!left || !key || !source) return null
    const base = `lookup:${relation.id}:${snapshot.id}`
    const index = cached(table, base, () => lookupIndex(left, key))
    const name = `${base}:${field.key}`
    return {
      ...field,
      borrowed: { name, column: cached(table, name, () => gather(source, index)) },
    }
  }

  /** Whether all the data a question reads may be public, looked-up columns included. */
  async isOpen(datasetId: string, fieldIds: Iterable<string>): Promise<boolean> {
    const open = (meta: DatasetMeta | null) =>
      Boolean(meta && !meta.deleted && meta.classification === 'TERBUKA')
    const meta = await this.meta(datasetId)
    if (!meta || !open(meta)) return false
    for (const id of fieldIds) {
      if (meta.fields.has(id)) continue
      const source = await this.sourceOf(meta, id)
      if (source && !open(source.right)) return false
    }
    return true
  }

  /** Members a visitor may choose in a filter or by clicking; null = the field is gone. */
  async offered(
    datasetId: string,
    dim: Pick<QueryDim, 'field' | 'grain'>,
    version?: AskOptions['version'],
  ): Promise<ReadonlySet<string | null> | null> {
    const meta = await this.meta(datasetId)
    if (!meta || meta.deleted) return null
    try {
      const data = await this.engine(meta, [dim.field], { visitor: true, version })
      return data && offeredMembers(data, dim)
    } catch (error) {
      if (error instanceof QueryProblem) return null
      throw error
    }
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
    { rules = [], visitor = false, version, meter }: AskOptions = {},
  ): Promise<QueryResult | null> {
    // Read before the dataset is: an answer from before a change is never kept as a newer one.
    const { generation } = this
    const meta = await this.meta(datasetId)
    if (!meta || meta.deleted) throw new QueryProblem('UNKNOWN_FIELD', datasetId)
    if (!meta.snapshot) return null
    const full: ChartQuery = rules.length
      ? { ...query, filters: [...query.filters, ...rules] }
      : query
    const fieldIds = usedFields(full)
    const saved = [...fieldIds].map((id) => {
      const field = version?.[id]
      return field && [field.label, field.label_en, field.format, field.formula]
    })
    const rounded = peopleRule(meta, visitor)?.rounded ?? false
    // A fingerprint: whatever somebody sends, the name it is kept under stays this short.
    const question = sha256Hex(JSON.stringify([full, rounded, saved]))
    const key = `${generation}|${meta.snapshot.id}|${question}`
    if (meter && !this.store.knows(key)) meter.check()
    return this.store.answer(
      key,
      async () => {
        const data = await this.engine(meta, fieldIds, { visitor, version })
        if (!data) return null
        const started = performance.now()
        const result = runQuery(data, full)
        meter?.spend(performance.now() - started)
        return result
      },
      answerBytes,
    )
  }

  async stampOf(datasetId: string, visitor = false): Promise<DataStamp> {
    const meta = await this.meta(datasetId)
    if (!meta?.snapshot) return EMPTY_STAMP
    return { ...meta.snapshot.stamp, people: peopleRule(meta, visitor) }
  }
}

/** What protects the people in a dataset; null = it is not about people. */
function peopleRule(meta: DatasetMeta, visitor: boolean): PeopleRule | null {
  if (meta.is_people) return { min: Math.max(10, meta.min_cell_size), rounded: visitor }
  return meta.min_cell_size > 1 ? { min: meta.min_cell_size, rounded: false } : null
}

/** A field as a saved version knows it. What a column contains still follows the data. */
function asSaved(now: EngineField, saved: BundleField): EngineField {
  const { label, label_en, format, type, formula } = saved
  return { ...now, label, label_en, format, ...(now.formula && formula && { type, formula }) }
}

/** Rough size in memory: the names are shared with the table, the rest is a few numbers. */
const answerBytes = (result: QueryResult | null): number =>
  2000 +
  (result ? result.rows.length * (80 + 8 * result.measures.length + 16 * result.dims.length) : 0)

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
