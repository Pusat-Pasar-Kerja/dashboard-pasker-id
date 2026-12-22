import {
  QUERY_LIMITS,
  type Aggregation,
  type Calculation,
  type ChartQuery,
  type DateGrain,
  type QueryDim,
  type QueryMeasure,
  type QueryResult,
  type ResultDim,
  type ResultMeasure,
  type ResultRow,
} from '@dashboard/shared'
import { figuresFor, groupRows, peopleIn, type Figures, type Grouping } from './aggregate.js'
import { calculate, type Cells, type Course } from './calculate.js'
import type { Members } from './members.js'
import { hideSmallGroups, inFives, leanedOn, linesOf, weightsOf } from './people.js'
import {
  cached,
  columnFor,
  fieldOf,
  membersFor,
  nameOf,
  selectRows,
  type EngineData,
} from './select.js'
import type { Codes } from './table.js'

const ADDITIVE = new Set<Aggregation>(['SUM', 'COUNT'])

/** Empty values last, then by size in the wanted direction. */
export function byValue(values: Float64Array, sign: number) {
  return (a: number, b: number): number => {
    const x = values[a] as number
    const y = values[b] as number
    if (Number.isNaN(x) !== Number.isNaN(y)) return Number.isNaN(x) ? 1 : -1
    return Number.isNaN(x) ? 0 : (x - y) * sign
  }
}

export const orNull = (value: number | undefined): number | null =>
  value === undefined || Number.isNaN(value) ? null : value

/**
 * AUTO as a grain: months when every date of the selected rows lies in one calendar year,
 * years otherwise (also when there is no date at all).
 */
export function autoGrain(data: EngineData, field: string, rows: Uint32Array): DateGrain {
  const { codes } = membersFor(data, { field, grain: 'YEAR' })
  let year = 0
  for (const row of rows) {
    const code = codes[row] as number
    if (code === 0) continue
    if (year === 0) year = code
    else if (code !== year) return 'YEAR'
  }
  return year === 0 ? 'YEAR' : 'MONTH'
}

/** The grain a dimension is grouped by, once AUTO has looked at the rows. */
const grainOf = (data: EngineData, dim: QueryDim, rows: Uint32Array): DateGrain | undefined =>
  dim.grain === 'AUTO' ? autoGrain(data, dim.field, rows) : dim.grain

/** What stays hidden, by group or by member: for the people, and for every measure. */
interface Hidden {
  people: Uint8Array
  measures: Uint8Array[]
}

/** Answer one chart's question from a snapshot. */
export function runQuery(data: EngineData, query: ChartQuery): QueryResult {
  return solve(data, query, false).result
}

/** What the whole list of a chart has to agree with: the chart as it was worked out. */
export interface Inside {
  /** The selection, before members were cut. */
  rows: Uint32Array
  members: Members[]
  /** First members as the limit ranks them; those hidden on their own come last. */
  ranking: number[]
  /** First members the chart keeps; null = nothing was cut. */
  kept: Uint8Array | null
  /** First members hidden on their own, without the other dimensions; null = none. */
  alone: Uint8Array | null
  groups: Grouping
  gone: Uint8Array | null
  cells: Cells[]
  /** Hidden groups that protect somebody, for the people and for every measure. */
  leaned: { people: Uint8Array | null; measures: (Uint8Array | null)[] }
  isOther: (g: number) => boolean
  /** Every measure over the whole selection, before any calculation. */
  totals: (number | null)[]
  /** Order of the members of every dimension in the chart. */
  position: Float64Array[]
}

