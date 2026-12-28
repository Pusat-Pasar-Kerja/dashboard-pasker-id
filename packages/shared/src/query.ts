import { z } from 'zod'
import type { IdString } from './api.js'
import {
  AGGREGATIONS,
  AUTO_GRAINS,
  DATE_GRAINS,
  DIM_GRAINS,
  type Aggregation,
  type ChartType,
  type DateGrain,
  type DimGrain,
  type FieldType,
} from './enums.js'
import { NUMBER_STYLES, type NumberFormat } from './format.js'

/**
 * What a chart asks the data. Members of a dimension travel as text in one fixed spelling
 * ("2026-03", "true", "12"), so a click on a bar can become a filter without guessing.
 */
export const idString = z.string().regex(/^\d{1,20}$/)

export const numberFormatSchema = z
  .object({
    style: z.enum(NUMBER_STYLES).optional(),
    decimals: z.number().int().min(0).max(6).optional(),
    prefix: z.string().max(12).optional(),
    suffix: z.string().max(12).optional(),
    prefix_en: z.string().max(12).optional(),
    suffix_en: z.string().max(12).optional(),
  })
  .strict()

const label = z.string().trim().max(120)
export const memberSchema = z.string().max(500).nullable()

export const dimSchema = z
  .object({
    field: idString,
    grain: z.enum(DIM_GRAINS).optional(),
    label: label.optional(),
    label_en: label.optional(),
  })
  .strict()
export type QueryDim = z.infer<typeof dimSchema>

/**
 * Whether a click or a period names one of the grains a chart's category may show: AUTO shows
 * months or years, depending on what is selected.
 */
export const grainFits = (dim: DimGrain | undefined, used: DateGrain | undefined): boolean =>
  dim === 'AUTO' ? (AUTO_GRAINS as readonly string[]).includes(used ?? '') : dim === used

export const CALCULATIONS = [
  'PERCENT_OF_TOTAL',
  'PERCENT_OF_GROUP',
  'RUNNING_TOTAL',
  'CHANGE',
  'CHANGE_PERCENT',
] as const
export type Calculation = (typeof CALCULATIONS)[number]

export const measureSchema = z
  .object({
    /** null = number of rows. */
    field: idString.nullable(),
    agg: z.enum(AGGREGATIONS).default('SUM'),
    calc: z.enum(CALCULATIONS).optional(),
    label: label.optional(),
    label_en: label.optional(),
    axis: z.enum(['LEFT', 'RIGHT']).optional(),
    mark: z.enum(['BAR', 'LINE', 'AREA']).optional(),
    format: numberFormatSchema.optional(),
  })
  .strict()
export type QueryMeasure = z.infer<typeof measureSchema>

export const FILTER_OPS = [
  'IN',
  'NOT_IN',
  'BETWEEN',
  'GTE',
  'LTE',
  'CONTAINS',
  'LAST',
  'IS_NULL',
  'NOT_NULL',
] as const
export type FilterOp = (typeof FILTER_OPS)[number]

const bound = z.union([z.number(), z.string().max(40)])
export const queryFilterSchema = z
  .object({
    field: idString,
    grain: z.enum(DATE_GRAINS).optional(),
    op: z.enum(FILTER_OPS),
    /** IN / NOT_IN: members; CONTAINS: one text. */
    values: z.array(memberSchema).max(2000).optional(),
    /** BETWEEN / GTE / LTE: numbers, or days as YYYY-MM-DD. */
    from: bound.optional(),
    to: bound.optional(),
    /** LAST: the newest periods found in the data. */
    count: z.number().int().min(1).max(400).optional(),
  })
  .strict()
  .refine(
    (f) =>
      f.op === 'IS_NULL' || f.op === 'NOT_NULL'
        ? true
        : f.op === 'IN' || f.op === 'NOT_IN' || f.op === 'CONTAINS'
          ? (f.values?.length ?? 0) > 0
          : f.op === 'LAST'
            ? f.count !== undefined
            : f.op === 'GTE'
              ? f.from !== undefined
              : f.op === 'LTE'
                ? f.to !== undefined
                : f.from !== undefined || f.to !== undefined,
    'Incomplete filter',
  )
export type QueryFilter = z.infer<typeof queryFilterSchema>

export const sortSchema = z
  .object({
    by: z.enum(['VALUE', 'LABEL', 'CUSTOM']).default('LABEL'),
    dir: z.enum(['ASC', 'DESC']).default('ASC'),
    /** Which measure decides (VALUE). */
    measure: z.number().int().min(0).max(11).default(0),
    /** CUSTOM: members in the wanted order; the rest follows. */
    order: z.array(memberSchema).max(500).optional(),
  })
  .strict()

