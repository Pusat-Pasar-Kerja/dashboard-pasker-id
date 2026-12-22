import {
  formatDay,
  formatPeriod,
  WHOLE_LIST,
  type ChartList,
  type ChartQuery,
  type Locale,
  type QueryResult,
} from '@dashboard/shared'
import { figuresFor, groupRows, peopleIn, type Figures, type Grouping } from './aggregate.js'
import { calculate, type Cells, type Course } from './calculate.js'
import { hideSmallGroups, linesOf } from './people.js'
import { byValue, orNull, solve, type Inside } from './query.js'
import { columnFor, type EngineData } from './select.js'

/**
 * The whole list behind a chart that keeps only its largest members ("Lihat Semua"), worked
 * out once; searching and paging come after. Kept compact: it may hold many thousands.
 */
export interface WholeList {
  /** The chart's own answer without its rows: names, formats, totals and stamp. */
  head: Omit<QueryResult, 'rows'>
  /** The groups that may be shown, in the order of the list. */
  order: Uint32Array
  /** For every group, its member of every dimension. */
  codes: Uint32Array[]
  keys: (string | null)[][]
  /** Place of every first member in the list, from 1. */
  place: Uint32Array
  /** Figures per measure and group as they may be shown; NaN = none. */
  values: Float64Array[]
  /** 1 = an empty figure of this group speaks about too few people. */
  blank: Uint8Array
  members: number
  masked: number
  /** What a search looks at: the first members as the reader sees them, per language. */
  labels: Partial<Record<Locale, string[]>>
}

type Mask = { hidden: Uint8Array; shown: Uint8Array }

const keyOf = (groups: Grouping, g: number) => groups.codes.map((codes) => codes[g]).join(',')
/** The members of every dimension but the first. */
const restOf = (groups: Grouping, g: number) =>
  groups.codes
    .slice(1)
    .map((codes) => codes[g])
    .join(',')

/**
 * What the chart decided, as it holds for the groups of the list, so the two together never
 * tell more than each of them. Groups the chart shows by name stay as they are. A member hidden
 * on its own stays hidden beside every colour. Of a "Lainnya" the chart hides while it protects
 * somebody, the smallest part is hidden: hideSmallGroups then hides more until at least two
 * parts hold enough people together, or the parts that are shown would add up to it. Of one the
 * chart shows, a part that is all there is of it is shown as well: hiding it protects nobody.
 */
function agreeing(
  full: Grouping,
  inside: Inside,
  tails: Map<string, number[]>,
  people: Float64Array,
  figures: Figures[],
): { people: Mask; measures: Mask[] } {
  const { groups: chart, gone, cells, isOther, leaned } = inside
  const index = new Map<string, number>()
  for (let g = 0; g < full.count; g += 1) index.set(keyOf(full, g), g)
  const mask = (): Mask => ({
    hidden: new Uint8Array(full.count),
    shown: new Uint8Array(full.count),
  })
  const own = mask()
  const measures = cells.map(mask)
  for (let g = 0; g < chart.count; g += 1) {
    const away = gone?.[g] === 1
    if (isOther(g)) {
      const parts = tails.get(restOf(chart, g)) ?? []
      settle(own, parts, people, away, leaned.people?.[g] === 1)
      cells.forEach((cell, i) => {
        const counted = figures[i]?.people
        const hidden = cell.blank?.[g] === 1
        if (counted)
          settle(measures[i] as Mask, parts, counted, hidden, leaned.measures[i]?.[g] === 1)
      })
      continue
    }
    const f = index.get(keyOf(chart, g))
    if (f === undefined) continue
    ;(away ? own.hidden : own.shown)[f] = 1
    // Hidden altogether, it is left out of every figure already, just as in the chart.
    if (away) continue
    cells.forEach((cell, i) => {
      const mine = measures[i] as Mask
      ;(cell.blank?.[g] ? mine.hidden : mine.shown)[f] = 1
    })
  }
  const { alone } = inside
  const firstCodes = full.codes[0]
  if (alone && firstCodes) {
    firstCodes.forEach((code, f) => {
      if (alone[code]) own.hidden[f] = 1
    })
  }
  return { people: own, measures }
}