/** The chart, and with `list` what its whole list has to agree with. */
export function solve(
  data: EngineData,
  query: ChartQuery,
  list: boolean,
): { result: QueryResult; inside: Inside | null } {
  const { measures } = query
  const { people: rule } = data
  const dimSpecs: QueryDim[] = [...query.dims, ...(query.series ? [query.series] : [])]
  let rows = selectRows(data, query.filters)
  const grains = dimSpecs.map((dim) => grainOf(data, dim, rows))
  const members = dimSpecs.map((dim, d) => membersFor(data, { field: dim.field, grain: grains[d] }))
  if (query.hide_empty && members.length > 0) {
    rows = rows.filter((row) => members.every((m) => m.codes[row] !== 0))
  }
  const selected = rows
  const sizes = members.map((m) => m.keys.length)
  const dimCodes: Codes[] = members.map((m) => m.codes)

  const seenAs =
    (figures: Figures) =>
    (value: number, people: number): number =>
      rule?.rounded && !Number.isNaN(value) ? figures.coarse(value, people) : value

  /**
   * The figures of one way to group the rows, and which groups must stay hidden. `alike` =
   * groups hidden beforehand that protect like small ones.
   */
  const work = (groups: Grouping, wanted: QueryMeasure[], dropped?: Uint8Array, alike?: Hidden) => {
    // A measure with a calculation has the figures of the plain one: they are worked out once.
    const once = new Map<string, Figures>()
    const figures = wanted.map((m) => {
      const key = JSON.stringify([m.field, m.agg])
      const found = once.get(key) ?? figuresFor(data, m, rows, groups)
      once.set(key, found)
      return found
    })
    let known: number[][] | undefined
    const lines = () => (known ??= linesOf(groups.codes, groups.count))
    const crowd = rule ? peopleIn(data, rows, groups) : null
    const likeOf = (hidden: Uint8Array | undefined) =>
      hidden && { hidden, shown: new Uint8Array(groups.count) }
    const like = likeOf(alike?.people)
    // Two fields beside the chart by each: a group alone in a line is told by one of those.
    const two = groups.codes.length === 2 && Boolean(alike)
    const gone = rule && crowd ? hideSmallGroups(crowd, lines, rule.min, dropped, like, two) : null
    const likes = figures.map((_, i) => likeOf(alike?.measures[i]))
    const cells = figures.map((f, i): Cells => {
      const blank =
        rule && gone && f.people
          ? hideSmallGroups(f.people, lines, rule.min, gone, likes[i], two)
          : null
      const seen = seenAs(f)
      const shown = f.values.map((v, g) => (blank?.[g] ? NaN : seen(v, f.people?.[g] ?? 0)))
      return { values: f.values, people: f.people, shown, blank, seen }
    })
    /** Which hidden groups protect somebody; only the whole list asks. */
    const leaned = () => ({
      people:
        rule && crowd && gone ? leanedOn(crowd, lines(), rule.min, gone, dropped, like) : null,
      measures: cells.map((cell, i) =>
        rule && gone && cell.people && cell.blank
          ? leanedOn(cell.people, lines(), rule.min, cell.blank, gone, likes[i])
          : null,
      ),
    })
    return { gone, cells, leaned }
  }

  // Everything over the whole selection.
  const whole: Grouping = {
    count: rows.length > 0 ? 1 : 0,
    of: new Uint32Array(rows.length),
    codes: [],
  }
  const wholeCells = work(whole, measures).cells
  const totals = wholeCells.map((cell) => orNull(cell.shown[0]))
  const result: QueryResult = {
    dims: dimSpecs.map((dim, d) => describeDim(data, dim, grains[d])),
    has_series: Boolean(query.series),
    measures: measures.map((measure) => describeMeasure(data, measure)),
    rows: [],
    totals,
    members: 0,
    masked: 0,
    truncated: false,
    source_rows: rows.length,
    stamp: data.stamp,
  }
  if (rule) {
    const crowd = peopleIn(data, rows, whole)[0] ?? 0
    // Nobody and a handful of people get the same answer: asking does not tell them apart.
    // Neither does AUTO, which would say whether the few dates lie in one year.
    if (!(crowd >= rule.min)) {
      const dims = dimSpecs.map((dim, d) =>
        describeDim(data, dim, dim.grain === 'AUTO' ? 'YEAR' : grains[d]),
      )
      return {
        result: { ...result, dims, totals: measures.map(() => null), source_rows: 0 },
        inside: null,
      }
    }
    if (rule.rounded) result.source_rows = Math.max(inFives(rows.length), 1)
  }

  // One measure per member of one dimension, as it may be shown, to rank the members.
  const ranked = new Map<string, Float64Array>()
  const valuesByMember = (d: number, index: number): Float64Array => {
    const key = `${d}:${index}`
    const found = ranked.get(key)
    if (found) return found
    const size = sizes[d] as number
    const out = new Float64Array(size).fill(NaN)
    const measure = measures[index] ?? measures[0]
    if (measure) {
      const groups = groupRows(rows, [{ codes: dimCodes[d] as Codes, size }])
      const shown = work(groups, [measure]).cells[0]?.shown
      groups.codes[0]?.forEach((code, g) => {
        out[code] = shown?.[g] ?? NaN
      })
    }
    ranked.set(key, out)
    return out
  }

  // Keep the largest (or smallest) members; the rest goes or becomes "Lainnya".
  const first = members[0]
  let otherCode = -1
  // About people, members that do not fit stay in the sums: what is left out must be large enough.
  let silent = false
  let unnamed = 0
  let ranking: number[] = []
  let keptMembers: Uint8Array | null = null
  let hiddenAlone: Uint8Array | null = null
  // About people, what a chart by any one dimension alone hides stays hidden in this one.
  const protect = Boolean(rule && rule.min > 0)
  const split = protect && members.length > 1
  const apart: (Hidden | undefined)[] = []
  const apartOf = (m: Members, alone: Grouping, gone: Uint8Array | null, cells: Cells[]) => {
    const codes = alone.codes[0] as Uint32Array
    const byMember = (hidden: Uint8Array | null) => {
      const out = new Uint8Array(m.keys.length)
      codes.forEach((code, g) => {
        if (hidden?.[g]) out[code] = 1
      })
      return out
    }
    return { people: byMember(gone), measures: cells.map((cell) => byMember(cell.blank)) }
  }
  if (split) {
    members.forEach((m, d) => {
      if (d === 0) return
      const alone = groupRows(rows, [{ codes: m.codes, size: m.keys.length }])
      const { gone, cells } = work(alone, measures)
      apart[d] = apartOf(m, alone, gone, cells)
    })
  }
  if (first) {
    const { limit } = query
    const alone = groupRows(rows, [{ codes: first.codes, size: first.keys.length }])
    const { gone, cells: aloneCells } = work(alone, split ? measures : [])
    if (split) apart[0] = apartOf(first, alone, gone, aloneCells)
    const codes = alone.codes[0] as Uint32Array
    if (gone?.includes(1)) {
      const hidden = new Uint8Array(first.keys.length)
      codes.forEach((code, g) => {
        if (gone[g]) hidden[code] = 1
      })
      hiddenAlone = hidden
    }
    const present = [...codes].filter((_, g) => !gone?.[g])
    result.members = present.length
    const small = alone.count - present.length
    const cuts = limit && (alone.count > limit.count || (limit.other && small > 0))
    if (cuts || list) {
      const index = query.sort?.by === 'VALUE' ? query.sort.measure : 0
      const compare = byValue(valuesByMember(0, index), limit?.from === 'BOTTOM' ? 1 : -1)
      const natural = (a: number, b: number) =>
        (first.rank[a] as number) - (first.rank[b] as number)
      present.sort((a, b) => compare(a, b) || natural(a, b))
      // Members hidden on their own go last; none of their groups is shown anywhere.
      ranking = [...present, ...[...codes].filter((_, g) => gone?.[g]).sort(natural)]
    }
    if (limit && cuts) {
      const kept = new Uint8Array(first.keys.length)
      for (const code of present.slice(0, limit.count)) kept[code] = 1
      keptMembers = kept
      if (limit.other || rule) {
        silent = !limit.other
        if (silent) unnamed = small
        otherCode = first.keys.length
        const joined = new Uint32Array(data.table.rows)
        for (const row of rows) {
          const code = first.codes[row] as number
          joined[row] = kept[code] ? code : otherCode
        }
        dimCodes[0] = joined
        sizes[0] = first.keys.length + 1
      } else rows = rows.filter((row) => kept[first.codes[row] as number] === 1)
      ranked.clear()
    }
  }

  const groups = groupRows(
    rows,
    dimCodes.map((codes, d) => ({ codes, size: sizes[d] as number })),
  )
  const isOther = (g: number) => otherCode >= 0 && groups.codes[0]?.[g] === otherCode
  const dropped = silent
    ? Uint8Array.from({ length: groups.count }, (_, g) => (isOther(g) ? 1 : 0))
    : undefined

  /**
   * The groups of members that a chart by their dimension alone hides, also a "Lainnya" that
   * holds nothing else: they stay hidden beside every other member, and protect like small ones,
   * as their parts would add up to what that chart hides. `dims` = the dimension of every code of
   * the grouping; `codeAt` = the member of a group in one of them, -1 = none.
   */
  function alikeIn(grouping: Grouping, dims: number[], codeAt: (k: number, g: number) => number) {
    const mark = (pick: (a: Hidden) => Uint8Array | undefined) =>
      Uint8Array.from({ length: grouping.count }, (_, g) =>
        dims.some((d, k) => {
          const code = codeAt(k, g)
          const hidden = apart[d] && pick(apart[d])
          return code >= 0 && hidden?.[code] === 1
        })
          ? 1
          : 0,
      )
    return {
      people: mark((a) => a.people),
      measures: measures.map((_, i) => mark((a) => a.measures[i])),
    }
  }
  // The one member in every "Lainnya"; -1 = more than one. Rows of nobody do not count.
  const only = new Int32Array(groups.count).fill(-2)
  if (split && first && otherCode >= 0) {
    const weight = weightsOf(data)
    rows.forEach((row, i) => {
      const g = groups.of[i] as number
      if (!isOther(g) || (weight && !((weight[row] as number) > 0))) return
      const code = first.codes[row] as number
      const seen = only[g] as number
      only[g] = seen === -2 || seen === code ? code : -1
    })
  }
  const codeIn = (k: number, g: number): number =>
    k === 0 && isOther(g) ? (only[g] as number) : (groups.codes[k]?.[g] as number)
  const every = members.map((_, d) => d)
  const alike = split ? alikeIn(groups, every, codeIn) : undefined
  const { gone, cells, leaned } = work(groups, measures, dropped, alike)

  /**
   * Whether a running total may end on the true total of its line: only where a chart by the
   * other dimensions shows that total. Otherwise the end would give it away.
   */
  let others: { to: Uint32Array; cells: Cells[] } | undefined
  const endsFor = (i: number): ((g: number) => boolean) => {
    if (!protect) return () => true
    if (members.length < 2) {
      const open = !wholeCells[i]?.blank?.[0]
      return () => open
    }
    if (members.length === 2) {
      const hidden = apart[1]?.measures[i]
      const codes = groups.codes[1] as Uint32Array
      return (g) => !hidden?.[codes[g] as number]
    }
    others ??= (() => {
      const rest = dimCodes.slice(1).map((codes, k) => ({ codes, size: sizes[k + 1] as number }))
      const grouping = groupRows(rows, rest)
      const restDims = rest.map((_, k) => k + 1)
      const like = alikeIn(grouping, restDims, (k, g) => grouping.codes[k]?.[g] as number)
      const to = new Uint32Array(groups.count)
      rows.forEach((_, r) => {
        to[groups.of[r] as number] = grouping.of[r] as number
      })
      return { to, cells: work(grouping, measures, undefined, like).cells }
    })()
    const { to, cells: rest } = others
    const blank = rest[i]?.blank
    return (g) => !blank?.[to[g] as number]
  }

  const position = members.map((m, d) => memberOrder(m, d))
  function memberOrder(m: Members, d: number): Float64Array {
    const isSeries = Boolean(query.series) && d === members.length - 1
    const spec = isSeries ? query.series_sort : d === 0 ? query.sort : undefined
    const sign = spec?.dir === 'DESC' ? -1 : 1
    const rank = new Float64Array(sizes[d] as number)
    rank.set(m.rank)
    if (spec?.by === 'VALUE') {
      const compare = byValue(valuesByMember(d, spec.measure), sign)
      ;[...m.keys.keys()]
        .sort((a, b) => compare(a, b) || (m.rank[a] as number) - (m.rank[b] as number))
        .forEach((code, i) => {
          rank[code] = i
        })
    } else if (spec?.by === 'CUSTOM') {
      const wanted = new Map((spec.order ?? []).map((key, i) => [key, i - 1e9]))
      m.keys.forEach((key, code) => {
        rank[code] = wanted.get(key) ?? (m.rank[code] as number)
      })
    } else if (sign < 0) {
      for (let code = 1; code < m.keys.length; code += 1) rank[code] = -(m.rank[code] as number)
    }
    if (d === 0 && otherCode >= 0) rank[otherCode] = Infinity
    return rank
  }

  // A plain table sorted by a figure is sorted row by row, not member by member.
  const flat = query.sort?.by === 'VALUE' && query.dims.length > 1 && !query.series
  const flatCells = flat ? (cells[query.sort?.measure ?? 0] ?? cells[0]) : undefined
  const flatCompare = flatCells && byValue(flatCells.shown, query.sort?.dir === 'DESC' ? -1 : 1)
  const order = Array.from({ length: groups.count }, (_, g) => g)
    .filter((g) => !gone?.[g])
    .sort((a, b) => {
      const difference = flatCompare?.(a, b) ?? 0
      if (difference !== 0) return difference
      for (let d = 0; d < position.length; d += 1) {
        const rank = position[d] as Float64Array
        const codes = groups.codes[d] as Uint32Array
        const x = rank[codes[a] as number] as number
        const y = rank[codes[b] as number] as number
        if (x !== y) return x < y ? -1 : 1
      }
      return 0
    })

  const kind = query.dims[0] && columnFor(data, query.dims[0].field).kind
  /** Changes follow time, whatever the order on the screen; so do running totals over dates. */
  const courseOf = (calc: Calculation, i: number): Course => {
    const natural = kind === 'date' || (kind === 'number' && calc !== 'RUNNING_TOTAL')
    const place = new Float64Array(sizes[0] ?? 1).fill(Infinity)
    place.set(natural && first ? first.rank : (position[0] ?? []))
    const ends = calc === 'RUNNING_TOTAL' ? endsFor(i) : () => true
    return { place, loose: (code) => code === 0 || code === otherCode, ends }
  }
  const plain = [...totals]
  const final = measures.map(({ calc }, i) => {
    const cell = cells[i] as Cells
    if (!calc) return cell.shown
    const total = totals[i] ?? null
    if (calc === 'PERCENT_OF_TOTAL') totals[i] = total === null ? null : 1
    else if (calc !== 'RUNNING_TOTAL') totals[i] = null
    return calculate(calc, cell, groups, total, courseOf(calc, i))
  })

  result.rows = order.slice(0, QUERY_LIMITS.rows).map((g): ResultRow => ({
    d: members.map((m, d) =>
      isOther(g) && d === 0 ? null : (m.keys[groups.codes[d]?.[g] as number] as string | null),
    ),
    m: final.map((values) => orNull(values[g])),
    ...(cells.some((cell) => cell.blank?.[g]) && { x: 1 as const }),
    ...(isOther(g) && { o: 1 as const }),
  }))
  const cut = dropped?.reduce((n, d) => n + d, 0) ?? 0
  result.masked = unnamed + groups.count - order.length - cut
  result.truncated = order.length > QUERY_LIMITS.rows
  return {
    result,
    inside: list
      ? {
          rows: selected,
          members,
          ranking,
          kept: keptMembers,
          alone: hiddenAlone,
          groups,
          gone,
          cells,
          leaned: leaned(),
          isOther,
          totals: plain,
          position,
        }
      : null,
  }
}

