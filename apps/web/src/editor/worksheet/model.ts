import type {
  BundleField,
  BundleWorksheet,
  ChartQuery,
  ChartStyle,
  ChartType,
  DatasetSchemaDto,
  QueryDim,
  QueryFilter,
  QueryMeasure,
  WorksheetSaveInput,
} from '@dashboard/shared'
import { isTotalField } from '../fields'

/** A chart while it is being made. */
export interface WorksheetDraft {
  title: string
  title_en: string
  subtitle: string
  subtitle_en: string
  note: string
  note_en: string
  dataset_id: string | null
  chart_type: ChartType
  query: ChartQuery
  style: ChartStyle
}

export const EMPTY_QUERY: ChartQuery = { dims: [], measures: [], filters: [] }

export const emptyDraft: WorksheetDraft = {
  title: '',
  title_en: '',
  subtitle: '',
  subtitle_en: '',
  note: '',
  note_en: '',
  dataset_id: null,
  chart_type: 'BAR_HORIZONTAL',
  query: EMPTY_QUERY,
  style: {},
}

export const draftOf = (worksheet: BundleWorksheet): WorksheetDraft => ({
  title: worksheet.title,
  title_en: worksheet.title_en ?? '',
  subtitle: worksheet.subtitle ?? '',
  subtitle_en: worksheet.subtitle_en ?? '',
  note: worksheet.note ?? '',
  note_en: worksheet.note_en ?? '',
  dataset_id: worksheet.dataset_id,
  chart_type: worksheet.chart_type,
  query: worksheet.query,
  style: worksheet.style,
})

const orNull = (text: string) => text.trim() || null

export const toInput = (draft: WorksheetDraft): WorksheetSaveInput => ({
  title: draft.title.trim(),
  title_en: orNull(draft.title_en),
  subtitle: orNull(draft.subtitle),
  subtitle_en: orNull(draft.subtitle_en),
  note: orNull(draft.note),
  note_en: orNull(draft.note_en),
  dataset_id: draft.dataset_id ?? '',
  chart_type: draft.chart_type,
  query: completeQuery(draft.query),
  style: draft.style,
})

// ---------------------------------------------------------------------------- what a chart needs

interface Needs {
  /** Fewest and most categories. */
  dims: readonly [number, number]
  /** A second category that splits the figures into colours (or the rows of a heat map). */
  series: 'NO' | 'MAY' | 'MUST'
  measures: readonly [number, number]
}

const BARS: Needs = { dims: [1, 1], series: 'MAY', measures: [1, 8] }
export const NEEDS: Record<ChartType, Needs> = {
  KPI: { dims: [0, 1], series: 'NO', measures: [1, 1] },
  BAR: BARS,
  BAR_HORIZONTAL: BARS,
  LINE: BARS,
  AREA: BARS,
  COMBO: { dims: [1, 1], series: 'NO', measures: [2, 6] },
  DONUT: { dims: [1, 1], series: 'NO', measures: [1, 1] },
  TABLE: { dims: [0, 4], series: 'NO', measures: [0, 12] },
  HEATMAP: { dims: [1, 1], series: 'MUST', measures: [1, 1] },
  TREEMAP: { dims: [1, 1], series: 'MAY', measures: [1, 1] },
  SCATTER: { dims: [1, 1], series: 'MAY', measures: [2, 3] },
  MAP: { dims: [1, 1], series: 'NO', measures: [1, 1] },
}

/** How many figures fit now: colours and several figures do not go together. */
export const mostMeasures = (type: ChartType, query: ChartQuery) =>
  query.series && type !== 'SCATTER' ? 1 : NEEDS[type].measures[1]

/** May the figures be split into colours now? */
export const maySplit = (type: ChartType, query: ChartQuery) =>
  NEEDS[type].series !== 'NO' && (type === 'SCATTER' || query.measures.length < 2)

/** Another kind of chart keeps what it can show and gives the rest a new place if it has one. */
export function fitQuery(type: ChartType, query: ChartQuery): ChartQuery {
  const needs = NEEDS[type]
  const most = needs.dims[1]
  let dims = query.dims
  let series = query.series ?? null
  if (needs.series === 'NO' && series) {
    if (dims.length < most) dims = [...dims, series]
    series = null
  }
  if (dims.length > most) {
    if (needs.series !== 'NO' && !series) series = dims[most] ?? null
    dims = dims.slice(0, most)
  }
  const next = { ...query, dims, series }
  const measures = query.measures.slice(0, Math.max(1, mostMeasures(type, next)))
  const sort =
    query.sort && query.sort.measure >= measures.length ? { ...query.sort, measure: 0 } : query.sort
  return clean({ ...next, measures, sort })
}

