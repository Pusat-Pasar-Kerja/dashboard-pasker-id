import {
  findProvince,
  formatDay,
  formatNumber,
  formatPeriod,
  periodsBetween,
  type ChartStyle,
  type ChartType,
  type DateGrain,
  type Locale,
  type NumberFormat,
  type Province,
  type QueryResult,
  type ResultDim,
  type ResultRow,
} from '@dashboard/shared'

/** Words a chart needs besides the data itself, in the reader's language. */
export interface ChartWords {
  none: string
  other: string
  /** The part of a whole that is left out to protect people. */
  hidden: string
  yes: string
  no: string
  rows: string
  total: string
}

export interface Member {
  /** As the engine spells it; null = the rows without a value. */
  key: string | null
  /** "Lainnya": several members together, so it cannot be used as a filter. */
  other: boolean
  label: string
}

export interface Series {
  id: string
  label: string
  /** Set when the series is a member of a field: its colour belongs to that member. */
  member: Member | null
  measure: number
  format: NumberFormat
  values: (number | null)[]
}

export interface Shape {
  dim: ResultDim | null
  seriesDim: ResultDim | null
  members: Member[]
  series: Series[]
}

const TIME: readonly (DateGrain | null)[] = ['YEAR', 'QUARTER', 'MONTH', 'WEEK', 'DAY']
export const isTime = (dim: ResultDim | null) =>
  Boolean(dim && (TIME.includes(dim.grain) || (!dim.grain && dim.type === 'DATE')))

/** In a chart of bars and lines the lines would run through the figures of the bars. */
export const showsLabels = (type: ChartType, style: ChartStyle): boolean =>
  style.labels ?? type !== 'COMBO'

const BY_FIGURE: readonly ChartType[] = ['BAR', 'BAR_HORIZONTAL', 'LINE', 'AREA', 'COMBO']

/** Whether every figure may show or hide its values by itself: several figures, no split. */
export const labelsPerFigure = (
  type: ChartType,
  query: { measures: readonly unknown[]; series?: unknown },
): boolean => BY_FIGURE.includes(type) && query.measures.length > 1 && !query.series

/**
 * Whether figure `at` of `count` carries its values when its maker did not choose: as the
 * chart's switch says for a bar alone and for lines that end in sight; never for bars beside
 * or on top of each other, nor for the lines of a chart of bars and lines.
 */
export function figureLabelsByDefault(
  type: ChartType,
  style: ChartStyle,
  marks: readonly { mark?: 'BAR' | 'LINE' | 'AREA' }[],
  count: number,
  at: number,
): boolean {
  if (!showsLabels(type, style)) return false
  const combo = type === 'COMBO'
  const isBar = (i: number) =>
    combo
      ? (marks[i]?.mark ?? (i === 0 ? 'BAR' : 'LINE')) === 'BAR'
      : type === 'BAR' || type === 'BAR_HORIZONTAL'
  const stacked = !combo && count > 1 && (style.stack === 'STACK' || style.stack === 'PERCENT')
  if (isBar(at)) {
    return !stacked && Array.from({ length: count }, (_, i) => i).filter(isBar).length === 1
  }
  return !combo && !(stacked && style.stack === 'PERCENT') && count <= 4
}

/** The figure's own choice, or null to follow the chart: only where figures may choose. */
export const ownFigureLabels = (
  type: ChartType,
  style: ChartStyle,
  query: { measures: readonly unknown[]; series?: unknown },
  at: number,
): boolean | null => (labelsPerFigure(type, query) ? (style.measure_labels?.[at] ?? null) : null)

export const dimLabel = (dim: { label: string; label_en: string | null }, locale: Locale) =>
  (locale === 'en' && dim.label_en) || dim.label

export function memberText(
  dim: Pick<ResultDim, 'type' | 'grain'>,
  key: string | null,
  locale: Locale,
  words: ChartWords,
): string {
  if (key === null) return words.none
  if (dim.grain) return formatPeriod(key, dim.grain, locale)
  if (dim.type === 'DATE' || dim.type === 'DATETIME') return formatDay(key, locale)
  if (dim.type === 'BOOLEAN') return key === 'true' || key === '1' ? words.yes : words.no
  return key
}

const common = (a: number, b: number): number => (b === 0 ? a : common(b, a % b))

/**
 * The periods between the first and the last one, in the rhythm of the data: figures of every
 * February and August are six months apart, so the months between them are no gaps.
 */
function rhythm(keys: string[], grain: DateGrain): string[] {
  const all = periodsBetween(keys[0] as string, keys[keys.length - 1] as string, grain)
  const places = new Map(all.map((key, at) => [key, at]))
  const step = keys.reduce((found, key) => common(found, places.get(key) ?? 1), 0) || 1
  return all.filter((_, at) => at % step === 0)
}

