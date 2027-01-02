import {
  csvCell,
  EMPTY_STAMP,
  type FieldType,
  type IdString,
  type LiveRows,
  type QueryFilter,
  type RowLevel,
  type RowOrder,
  type RowsPage,
} from '@dashboard/shared'
import { applySteps, maskContacts, stepsOnValue } from '../engine/build.js'
import { makeSafe, pickRows, rowsPage, safeTable, type SafeRows } from '../engine/rows.js'
import { QueryProblem, selectRows, type EngineData, type EngineField } from '../engine/select.js'
import { cellValue, gather, makeTable, type Column, type Table } from '../engine/table.js'
import type { AppConfig } from '../config/env.js'
import type { Db } from '../db/tx.js'
import type { LiveRowsReader } from './live-rows.js'
import {
  formulaColumns,
  liveId,
  liveWhere,
  type LiveColumn,
  type LiveDays,
  type LiveWhere,
} from './live-rows.js'
import { DataProblem } from './raw.js'
import { sourceAccess } from './refresh.js'
import {
  daysOf,
  usedFields,
  type DataService,
  type DatasetMeta,
  type FieldMeta,
  type Meter,
} from './service.js'

export interface RowsContext {
  pool: Db
  config: AppConfig
  data: DataService
  live: LiveRowsReader
  /** The work a visitor may cause; answers that are already known cost nothing. */
  meter?: Meter | undefined
}

/** Who looks: how far they may see, and who they are (null = a visitor of a public page). */
export interface RowsViewer {
  level: RowLevel
  userId: string | null
}

export interface RowsAsk {
  /** Typed into the table by the reader: only columns that are shown. */
  search: QueryFilter[]
  sort: { field: string; dir: 'ASC' | 'DESC' } | null
  /** Filters of the page the table sits on (a dashboard), made by the server itself. */
  pageFilters: QueryFilter[]
  /** The reader chose "Hari Ini" under "Dihitung per": REFERENCE_DATE() is today. */
  reference?: 'TODAY' | undefined
  page: number
  pageSize: number
  /** Level 2: names and NIK shown too. */
  reveal: boolean
  /** On a dashboard: the columns chosen for the table, as fields of the dataset, in order. */
  columns?: string[] | undefined
  /**
   * The table's own order, while the reader has chosen none: a field of the dataset that the
   * caller checked against the table. Names and NIK never put rows in order.
   */
  order?: RowOrder | null | undefined
  /** A visitor of a public page reads only this many rows from the top. */
  limit?: number | undefined
  /** A field of the dataset whose web addresses open the original ad. */
  link?: string | undefined
}

/** Key of the column that holds how many people one row stands for. */
const WEIGHT = '__jumlah_orang__'
const WEIGHT_ID = liveId(99_999)
const WITHHELD = 255

/** Columns a detail table shows: visible, not a summary, and for people never a formula. */
export function shownFields(meta: DatasetMeta): FieldMeta[] {
  return [...meta.fields.values()].filter(
    (f) => !f.is_hidden && !f.formula?.aggregate && !(meta.is_people && f.formula),
  )
}

/** The columns chosen for a table on a dashboard, in their order; every one when none. */
function chosen<T extends { key: string }>(
  all: T[],
  meta: DatasetMeta,
  columns: string[] | undefined,
): T[] {
  if (!columns?.length) return all
  const keys = columns.flatMap((id) => {
    const key = meta.fields.get(id)?.key
    return key ? [key] : []
  })
  const out = keys.flatMap((key) => all.filter((c) => c.key === key))
  if (out.length === 0) throw new DataProblem('MISSING_COLUMNS', columns.join(', '))
  return out
}

/**
 * The table's own order as one of these columns, by the key of its field; null when it names
 * none of them, so a column taken off the dataset leaves the rows in their own order.
 */
function orderAmong<T extends { id: string; key: string }>(
  columns: T[],
  meta: DatasetMeta,
  order: RowOrder | null | undefined,
): RowOrder | null {
  const field = order ? idAmong(columns, meta, order.field) : null
  return order && field ? { field, dir: order.dir } : null
}

