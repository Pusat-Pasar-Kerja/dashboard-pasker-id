import {
  datesIn,
  EMPTY_STAMP,
  liveRowsSchema,
  parseFormula,
  wibDay,
  withDays,
  type DateFunction,
  type BundleField,
  type ChartList,
  type ChartQuery,
  type Classification,
  type DatasetSource,
  type LiveRows,
  type DataStamp,
  type FieldRole,
  type FieldType,
  type Aggregation,
  type FormulaNode,
  type Locale,
  type NumberFormat,
  type PeopleRule,
  type PrepStep,
  type DateGrain,
  type QueryFilter,
  type QueryResult,
  type RowAccess,
} from '@dashboard/shared'
import type { Pool } from 'mysql2/promise'
import { iso, isoDate, parseJson, select, selectOne, type Db } from '../db/tx.js'
import { listBytes, listPage, runList } from '../engine/list.js'
import { membersOf } from '../engine/members.js'
import { offeredMembers, runQuery } from '../engine/query.js'
import { cached, QueryProblem, type EngineData, type EngineField } from '../engine/select.js'
import type { TableStore } from '../engine/store.js'
import { gather, type Column, type Table } from '../engine/table.js'
import { sha256Hex } from '../lib/crypto.js'
import { AppError } from '../lib/errors.js'

export interface FieldMeta extends EngineField {
  dataset_id: string
  description: string | null
  description_en: string | null
  description_public: boolean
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
  /** About people, yet shown as it is: exact figures, small groups included (an admin's call). */
  exact_people: boolean
  row_access: RowAccess
  mask_order: string[]
  /** Detail rows read straight from a source table, page by page. */
  live: LiveRows | null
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
  exact_people: number
  row_access_code: RowAccess
  mask_order_json: unknown
  live_rows_json: unknown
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
  description_public: number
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
  /** The reader chose "Hari Ini": REFERENCE_DATE() is today. */
  reference?: 'TODAY' | undefined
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

/** The id a formula goes by while it is tried out, before it is saved. */
export const DRAFT_FIELD = 'draft'

/**
 * The dataset with one more calculated field that is not saved, read exactly as a saved one
 * would be, so what it shows is what saving it brings. Null when the formula cannot be read.
 */
export function withDraftField(
  meta: DatasetMeta,
  text: string,
): { meta: DatasetMeta; field: FieldMeta } | null {
  // No saved field can have this key, so the formula can never point at itself.
  const key = ' draft'
  const rows: FormulaRow[] = [...meta.fields.values()].map((f) => ({
    id: f.id,
    field_key: f.key,
    data_type: f.type,
    formula: f.formula_text,
  }))
  rows.push({ id: DRAFT_FIELD, field_key: key, data_type: 'TEXT', formula: text })
  const formula = compileFormulas(rows).get(DRAFT_FIELD)
  if (!formula) return null
  const field: FieldMeta = {
    id: DRAFT_FIELD,
    dataset_id: meta.id,
    key,
    label: '',
    label_en: null,
    description: null,
    description_en: null,
    description_public: false,
    type: 'TEXT',
    role: 'DIMENSION',
    aggregation: 'NONE',
    format: {},
    formula,
    formula_text: text,
    is_hidden: true,
  }
  return { meta: { ...meta, fields: new Map([...meta.fields, [DRAFT_FIELD, field]]) }, field }
}

/** Datasets as the engine needs them, and every answer a chart gets. */
export class DataService {
  private readonly metas = new Map<string, Promise<DatasetMeta | null>>()
  private generation = 0