/** Leaves out what is not set, so equal questions look equal. */
function clean(query: ChartQuery): ChartQuery {
  const next = { ...query }
  if (!next.series) delete next.series
  if (!next.sort) delete next.sort
  if (!next.limit) delete next.limit
  if (!next.hide_empty) delete next.hide_empty
  return next
}

const isComplete = (filter: QueryFilter) => {
  switch (filter.op) {
    case 'IN':
    case 'NOT_IN':
    case 'CONTAINS':
      return (filter.values?.length ?? 0) > 0 && filter.values?.[0] !== ''
    case 'LAST':
      return filter.count !== undefined
    case 'GTE':
      return filter.from !== undefined
    case 'LTE':
      return filter.to !== undefined
    case 'BETWEEN':
      return filter.from !== undefined || filter.to !== undefined
    default:
      return true
  }
}
export { isComplete as isCompleteFilter }

/** The question as it can be asked: filters nobody finished are left out. */
export const completeQuery = (query: ChartQuery): ChartQuery =>
  query.filters.every(isComplete)
    ? query
    : { ...query, filters: query.filters.filter((filter) => isComplete(filter)) }

export type Missing = 'dataset' | 'category' | 'split' | 'figure' | 'figures' | 'column'

/** What is still needed before this chart can be drawn. */
export function missingIn(draft: WorksheetDraft): Missing | null {
  const { chart_type: type, query } = draft
  const needs = NEEDS[type]
  if (!draft.dataset_id) return 'dataset'
  if (type === 'TABLE') return query.dims.length + query.measures.length === 0 ? 'column' : null
  if (query.dims.length < needs.dims[0]) return 'category'
  if (needs.series === 'MUST' && !query.series) return 'split'
  if (query.measures.length < needs.measures[0]) return needs.measures[0] > 1 ? 'figures' : 'figure'
  return null
}

// ---------------------------------------------------------------------------- fields

export const isDateField = (field: BundleField) =>
  field.type === 'DATE' || field.type === 'DATETIME'
export const isNumberField = (field: BundleField) =>
  field.type === 'INTEGER' || field.type === 'DECIMAL'

export const dimOf = (field: BundleField): QueryDim => ({
  field: field.id,
  ...(isDateField(field) && { grain: 'MONTH' as const }),
})

/** Adding up is the usual wish; a rate is averaged, and text can only be counted. */
export const measureOf = (field: BundleField | null): QueryMeasure =>
  field === null
    ? { field: null, agg: 'COUNT' }
    : {
        field: field.id,
        agg:
          field.aggregation !== 'NONE'
            ? field.aggregation
            : isNumberField(field) || isTotalField(field)
              ? 'SUM'
              : 'COUNT_DISTINCT',
      }

/** Every field a chart of this dataset may use, looked-up ones included. */
export function fieldMap(schema: DatasetSchemaDto): Map<string, BundleField> {
  const map = new Map(Object.values(schema.fields).map((field) => [field.id, field]))
  for (const other of schema.related) for (const field of other.fields) map.set(field.id, field)
  return map
}

/** Order that suits a category: time runs forward, names are ranked by their figure. */
export function withOrder(
  type: ChartType,
  query: ChartQuery,
  first: BundleField | undefined,
): ChartQuery {
  const dated = first ? isDateField(first) : false
  const ranked = !dated && query.measures.length > 0 && type !== 'TABLE'
  return clean({
    ...query,
    sort: ranked
      ? { by: 'VALUE', dir: 'DESC', measure: 0 }
      : { by: 'LABEL', dir: 'ASC', measure: 0 },
    ...(dated && { limit: null }),
  })
}

/** A first picture right after the data is chosen; changing one is easier than starting. */
export function startFor(
  schema: DatasetSchemaDto,
): Pick<WorksheetDraft, 'chart_type' | 'query' | 'style'> {
  const fields = Object.values(schema.fields)
  const figure = fields.find(
    (field) => field.role === 'MEASURE' && isNumberField(field) && field.aggregation === 'SUM',
  )
  const measures = [measureOf(figure ?? null)]
  const name = fields.find((field) => field.role === 'DIMENSION' && field.type === 'TEXT')
  const day = fields.find((field) => field.role === 'DIMENSION' && isDateField(field))
  const first = name ?? day
  if (!first) return { chart_type: 'KPI', query: { ...EMPTY_QUERY, measures }, style: {} }
  const type: ChartType = name ? 'BAR_HORIZONTAL' : 'LINE'
  return {
    chart_type: type,
    query: withOrder(
      type,
      {
        ...EMPTY_QUERY,
        dims: [dimOf(first)],
        measures,
        ...(name && { limit: { count: 10, from: 'TOP' as const, other: false } }),
      },
      first,
    ),
    style: {},
  }
}