/** The column of these that holds a field of the dataset, by its key; null when none does. */
function idAmong<T extends { id: string; key: string }>(
  columns: T[],
  meta: DatasetMeta,
  field: string | undefined,
): string | null {
  const key = field === undefined ? undefined : meta.fields.get(field)?.key
  if (key === undefined) return null
  return columns.find((c) => c.key === key)?.id ?? null
}

/** The order to tell the screen: only by a column it shows. */
const toldOrder = (order: RowOrder | null, columns: { id: string }[]) =>
  order && columns.some((c) => c.id === order.field) ? order : null

/** Rows about people stay masked below level 2. */
const masks = (meta: DatasetMeta, viewer: RowsViewer) => meta.is_people && viewer.level === 'MASKED'

/** Rows behind a table of the page, as one person may see them. */
export async function detailRows(
  ctx: RowsContext,
  meta: DatasetMeta,
  viewer: RowsViewer,
  ask: RowsAsk,
): Promise<RowsPage> {
  if (!meta.snapshot) throw new DataProblem('EMPTY')
  const page: RowsPage = {
    ...(meta.live
      ? await liveRows(ctx, meta, meta.live, viewer, ask)
      : await metered(ctx.meter, () => memoryRows(ctx, meta, viewer, ask))),
    people: meta.is_people,
    ...(ask.limit !== undefined && { reach: ask.limit }),
  }
  // A public page never shows a contact, also when it hides in a long description.
  if (viewer.userId === null) {
    page.rows = page.rows.map((row) =>
      row.map((value) => (typeof value === 'string' ? maskContacts(value) : value)),
    )
  }
  return page
}

/** Rows worked out from a copy of the data: asked of the meter first, charged afterwards. */
async function metered<T>(meter: Meter | undefined, work: () => Promise<T>): Promise<T> {
  meter?.check()
  const started = Date.now()
  try {
    return await work()
  } finally {
    meter?.spend(Date.now() - started)
  }
}

// ---------------------------------------------------------------------------- in memory

/** A page as each way of reading makes it; what it is about is added once. */
type OnePage = Omit<RowsPage, 'people'>

interface Prepared {
  engine: EngineData
  shown: EngineField[]
  question: { filters: QueryFilter[]; sort: RowsAsk['sort'] }
  safe: SafeRows | null
  /** The table's own order where it applies to these rows. */
  order: RowOrder | null
}

async function prepareMemory(
  ctx: RowsContext,
  meta: DatasetMeta,
  viewer: RowsViewer,
  ask: Pick<RowsAsk, 'search' | 'sort' | 'pageFilters' | 'columns' | 'order' | 'reference'>,
): Promise<Prepared> {
  const rules = await ctx.data.rulesFor(meta.id, viewer.userId)
  const shown = chosen(shownFields(meta), meta, ask.columns)
  // Only what is on the screen can be searched and sorted; trying values on anything else
  // would tell what the screen leaves out.
  const open = new Set(shown.map((f) => f.id))
  const asked = [...ask.search.map((f) => f.field), ...(ask.sort ? [ask.sort.field] : [])]
  const hidden = asked.find((id) => !open.has(id))
  if (hidden) throw new QueryProblem('UNKNOWN_FIELD', hidden)

  const narrowing = [...rules, ...ask.pageFilters]
  const full = await ctx.data.engine(
    meta,
    usedFields({ dims: [], measures: [], filters: narrowing }),
    { reference: ask.reference },
  )
  if (!full) throw new DataProblem('EMPTY')
  if (!masks(meta, viewer)) {
    // Any column a table may show can order it, also one a visitor does not see.
    const order = orderAmong(shownFields(meta), meta, ask.order)
    return {
      engine: full,
      shown,
      question: { filters: [...ask.search, ...narrowing], sort: ask.sort ?? order },
      safe: null,
      order,
    }
  }
  // Masked rows keep only the columns on the screen, so only those can order them.
  const order = orderAmong(shown, meta, ask.order)
  // Sameness is judged among the rows this person may see on this page.
  const visible = shown.map((f) => f.key)
  const people = { column: meta.people_field_key, min: Math.max(10, meta.min_cell_size) }
  const allowed =
    narrowing.length > 0
      ? { name: JSON.stringify(narrowing), rows: selectRows(full, narrowing) }
      : null
  const safe = makeSafe(full.table, visible, meta.mask_order, people, allowed)
  let table = safeTable(full.table, visible, meta.mask_order, safe, allowed)
  if (people.column) {
    // Rows that look the same after masking are one group: their counts are added up, or
    // the count of every small group would still show.
    table = mergeSame(
      table,
      visible.filter((k) => k !== people.column),
      people.column,
      safe,
    )
    return {
      engine: { ...full, table },
      shown,
      question: { filters: ask.search, sort: ask.sort ?? order },
      safe: { level: new Uint8Array(table.rows), withheld: safe.withheld },
      order,
    }
  }
  return {
    engine: { ...full, table },
    shown,
    question: { filters: ask.search, sort: ask.sort ?? order },
    safe,
    order,
  }
}