/** The parts of one "Lainnya" in the list, after what the chart did with it. */
function settle(
  mask: Mask,
  parts: number[],
  people: Float64Array,
  hidden: boolean,
  leaned: boolean,
) {
  const counted = parts.filter((f) => (people[f] as number) > 0)
  if (!hidden) {
    if (counted.length === 1) mask.shown[counted[0] as number] = 1
  } else if (leaned && counted.length > 0) {
    const smallest = counted.reduce((a, b) =>
      (people[b] as number) < (people[a] as number) ? b : a,
    )
    mask.hidden[smallest] = 1
  }
}

/**
 * The members the chart joined (into "Lainnya", or out of sight) add up to what the chart
 * left over: within every line of the first dimension they count as a line of their own.
 */
function tailLines(full: Grouping, kept: Uint8Array | null): Map<string, number[]> {
  const lines = new Map<string, number[]>()
  const first = full.codes[0]
  if (!kept || !first) return lines
  for (let g = 0; g < full.count; g += 1) {
    if (kept[first[g] as number]) continue
    const key = restOf(full, g)
    const line = lines.get(key)
    if (line) line.push(g)
    else lines.set(key, [g])
  }
  return lines
}

/** Work out the whole list behind one chart. */
export function runList(data: EngineData, query: ChartQuery): WholeList {
  const { result, inside } = solve(data, query, true)
  const { rows: _rows, ...head } = result
  const first = inside?.members[0]
  if (!inside || !first) {
    return {
      head,
      order: new Uint32Array(0),
      codes: [],
      keys: [],
      place: new Uint32Array(0),
      values: [],
      blank: new Uint8Array(0),
      members: 0,
      masked: result.masked,
      labels: {},
    }
  }
  const { rows, members, ranking, kept } = inside
  const { measures } = query
  const rule = data.people
  const full = groupRows(
    rows,
    members.map((m) => ({ codes: m.codes, size: m.keys.length })),
  )
  const figures = measures.map((m) => figuresFor(data, m, rows, full))

  let gone: Uint8Array | null = null
  let blanks: (Uint8Array | null)[] = figures.map(() => null)
  if (rule) {
    const tails = tailLines(full, kept)
    const crowd = peopleIn(data, rows, full)
    const like = agreeing(full, inside, tails, crowd, figures)
    let known: number[][] | undefined
    const lines = () => (known ??= [...linesOf(full.codes, full.count), ...tails.values()])
    const hidden = hideSmallGroups(crowd, lines, rule.min, undefined, like.people)
    gone = hidden
    blanks = figures.map((f, i) =>
      f.people ? hideSmallGroups(f.people, lines, rule.min, hidden, like.measures[i]) : null,
    )
  }

  const seenOf =
    (f: Figures) =>
    (value: number, people: number): number =>
      rule?.rounded && !Number.isNaN(value) ? f.coarse(value, people) : value
  const cells = figures.map((f, i): Cells => {
    const blank = blanks[i] ?? null
    const seen = seenOf(f)
    const shown = f.values.map((v, g) => (blank?.[g] ? NaN : seen(v, f.people?.[g] ?? 0)))
    return { values: f.values, people: f.people, shown, blank, seen }
  })

  const place = new Uint32Array(first.keys.length)
  ranking.forEach((code, i) => {
    place[code] = i + 1
  })
  const kind = query.dims[0] && columnFor(data, query.dims[0].field).kind
  /** Changes follow time, as in the chart; otherwise they follow the list. */
  const courseOf = (calc: NonNullable<ChartQuery['measures'][number]['calc']>): Course => {
    const natural = kind === 'date' || (kind === 'number' && calc !== 'RUNNING_TOTAL')
    return {
      place: natural ? first.rank : Float64Array.from(place),
      loose: (code) => code === 0,
      // Lists are refused where groups are hidden; worked out anyway, no line ends on a total
      // that a chart by the other dimensions might hide.
      ends: () => !(rule && rule.min > 0),
    }
  }
  const values = measures.map(({ calc }, i) => {
    const cell = cells[i] as Cells
    return calc ? calculate(calc, cell, full, inside.totals[i] ?? null, courseOf(calc)) : cell.shown
  })

  // A plain table sorted by a figure goes row by row, as the chart does.
  const flat = query.sort?.by === 'VALUE' && query.dims.length > 1 && !query.series
  const flatCells = flat ? (cells[query.sort?.measure ?? 0] ?? cells[0]) : undefined
  const flatCompare = flatCells && byValue(flatCells.shown, query.sort?.dir === 'DESC' ? -1 : 1)
  const ranks = members.map((_, d) => (d === 0 ? place : (inside.position[d] ?? members[d]?.rank)))
  const order = Uint32Array.from(
    Array.from({ length: full.count }, (_, g) => g)
      .filter((g) => !gone?.[g])
      .sort((a, b) => {
        const difference = flatCompare?.(a, b) ?? 0
        if (difference !== 0) return difference
        for (let d = 0; d < ranks.length; d += 1) {
          const rank = ranks[d] as ArrayLike<number>
          const codes = full.codes[d] as Uint32Array
          const x = rank[codes[a] as number] as number
          const y = rank[codes[b] as number] as number
          if (x !== y) return x < y ? -1 : 1
        }
        return 0
      }),
  )
  const blank = new Uint8Array(full.count)
  for (const cell of cells) cell.blank?.forEach((b, g) => (blank[g] ||= b))
  const firstCodes = full.codes[0] as Uint32Array
  const named = new Set<number>()
  for (const g of order) named.add(firstCodes[g] as number)
  return {
    head,
    order,
    codes: full.codes,
    keys: members.map((m) => m.keys),
    place,
    values,
    blank,
    members: named.size,
    masked: full.count - order.length,
    labels: {},
  }
}