const SEP = '\u0001'
const idOf = (key: string | null, other = false) =>
  other ? '\u0002' : key === null ? '\u0000' : key

/** The finished table of the engine as categories and series, ready to draw. */
export function shapeOf(
  result: QueryResult,
  locale: Locale,
  words: ChartWords,
  options: { fillTime?: boolean } = {},
): Shape {
  const dims = result.has_series ? result.dims.slice(0, -1) : result.dims
  const seriesDim = result.has_series ? (result.dims[result.dims.length - 1] as ResultDim) : null
  const dim = dims[0] ?? null
  const members: Member[] = []
  const places = new Map<string, number>()
  const keysOf = (row: ResultRow) => row.d.slice(0, dims.length)
  const placeOf = (row: ResultRow): number => {
    const keys = keysOf(row)
    const id = keys.map((key, i) => idOf(key, Boolean(row.o) && i === 0)).join(SEP)
    let place = places.get(id)
    if (place === undefined) {
      place = members.length
      places.set(id, place)
      members.push({
        key: keys[0] ?? null,
        other: Boolean(row.o),
        label:
          keys.length === 0
            ? ''
            : keys
                .map((key, i) =>
                  row.o && i === 0
                    ? words.other
                    : memberText(dims[i] as ResultDim, key, locale, words),
                )
                .join(' · '),
      })
    }
    return place
  }

  const single = dims.length === 1 && dim
  const ascending = isAscending(result, dims.length)
  if (options.fillTime && single && isTime(dim) && ascending && result.rows.length > 1) {
    const keys = result.rows.map((row) => row.d[0]).filter((key): key is string => Boolean(key))
    for (const key of keys.length > 1 ? rhythm(keys, dim.grain ?? 'DAY') : []) {
      places.set(idOf(key), members.length)
      members.push({ key, other: false, label: memberText(dim, key, locale, words) })
    }
  }
  const rowPlaces = result.rows.map(placeOf)
  const empty = () => Array.from({ length: members.length }, (): number | null => null)

  if (!seriesDim) {
    const series = result.measures.map((measure, index): Series => {
      const values = empty()
      result.rows.forEach((row, i) => {
        values[rowPlaces[i] as number] = row.m[index] ?? null
      })
      return {
        id: `m${index}`,
        label: dimLabel(measure, locale) || words.rows,
        member: null,
        measure: index,
        format: measure.format,
        values,
      }
    })
    return { dim, seriesDim, members, series }
  }

  const byMember = new Map<string, Series>()
  const at = result.dims.length - 1
  result.rows.forEach((row, i) => {
    const key = row.d[at] ?? null
    let series = byMember.get(idOf(key))
    if (!series) {
      const label = memberText(seriesDim, key, locale, words)
      series = {
        id: `s${idOf(key)}`,
        label,
        member: { key, other: false, label },
        measure: 0,
        format: result.measures[0]?.format ?? {},
        values: empty(),
      }
      byMember.set(idOf(key), series)
    }
    series.values[rowPlaces[i] as number] = row.m[0] ?? null
  })
  return { dim, seriesDim, members, series: orderSeries(result, [...byMember.values()]) }
}

/** The engine sorts categories; periods in ascending order may show their gaps. */
function isAscending(result: QueryResult, dims: number): boolean {
  if (dims !== 1) return false
  let before: string | null = null
  for (const row of result.rows) {
    const key = row.d[0] ?? null
    if (key === null) continue
    if (before !== null && key < before) return false
    before = key
  }
  return true
}

const collator = new Intl.Collator('id', { numeric: true, sensitivity: 'base' })

/**
 * Rows arrive per category, so the first category decides nothing about the series order.
 * The engine ranks series inside each category; merge those orders, then fall back to names.
 */
function orderSeries(result: QueryResult, series: Series[]): Series[] {
  const at = result.dims.length - 1
  const rank = new Map<string, number>()
  let place = 0
  let category: string | null | undefined
  for (const row of result.rows) {
    if (row.d[0] !== category) {
      category = row.d[0]
      place = 0
    }
    const key = idOf(row.d[at] ?? null)
    rank.set(key, Math.max(rank.get(key) ?? 0, place))
    place += 1
  }
  const of = (s: Series) => rank.get(idOf(s.member?.key ?? null)) ?? 0
  return [...series].sort((a, b) => of(a) - of(b) || collator.compare(a.label, b.label))
}

const sum = (values: (number | null)[]) =>
  values.reduce<number>((total, value) => total + (value ?? 0), 0)