async function memoryRows(
  ctx: RowsContext,
  meta: DatasetMeta,
  viewer: RowsViewer,
  ask: RowsAsk,
): Promise<OnePage> {
  const { engine, shown, question, safe, order } = await prepareMemory(ctx, meta, viewer, ask)
  const page = rowsPage(
    engine,
    shown,
    { ...question, page: ask.page, pageSize: ask.pageSize, limit: ask.limit },
    safe,
  )
  return {
    ...page,
    order: toldOrder(order, shown),
    link: idAmong(shown, meta, ask.link),
    masked: masks(meta, viewer),
    level: viewer.level,
    hidden_identity: [],
    revealed: false,
    sortable: true,
    ignored: [],
    // A copy of the data never keeps NIK or names.
    has_identity: false,
  }
}

/** Rows that look the same become one row, with the people of all of them. */
export function mergeSame(table: Table, keys: string[], weight: string, safe: SafeRows): Table {
  const columns = keys.flatMap((k) => {
    const column = table.columns.get(k)
    return column ? [[k, column] as const] : []
  })
  const counts = table.columns.get(weight)
  const seen = new Map<string, number>()
  const first: number[] = []
  const sums: number[] = []
  for (let row = 0; row < table.rows; row += 1) {
    if (safe.level[row] === WITHHELD) continue
    let name = ''
    for (const [, column] of columns) name += `${sameness(column, row)}\u0001`
    let at = seen.get(name)
    if (at === undefined) {
      at = first.length
      seen.set(name, at)
      first.push(row)
      sums.push(0)
    }
    const v = counts?.kind === 'number' ? (counts.values[row] as number) : 1
    sums[at] = (sums[at] as number) + (Number.isNaN(v) ? 0 : v)
  }
  const index = Int32Array.from(first)
  const merged = new Map<string, Column>(columns.map(([k, c]) => [k, gather(c, index)]))
  merged.set(weight, { kind: 'number', values: Float64Array.from(sums) })
  return makeTable(first.length, merged)
}

function sameness(column: Column, row: number): number {
  if (column.kind === 'text') return column.codes[row] as number
  if (column.kind === 'number') return column.values[row] as number
  return column.days[row] as number
}

// ---------------------------------------------------------------------------- straight from the source

const shownType = (type: FieldType): FieldType => (type === 'DATETIME' ? 'DATE' : type)

/** The labels the editor gave the dataset's own columns, where a source column has the same key. */
function labelled(meta: DatasetMeta, column: LiveColumn) {
  const field = [...meta.fields.values()].find((f) => f.key === column.key)
  return {
    id: column.id as IdString,
    label: field?.label ?? column.label,
    label_en: field?.label_en ?? null,
    type: shownType(column.type),
    format: field?.format ?? {},
  }
}

interface LivePlan {
  access: Awaited<ReturnType<typeof sourceAccess>>
  columns: LiveColumn[]
  rules: QueryFilter[]
}