export const limitSchema = z
  .object({
    count: z.number().int().min(1).max(1000),
    from: z.enum(['TOP', 'BOTTOM']).default('TOP'),
    /** Add everything that does not fit into one "Lainnya" member. */
    other: z.boolean().default(false),
  })
  .strict()

export const QUERY_LIMITS = { dims: 4, measures: 12, filters: 30, rows: 5000 } as const

/** Rows on one page of a chart's whole list ("Lihat Semua"), and the longest search. */
export const WHOLE_LIST = { page: 50, search: 100 } as const

/**
 * Whether a chart offers its whole list ("Lihat Semua"): it keeps only its largest (or
 * smallest) members, and its maker left the button on. A key figure and a map have no list.
 */
export const offersWholeList = (
  type: ChartType,
  query: { limit?: unknown },
  style: { see_all?: boolean | undefined },
): boolean => Boolean(query.limit) && style.see_all !== false && type !== 'KPI' && type !== 'MAP'

export const querySchema = z
  .object({
    dims: z.array(dimSchema).max(QUERY_LIMITS.dims).default([]),
    /** Splits every measure into colours; counts as the last dimension of the result. */
    series: dimSchema.nullable().optional(),
    measures: z.array(measureSchema).max(QUERY_LIMITS.measures).default([]),
    filters: z.array(queryFilterSchema).max(QUERY_LIMITS.filters).default([]),
    sort: sortSchema.optional(),
    series_sort: sortSchema.optional(),
    limit: limitSchema.nullable().optional(),
    /** Leave out members without a name ("Tanpa Keterangan"). */
    hide_empty: z.boolean().optional(),
    /**
     * TANGGAL_ACUAN() is today instead of the date of the data: the reader chose "Hari Ini"
     * under "Dihitung per" (owner, 28 December 2026).
     */
    reference: z.literal('TODAY').optional(),
  })
  .strict()
export type ChartQuery = z.infer<typeof querySchema>
export type ChartQueryInput = z.input<typeof querySchema>

export interface ResultDim {
  field: IdString
  label: string
  label_en: string | null
  type: FieldType
  /** The grain the periods are in; for AUTO the one the engine chose. */
  grain: DateGrain | null
  /** Set when the chart asked for AUTO: `grain` follows the selection. */
  auto?: true
}

export interface ResultMeasure {
  label: string
  label_en: string | null
  agg: Aggregation | 'FORMULA'
  field: IdString | null
  calc: Calculation | null
  format: NumberFormat
  /** Parts add up to the whole, so stacks, shares and "Lainnya" make sense. */
  additive: boolean
}

export interface ResultRow {
  /** Members, in the order of `dims` (series last). */
  d: (string | null)[]
  m: (number | null)[]
  /** 1 = an empty figure here speaks about too few people to be shown. */
  x?: 1
  /** 1 = the "Lainnya" member. */
  o?: 1
}

/** Visitors see numbers of people in fives, so two figures never differ by one known person. */
export const PEOPLE_STEP = 5

/** Data about people: groups below `min` stay out, and figures may be rounded. */
export interface PeopleRule {
  min: number
  rounded: boolean
}

export interface DataStamp {
  /** Latest day the figures describe ("Data per"), or null when unknown. */
  as_of: string | null
  /** When the copy was made. */
  refreshed_at: string | null
  people?: PeopleRule | null
}

export interface QueryResult {
  dims: ResultDim[]
  has_series: boolean
  measures: ResultMeasure[]
  rows: ResultRow[]
  /** Every measure over the whole selection. */
  totals: (number | null)[]
  /** Members of the first dimension before the limit. */
  members: number
  /** Groups left out because too few people are in them. */
  masked: number
  truncated: boolean
  /**
   * Rows of data behind the selection; 0 = "Tidak Ada Data". About people, a selection that is
   * too small gets the same answer as an empty one.
   */
  source_rows: number
  stamp: DataStamp
}

export const EMPTY_STAMP: DataStamp = { as_of: null, refreshed_at: null }

/**
 * One page of the whole list behind a chart that keeps only its largest members: the same
 * groups and figures, ranked as the chart ranks them, and protected the same way.
 */
export interface ChartList {
  dims: ResultDim[]
  has_series: boolean
  measures: ResultMeasure[]
  /** `r` = place of the row's first member in the whole list, 1 = the chart's first. */
  rows: (ResultRow & { r: number })[]
  totals: (number | null)[]
  /** Rows that fit the search; all rows without one. */
  total: number
  /** Members of the first dimension in the whole list, whatever the search. */
  members: number
  page: number
  page_size: number
  /** Groups of the whole list left out because too few people are in them. */
  masked: number
  source_rows: number
  stamp: DataStamp
}
