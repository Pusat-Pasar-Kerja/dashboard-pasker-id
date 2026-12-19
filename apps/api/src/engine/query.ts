import {
  QUERY_LIMITS,
  type Aggregation,
  type Calculation,
  type ChartQuery,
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
import { hideSmallGroups, inFives, linesOf } from './people.js'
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
function byValue(values: Float64Array, sign: number) {
  return (a: number, b: number): number => {
    const x = values[a] as number
    const y = values[b] as number
    if (Number.isNaN(x) !== Number.isNaN(y)) return Number.isNaN(x) ? 1 : -1
    return Number.isNaN(x) ? 0 : (x - y) * sign
  }
}

const orNull = (value: number | undefined): number | null =>
  value === undefined || Number.isNaN(value) ? null : value

/** Answer one chart's question from a snapshot. */
export function runQuery(data: EngineData, query: ChartQuery): QueryResult {
  const { measures } = query
  const { people: rule } = data
  const dimSpecs: QueryDim[] = [...query.dims, ...(query.series ? [query.series] : [])]
  const members = dimSpecs.map((dim) => membersFor(data, dim))
  let rows = selectRows(data, query.filters)
  if (query.hide_empty && members.length > 0) {
    rows = rows.filter((row) => members.every((m) => m.codes[row] !== 0))
  }
  const sizes = members.map((m) => m.keys.length)
  const dimCodes: Codes[] = members.map((m) => m.codes)

  const seenAs =
    (figures: Figures) =>
    (value: number, people: number): number =>
      rule?.rounded && !Number.isNaN(value) ? figures.coarse(value, people) : value

  /** The figures of one way to group the rows, and which groups must stay hidden. */
  const work = (groups: Grouping, wanted: QueryMeasure[], dropped?: Uint8Array) => {
    const figures = wanted.map((m) => figuresFor(data, m, rows, groups))
    let known: number[][] | undefined
    const lines = () => (known ??= linesOf(groups.codes, groups.count))
    const gone = rule
      ? hideSmallGroups(peopleIn(data, rows, groups), lines, rule.min, dropped)
      : null
    const cells = figures.map((f): Cells => {
      const blank =
        rule && gone && f.people ? hideSmallGroups(f.people, lines, rule.min, gone) : null
      const seen = seenAs(f)
      const shown = f.values.map((v, g) => (blank?.[g] ? NaN : seen(v, f.people?.[g] ?? 0)))
      return { values: f.values, people: f.people, shown, blank, seen }
    })
    return { gone, cells }
  }

  // Everything over the whole selection.
  const whole: Grouping = {
    count: rows.length > 0 ? 1 : 0,
    of: new Uint32Array(rows.length),
    codes: [],
  }
  const totals = work(whole, measures).cells.map((cell) => orNull(cell.shown[0]))
  const result: QueryResult = {
    dims: dimSpecs.map((dim) => describeDim(data, dim)),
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
    if (!(crowd >= rule.min)) {
      return { ...result, totals: measures.map(() => null), source_rows: 0 }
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
  if (first) {
    const { limit } = query
    const alone = groupRows(rows, [{ codes: first.codes, size: first.keys.length }])
    const { gone } = work(alone, [])
    const codes = alone.codes[0] as Uint32Array
    const present = [...codes].filter((_, g) => !gone?.[g])
    result.members = present.length
    const small = alone.count - present.length
    if (limit && (alone.count > limit.count || (limit.other && small > 0))) {
      const index = query.sort?.by === 'VALUE' ? query.sort.measure : 0
      const compare = byValue(valuesByMember(0, index), limit.from === 'TOP' ? -1 : 1)
      present.sort((a, b) => compare(a, b) || (first.rank[a] as number) - (first.rank[b] as number))
      const kept = new Uint8Array(first.keys.length)
      for (const code of present.slice(0, limit.count)) kept[code] = 1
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
  const { gone, cells } = work(groups, measures, dropped)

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
  const courseOf = (calc: Calculation): Course => {
    const natural = kind === 'date' || (kind === 'number' && calc !== 'RUNNING_TOTAL')
    const place = new Float64Array(sizes[0] ?? 1).fill(Infinity)
    place.set(natural && first ? first.rank : (position[0] ?? []))
    return { place, loose: (code) => code === 0 || code === otherCode, min: rule?.min ?? 0 }
  }
  const final = measures.map(({ calc }, i) => {
    const cell = cells[i] as Cells
    if (!calc) return cell.shown
    const total = totals[i] ?? null
    if (calc === 'PERCENT_OF_TOTAL') totals[i] = total === null ? null : 1
    else if (calc !== 'RUNNING_TOTAL') totals[i] = null
    return calculate(calc, cell, groups, total, courseOf(calc))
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
  return result
}

/** Members a visitor may choose: those that exist and, about people, are large enough. */
export function offeredMembers(
  data: EngineData,
  dim: Pick<QueryDim, 'field' | 'grain'>,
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

function describeDim(data: EngineData, dim: QueryDim): ResultDim {
  const field = fieldOf(data, dim.field)
  return {
    field: field.id,
    label: dim.label || field.label,
    label_en: dim.label_en || (dim.label ? null : field.label_en),
    type: field.type,
    grain: dim.grain ?? null,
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