async function planLive(ctx: RowsContext, meta: DatasetMeta, live: LiveRows, viewer: RowsViewer) {
  const access = await sourceAccess(ctx.pool, ctx.config, meta.connection_id)
  const columns = await ctx.live.columns(access, live, meta.is_people)
  const rules = await ctx.data.rulesFor(meta.id, viewer.userId)
  return { access, columns, rules } satisfies LivePlan
}

/**
 * Whether a file of these rows can include NIK and names: only rows read straight from a source
 * table can, when it has such columns, marked or known by their names (as writeRows reads it).
 */
export async function holdsIdentity(ctx: RowsContext, meta: DatasetMeta): Promise<boolean> {
  if (!meta.live) return false
  const access = await sourceAccess(ctx.pool, ctx.config, meta.connection_id)
  const columns = await ctx.live.columns(access, meta.live, meta.is_people)
  return columns.some((c) => c.identity)
}

/** Columns shown at full level: names and NIK only when level 2 opens them. */
function fullColumns(columns: LiveColumn[], viewer: RowsViewer, reveal: boolean) {
  const revealed = viewer.level === 'FULL' && viewer.userId !== null && reveal
  const hidden = revealed ? [] : columns.filter((c) => c.identity)
  return { revealed, hidden }
}

/** The groups a masked table is made of; never single rows. */
async function maskedTable(
  ctx: RowsContext,
  meta: DatasetMeta,
  live: LiveRows,
  plan: LivePlan,
  pageFilters: QueryFilter[],
  columns?: string[],
  days: LiveDays = daysOf(meta, undefined, ctx.data.now()),
): Promise<{ table: Table; fields: EngineField[]; withheld: number; where: LiveWhere }> {
  const open = plan.columns.filter((c) => !c.identity && meta.mask_order.includes(c.key))
  const by = open.length > 0 ? chosen(open, meta, columns) : open
  if (by.length === 0) throw new DataProblem('MISSING_COLUMNS', meta.mask_order.join(', '))
  const where = liveWhere(meta, plan.columns, pageFilters, plan.rules, days)
  const keys = by.map((c) => c.key)
  // The groups go through the dataset's clean-up, so merged names count as one group.
  const groups = applySteps(
    await ctx.live.groups(plan.access, live, by, where, WEIGHT, ctx.meter),
    meta.prep_steps.filter((s) => s.step !== 'KEEP' && keys.includes(s.field)),
  )
  const people = { column: WEIGHT, min: Math.max(10, meta.min_cell_size) }
  const order = meta.mask_order.filter((k) => keys.includes(k))
  const safe = makeSafe(groups, [...keys, WEIGHT], order, people)
  const blanked = safeTable(groups, [...keys, WEIGHT], order, safe)
  const table = mergeSame(blanked, keys, WEIGHT, safe)
  const fields: EngineField[] = [
    ...by.map((c) => ({ ...labelled(meta, c), key: c.key, formula: null })),
    {
      id: WEIGHT_ID,
      key: WEIGHT,
      label: 'Jumlah Orang',
      label_en: 'Number of People',
      type: 'INTEGER',
      format: {},
      formula: null,
    },
  ]
  return { table, fields, withheld: safe.withheld, where }
}