/** Rough size in memory: the names are shared with the table, the rest are typed arrays. */
export const listBytes = (list: WholeList | null): number =>
  list
    ? 4000 +
      list.order.byteLength +
      list.place.byteLength * 7 +
      list.blank.byteLength +
      list.codes.reduce((n, codes) => n + codes.byteLength, 0) +
      list.values.reduce((n, values) => n + values.byteLength, 0)
    : 2000

/** Letters only as people type them: no capitals, no accents, single spaces. */
const searchable = (text: string, locale: Locale) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase(locale).replace(/\s+/g, ' ').trim()

/** The first members as the reader sees them: periods and days in their language. */
function labelsOf(list: WholeList, locale: Locale): string[] {
  const dim = list.head.dims[0]
  return (list.keys[0] ?? []).map((key) => {
    if (key === null || !dim) return ''
    const text = dim.grain
      ? formatPeriod(key, dim.grain, locale)
      : dim.type === 'DATE' || dim.type === 'DATETIME'
        ? formatDay(key, locale)
        : key
    return searchable(text, locale)
  })
}

/** One page of the list, with the search applied. Hidden groups never take part in a search. */
export function listPage(
  list: WholeList,
  ask: { search: string; page: number; locale: Locale },
): ChartList {
  const wanted = searchable(ask.search, ask.locale)
  const firstCodes = list.codes[0]
  let found = list.order
  if (wanted && firstCodes) {
    const labels = (list.labels[ask.locale] ??= labelsOf(list, ask.locale))
    found = list.order.filter((g) => labels[firstCodes[g] as number]?.includes(wanted) ?? false)
  }
  const size = WHOLE_LIST.page
  const page = Math.min(ask.page, Math.max(1, Math.ceil(found.length / size)))
  const { head } = list
  return {
    dims: head.dims,
    has_series: head.has_series,
    measures: head.measures,
    rows: [...found.subarray((page - 1) * size, page * size)].map((g) => ({
      d: list.codes.map((codes, d) => list.keys[d]?.[codes[g] as number] ?? null),
      m: list.values.map((values) => orNull(values[g])),
      ...(list.blank[g] === 1 && { x: 1 as const }),
      r: list.place[firstCodes?.[g] as number] ?? 0,
    })),
    totals: head.totals,
    total: found.length,
    members: list.members,
    page,
    page_size: size,
    masked: list.masked,
    source_rows: head.source_rows,
    stamp: head.stamp,
  }
}