/** Members a visitor may choose: those that exist and, about people, are large enough. */
export function offeredMembers(
  data: EngineData,
  dim: { field: string; grain?: DateGrain },
): ReadonlySet<string | null> {
  const members = membersFor(data, dim)
  const { people: rule } = data
  const name = JSON.stringify([nameOf(data, dim.field), dim.grain, rule?.column, rule?.min])
  return cached(data.table, `offered:${name}`, () => {
    if (!rule) return new Set(members.keys)
    const rows = Uint32Array.from({ length: data.table.rows }, (_, row) => row)
    const groups = groupRows(rows, [{ codes: members.codes, size: members.keys.length }])
    const hidden = hideSmallGroups(
      peopleIn(data, rows, groups),
      () => linesOf(groups.codes, groups.count),
      rule.min,
    )
    const out = new Set<string | null>()
    groups.codes[0]?.forEach((code, g) => {
      if (!hidden[g]) out.add(members.keys[code] as string | null)
    })
    return out
  })
}

function describeDim(data: EngineData, dim: QueryDim, grain: DateGrain | undefined): ResultDim {
  const field = fieldOf(data, dim.field)
  return {
    field: field.id,
    label: dim.label || field.label,
    label_en: dim.label_en || (dim.label ? null : field.label_en),
    type: field.type,
    grain: grain ?? null,
    ...(dim.grain === 'AUTO' && { auto: true as const }),
  }
}

function describeMeasure(data: EngineData, measure: QueryMeasure): ResultMeasure {
  const field = measure.field === null ? null : fieldOf(data, measure.field)
  const formula = Boolean(field?.formula?.aggregate)
  const percent =
    measure.calc === 'PERCENT_OF_TOTAL' ||
    measure.calc === 'PERCENT_OF_GROUP' ||
    measure.calc === 'CHANGE_PERCENT'
  return {
    label: measure.label || field?.label || '',
    label_en: measure.label_en || (measure.label ? null : (field?.label_en ?? null)),
    agg: formula ? 'FORMULA' : measure.agg,
    field: measure.field,
    calc: measure.calc ?? null,
    format: measure.format ?? (percent ? { style: 'PERCENT' } : (field?.format ?? {})),
    additive: !formula && ADDITIVE.has(measure.field === null ? 'COUNT' : measure.agg),
  }
}