async function liveRows(
  ctx: RowsContext,
  meta: DatasetMeta,
  live: LiveRows,
  viewer: RowsViewer,
  ask: RowsAsk,
): Promise<OnePage> {
  const plan = await planLive(ctx, meta, live, viewer)
  const stamp = meta.snapshot?.stamp ?? EMPTY_STAMP
  const days = daysOf(meta, ask.reference, ctx.data.now())
  // Visitors never ask for a file, nor learn which columns the table keeps back.
  const holds = viewer.userId !== null && plan.columns.some((c) => c.identity)

  if (masks(meta, viewer)) {
    const { table, fields, withheld, where } = await maskedTable(
      ctx,
      meta,
      live,
      plan,
      ask.pageFilters,
      ask.columns,
      days,
    )
    const open = new Set(fields.map((f) => f.id))
    const asked = [...ask.search.map((f) => f.field), ...(ask.sort ? [ask.sort.field] : [])]
    const hidden = asked.find((id) => !open.has(id))
    if (hidden) throw new QueryProblem('UNKNOWN_FIELD', hidden)
    const engine: EngineData = {
      table,
      fields: new Map(fields.map((f) => [f.id, f])),
      people: null,
      stamp,
    }
    // Groups can only be put in order by the columns they are made of.
    const order = orderAmong(
      fields.filter((f) => f.key !== WEIGHT),
      meta,
      ask.order,
    )
    const page = rowsPage(
      engine,
      fields,
      {
        filters: ask.search,
        sort: ask.sort ?? order,
        page: ask.page,
        pageSize: ask.pageSize,
        limit: ask.limit,
      },
      null,
    )
    return {
      ...page,
      order,
      link: idAmong(
        fields.filter((f) => f.key !== WEIGHT),
        meta,
        ask.link,
      ),
      withheld,
      masked: true,
      level: viewer.level,
      hidden_identity: [],
      revealed: false,
      sortable: true,
      ignored: where.ignored,
      has_identity: holds,
    }
  }

  const { revealed, hidden } = fullColumns(plan.columns, viewer, ask.reveal)
  const closed = new Set(hidden.map((c) => c.id))
  // One column of each name: a calculated column takes the place of the source's own.
  const worked = formulaColumns(meta, plan.columns, days)
  const replaced = new Set(worked.map((c) => c.key))
  const own = plan.columns.filter((c) => !replaced.has(c.key))
  const shown = chosen(
    [...own.filter((c) => viewer.userId !== null || !c.identity), ...worked],
    meta,
    ask.columns,
  )
  // Only what is on the screen can be searched, and hidden names not even there.
  const unknown = ask.search.find(
    (f) => closed.has(f.field) || !shown.some((c) => c.id === f.field),
  )
  if (unknown) throw new QueryProblem('UNKNOWN_FIELD', unknown.field)
  if (ask.sort) throw new QueryProblem('UNKNOWN_FIELD', ask.sort.field)
  const where = liveWhere(meta, plan.columns, [...ask.search, ...ask.pageFilters], plan.rules, days)
  // Names and NIK never order the rows: the order would tell them.
  const order = orderAmong(
    own.filter((c) => !c.identity),
    meta,
    ask.order,
  )
  const by = order ? own.find((c) => c.id === order.field) : undefined
  const offset = (ask.page - 1) * ask.pageSize
  const count = Math.min(ask.pageSize, (ask.limit ?? Infinity) - offset)
  const total = await ctx.live.count(plan.access, live, where, ctx.meter)
  const rows =
    total === 0 || count <= 0
      ? []
      : await ctx.live.page(
          plan.access,
          live,
          shown,
          where,
          { offset, count },
          by && order ? { column: by, dir: order.dir } : null,
          ctx.meter,
        )
  // Cells are shown after the same clean-up a copy of the data gets.
  const changes = shown.map((c) =>
    c.type === 'TEXT' ? meta.prep_steps.filter((s) => s.field === c.key && s.step !== 'KEEP') : [],
  )
  const shownValue = (value: string | number | null, i: number) => {
    if (closed.has(shown[i]?.id ?? '')) return null
    const steps = changes[i] ?? []
    return steps.length > 0 && typeof value !== 'number' ? stepsOnValue(steps, value) : value
  }
  return {
    columns: shown.map((c) => labelled(meta, c)),
    rows: rows.map((row) => row.map(shownValue)),
    total,
    page: ask.page,
    page_size: ask.pageSize,
    withheld: 0,
    masked: false,
    stamp,
    level: viewer.level,
    hidden_identity: shown.filter((c) => closed.has(c.id)).map((c) => c.id),
    revealed,
    sortable: false,
    order: toldOrder(order, shown),
    link: idAmong(
      shown.filter((c) => !c.identity),
      meta,
      ask.link,
    ),
    ignored: where.ignored,
    has_identity: holds,
  }
}

// ---------------------------------------------------------------------------- counting and files