  constructor(
    readonly pool: Pool,
    readonly store: TableStore,
    /** The clock TODAY() reads; tests set the day. */
    readonly now: () => number = Date.now,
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
    {
      visitor = false,
      version,
      reference,
    }: Pick<AskOptions, 'visitor' | 'version' | 'reference'> = {},
  ): Promise<EngineData | null> {
    if (!meta.snapshot) return null
    const table = await this.store.table(meta.snapshot.path)
    const fields = new Map<string, EngineField>(meta.fields)
    for (const id of fieldIds) {
      const now = fields.get(id) ?? (await this.relatedField(meta, table, id))
      if (!now) throw new QueryProblem('UNKNOWN_FIELD', id)
      fields.set(id, version?.[id] ? asSaved(now, version[id]) : now)
    }
    const now = this.now()
    const days = daysOf(meta, reference, now)
    const usual = daysOf(meta, undefined, now)
    forgetOldDays(table, [usual.TODAY, usual.REFERENCE_DATE])
    for (const [id, field] of fields) {
      if (!field.formula || datesIn(field.formula.node).size === 0) continue
      fields.set(id, {
        ...field,
        formula: { ...field.formula, node: withDays(field.formula.node, days) },
      })
    }
    const rule = peopleRule(meta, visitor)
    return {
      table,
      fields,
      people: rule && { column: meta.people_field_key, ...rule },
      stamp: { ...meta.snapshot.stamp, people: shownRule(rule) },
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
    dim: { field: string; grain?: DateGrain },
    version?: AskOptions['version'],
    reference?: AskOptions['reference'],
  ): Promise<ReadonlySet<string | null> | null> {
    const meta = await this.meta(datasetId)
    if (!meta || meta.deleted) return null
    try {
      const data = await this.engine(meta, [dim.field], { visitor: true, version, reference })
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
    options: AskOptions = {},
  ): Promise<QueryResult | null> {
    return this.worked(datasetId, query, options, null, runQuery, answerBytes)
  }

  /**
   * One page of the whole list behind a chart ("Lihat Semua"), protected like the chart.
   * The list is worked out once; searching and paging cost almost nothing after that.
   */
  async list(
    datasetId: string,
    query: ChartQuery,
    ask: { search: string; page: number; locale: Locale },
    options: AskOptions = {},
  ): Promise<ChartList | null> {
    // Where small groups are hidden, a whole list beside the chart is one more view of the same
    // table, and views put side by side can give a hidden group away; so there is none.
    // The list's own masking is not enough on its own: in a random check, 116 of 1,490 made-up
    // tables still gave a small group away. This gate must stay.
    const meta = await this.meta(datasetId)
    if (meta && !meta.deleted && hidesGroups(meta, options.visitor ?? false)) {
      throw new AppError(404, 'NOT_FOUND', 'This chart has no list.')
    }
    const whole = await this.worked(datasetId, query, options, 'list', runList, listBytes)
    return whole && listPage(whole, ask)
  }

  /** Work out something about one question once, and keep it while it is still right. */
  private async worked<T>(
    datasetId: string,
    query: ChartQuery,
    { rules = [], visitor = false, version, meter, reference }: AskOptions,
    kind: string | null,
    run: (data: EngineData, query: ChartQuery) => T,
    bytes: (value: T | null) => number,
  ): Promise<T | null> {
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
    const protection = peopleRule(meta, visitor)
    // An answer that counts from today is another answer tomorrow; the others keep theirs.
    const asked = full.reference ?? reference
    const days = usesDays(meta, fieldIds, version) ? daysOf(meta, asked, this.now()) : null
    const { reference: _choice, ...plain } = full
    // A fingerprint: whatever somebody sends, the name it is kept under stays this short.
    const question = sha256Hex(
      JSON.stringify(
        kind ? [kind, plain, protection, saved, days] : [plain, protection, saved, days],
      ),
    )
    const key = `${generation}|${meta.snapshot.id}|${question}`
    if (meter && !this.store.knows(key)) meter.check()
    return this.store.answer(
      key,
      async () => {
        const data = await this.engine(meta, fieldIds, { visitor, version, reference: asked })
        if (!data) return null
        const started = performance.now()
        const result = run(data, full)
        meter?.spend(performance.now() - started)
        return result
      },
      bytes,
    )
  }

  async stampOf(datasetId: string, visitor = false): Promise<DataStamp> {
    const meta = await this.meta(datasetId)
    if (!meta?.snapshot) return EMPTY_STAMP
    return { ...meta.snapshot.stamp, people: shownRule(peopleRule(meta, visitor)) }
  }
}

/**
 * What TODAY() and REFERENCE_DATE() are for a question asked now, in WIB: the date of the data
 * ("Data per") unless the reader chose "Hari Ini" (owner, 28 December 2026).
 */
export function daysOf(
  meta: Pick<DatasetMeta, 'snapshot'>,
  reference: 'TODAY' | undefined,
  now: number,
): Record<DateFunction, string> {
  const today = wibDay(now)
  const dataDay = meta.snapshot?.stamp.as_of?.slice(0, 10) ?? null
  return { TODAY: today, REFERENCE_DATE: reference === 'TODAY' || !dataDay ? today : dataDay }
}

/** Which days each table's worked-out columns were last checked against. */
const checkedDays = new WeakMap<Table, string>()

/**
 * Columns worked out for TODAY() of a day that has passed are never asked for again: let them
 * go, once a day, so a server that runs for weeks does not keep one copy per day.
 */
function forgetOldDays(table: Table, keep: readonly string[]): void {
  const mark = keep.join('|')
  if (checkedDays.get(table) === mark) return
  checkedDays.set(table, mark)
  for (const key of [...table.cache.keys()]) {
    const days = [...key.matchAll(/"t":"day","v":"(\d{4}-\d{2}-\d{2})"/g)].map((m) => m[1])
    if (days.some((day) => day !== undefined && !keep.includes(day))) table.cache.delete(key)
  }
}

/** Whether a question reads a column whose formula counts from a day. */
function usesDays(
  meta: DatasetMeta,
  fieldIds: Iterable<string>,
  version: AskOptions['version'],
): boolean {
  for (const id of fieldIds) {
    const formula = version?.[id]?.formula ?? meta.fields.get(id)?.formula
    if (formula && datesIn(formula.node).size > 0) return true
  }
  return false
}

/** What protects the people in a dataset; null = it is not about people. */
export function peopleRule(meta: DatasetMeta, visitor: boolean): PeopleRule | null {
  // Still about people, so there is no smallest or largest value, but every group is shown.
  if (meta.is_people && meta.exact_people) return { min: 0, rounded: false }
  if (meta.is_people) return { min: Math.max(10, meta.min_cell_size), rounded: visitor }
  return meta.min_cell_size > 1 ? { min: meta.min_cell_size, rounded: false } : null
}

/** Whether charts of this dataset leave out groups that are too small. */
export const hidesGroups = (meta: DatasetMeta, visitor: boolean): boolean =>
  (peopleRule(meta, visitor)?.min ?? 0) > 0

/** What a chart tells its readers: nothing, when no group is hidden and nothing is rounded. */
export const shownRule = (rule: PeopleRule | null): PeopleRule | null =>
  rule && (rule.min > 0 || rule.rounded) ? rule : null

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
            d.exact_people, d.row_access_code, d.mask_order_json, d.live_rows_json, d.drop_alert_percent, d.deleted_at,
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
      `SELECT id, field_key, label, label_en, description, description_en, description_public,
              field_role, data_type, default_aggregation, formula, format_json, is_hidden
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
      description_public: Number(f.description_public) === 1,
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
    exact_people: Number(row.exact_people) === 1,
    row_access: row.row_access_code,
    mask_order: parseJson<string[]>(row.mask_order_json) ?? [],
    live: liveRowsOf(row.live_rows_json),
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

/** The stored setting of live detail rows, checked again: a broken one counts as none. */
function liveRowsOf(value: unknown): LiveRows | null {
  const parsed = liveRowsSchema.safeParse(parseJson<unknown>(value))
  return parsed.success ? parsed.data : null
}