/** At most `max` series; the smallest ones become one grey "Lainnya" (only for sums). */
export function foldSeries(
  shape: Shape,
  max: number,
  additive: boolean,
  words: ChartWords,
): { shape: Shape; left: number } {
  if (!shape.seriesDim || shape.series.length <= max) return { shape, left: 0 }
  const keep = new Set(
    [...shape.series]
      .sort((a, b) => sum(b.values) - sum(a.values))
      .slice(0, additive ? max - 1 : max)
      .map((s) => s.id),
  )
  const kept = shape.series.filter((s) => keep.has(s.id))
  const rest = shape.series.filter((s) => !keep.has(s.id))
  if (!additive) return { shape: { ...shape, series: kept }, left: rest.length }
  const other: Series = {
    ...(rest[0] as Series),
    id: 's\u0002',
    label: words.other,
    member: { key: null, other: true, label: words.other },
    values: shape.members.map((_, i) =>
      rest.some((s) => s.values[i] !== null) ? sum(rest.map((s) => s.values[i] ?? null)) : null,
    ),
  }
  return { shape: { ...shape, series: [...kept, other] }, left: 0 }
}

export interface Slice {
  member: Member
  value: number | null
}

/** Categories with one figure each, the tail folded into "Lainnya" when it may be added up. */
export function slicesOf(
  shape: Shape,
  max: number,
  additive: boolean,
  words: ChartWords,
): { slices: Slice[]; left: number } {
  const values = shape.series[0]?.values ?? []
  const all = shape.members.map((member, i) => ({ member, value: values[i] ?? null }))
  if (all.length <= max) return { slices: all, left: 0 }
  const ranked = [...all].sort((a, b) => (b.value ?? 0) - (a.value ?? 0))
  const keep = new Set(ranked.slice(0, additive ? max - 1 : max))
  const kept = all.filter((slice) => keep.has(slice) && !slice.member.other)
  const rest = all.filter((slice) => !kept.includes(slice))
  if (!additive) return { slices: kept, left: rest.length }
  return {
    slices: [
      ...kept,
      {
        member: { key: null, other: true, label: words.other },
        value: sum(rest.map((slice) => slice.value)),
      },
    ],
    left: 0,
  }
}

export interface ProvinceFigure {
  province: Province
  key: string
  value: number | null
}

/** Figures per province; `unknown` lists names that are not one of the 38 provinces. */
export function provinceFigures(shape: Shape): {
  figures: Map<string, ProvinceFigure>
  unknown: string[]
} {
  const figures = new Map<string, ProvinceFigure>()
  const unknown: string[] = []
  const values = shape.series[0]?.values ?? []
  shape.members.forEach((member, i) => {
    const province = member.key === null ? null : findProvince(member.key)
    if (!province) {
      if (member.key !== null) unknown.push(member.label)
      return
    }
    const known = figures.get(province.code)
    const value = values[i] ?? null
    figures.set(province.code, {
      province,
      key: member.key as string,
      value: known && known.value !== null ? known.value + (value ?? 0) : value,
    })
  })
  return { figures, unknown }
}

export interface RegionFigure {
  /** Code of the province or regency on the map. */
  code: string
  key: string
  value: number | null
}

/**
 * Figures per region of a map, by its code: `codeOf` finds the region a name means. Names
 * that are one region add up; `unknown` lists the names that are no region on the map.
 */
export function regionFigures(
  shape: Shape,
  codeOf: (text: string) => string | null,
): { figures: Map<string, RegionFigure>; unknown: string[] } {
  const figures = new Map<string, RegionFigure>()
  const unknown: string[] = []
  const values = shape.series[0]?.values ?? []
  shape.members.forEach((member, i) => {
    const code = member.key === null ? null : codeOf(member.key)
    if (!code) {
      if (member.key !== null) unknown.push(member.label)
      return
    }
    const known = figures.get(code)
    const value = values[i] ?? null
    figures.set(code, {
      code,
      key: member.key as string,
      value: known && known.value !== null ? known.value + (value ?? 0) : value,
    })
  })
  return { figures, unknown }
}

/** Every column of the answer as plain text or figures: the table view and the files. */
export function tableOf(result: QueryResult, locale: Locale, words: ChartWords) {
  const header = [
    ...result.dims.map((dim) => dimLabel(dim, locale)),
    ...result.measures.map((measure) => dimLabel(measure, locale) || words.rows),
  ]
  const rows = result.rows.map((row) => ({
    members: row.d.map((key, i) =>
      row.o && i === 0 ? words.other : memberText(result.dims[i] as ResultDim, key, locale, words),
    ),
    values: row.m,
    masked: row.x === 1,
  }))
  return { header, rows }
}

export const figure = (value: number | null | undefined, format: NumberFormat, locale: Locale) =>
  formatNumber(value, format, locale)