/** How many rows a file of these filters would hold, at this person's level. */
export async function countRows(
  ctx: RowsContext,
  meta: DatasetMeta,
  viewer: RowsViewer,
  filters: QueryFilter[],
): Promise<{ rows: number; ignored: string[] }> {
  if (!meta.snapshot) throw new DataProblem('EMPTY')
  if (!meta.live) {
    const { engine, question, safe } = await prepareMemory(ctx, meta, viewer, {
      search: [],
      sort: null,
      pageFilters: filters,
    })
    return { rows: pickRows(engine, question, safe).length, ignored: [] }
  }
  const plan = await planLive(ctx, meta, meta.live, viewer)
  if (masks(meta, viewer)) {
    const { table, where } = await maskedTable(ctx, meta, meta.live, plan, filters)
    return { rows: table.rows, ignored: where.ignored }
  }
  const days = daysOf(meta, undefined, ctx.data.now())
  const where = liveWhere(meta, plan.columns, filters, plan.rules, days)
  return { rows: await ctx.live.count(plan.access, meta.live, where), ignored: where.ignored }
}

const line = (cells: (string | number | null)[]) => `${cells.map(csvCell).join(',')}\r\n`

/**
 * Writes the rows as CSV. Names and NIK are left out unless `realIdentity`, which an
 * administrator ticks only for somebody with level 2. Answers the number of rows written.
 */
export async function writeRows(
  ctx: RowsContext,
  meta: DatasetMeta,
  viewer: RowsViewer,
  filters: QueryFilter[],
  realIdentity: boolean,
  write: (text: string) => Promise<void>,
): Promise<number> {
  if (!meta.snapshot) throw new DataProblem('EMPTY')
  // The mark in front makes Excel read the file as UTF-8.
  const head = (labels: string[]) => write(`\uFEFF${line(labels)}`)
  const writeTable = async (engine: EngineData, fields: EngineField[], rows: ArrayLike<number>) => {
    await head(fields.map((f) => f.label))
    const columns = fields.map((f) => engine.table.columns.get(f.key))
    let text = ''
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i] as number
      text += line(columns.map((c) => (c ? cellValue(c, row) : null)))
      if (text.length > 1_000_000) {
        await write(text)
        text = ''
      }
    }
    if (text) await write(text)
    return rows.length
  }

  if (!meta.live) {
    const { engine, shown, question, safe } = await prepareMemory(ctx, meta, viewer, {
      search: [],
      sort: null,
      pageFilters: filters,
    })
    return writeTable(engine, shown, pickRows(engine, question, safe))
  }
  const plan = await planLive(ctx, meta, meta.live, viewer)
  if (masks(meta, viewer)) {
    const { table, fields } = await maskedTable(ctx, meta, meta.live, plan, filters)
    const engine: EngineData = {
      table,
      fields: new Map(fields.map((f) => [f.id, f])),
      people: null,
      stamp: EMPTY_STAMP,
    }
    return writeTable(
      engine,
      fields,
      Uint32Array.from({ length: table.rows }, (_, i) => i),
    )
  }
  const open = realIdentity && viewer.level === 'FULL'
  const columns = plan.columns.filter((c) => open || !c.identity)
  const where = liveWhere(
    meta,
    plan.columns,
    filters,
    plan.rules,
    daysOf(meta, undefined, ctx.data.now()),
  )
  await head(columns.map((c) => labelled(meta, c).label))
  // The same clean-up the screen shows.
  const changes = columns.map((c) =>
    c.type === 'TEXT' ? meta.prep_steps.filter((s) => s.field === c.key && s.step !== 'KEEP') : [],
  )
  let text = ''
  let rows = 0
  await ctx.live.stream(plan.access, meta.live, columns, where, (row) => {
    text += line(
      row.map((value, i) => {
        const steps = changes[i] ?? []
        return steps.length > 0 && typeof value !== 'number' ? stepsOnValue(steps, value) : value
      }),
    )
    rows += 1
    if (text.length < 1_000_000) return undefined
    const chunk = text
    text = ''
    // Reading waits until this part is written.
    return write(chunk)
  })
  if (text) await write(text)
  return rows
}
