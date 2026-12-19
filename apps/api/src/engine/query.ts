import {
  QUERY_LIMITS,
  type Aggregation,
  type ChartQuery,
  type QueryDim,
  type QueryMeasure,
  type QueryResult,
  type ResultDim,
  type ResultMeasure,
  type ResultRow,
} from '@dashboard/shared'
import { groupRows, hideSmallGroups, measureValues, peopleIn, type Grouping } from './aggregate.js'
import type { Members } from './members.js'
import { fieldOf, membersFor, selectRows, type EngineData } from './select.js'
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

/** Answer one chart's question from a snapshot. */
export function runQuery(data: EngineData, query: ChartQuery): QueryResult {
  const { measures } = query
  const dimSpecs: QueryDim[] = [...query.dims, ...(query.series ? [query.series] : [])]
  const members = dimSpecs.map((dim) => membersFor(data, dim))
  let rows = selectRows(data, query.filters)
  if (query.hide_empty && members.length > 0) {
    rows = rows.filter((row) => members.every((m) => m.codes[row] !== 0))
  }
  const sizes = members.map((m) => m.keys.length)
  const dimCodes: Codes[] = members.map((m) => m.codes)

  // Everything over the whole selection.
  const whole: Grouping = {
    count: rows.length > 0 ? 1 : 0,
    of: new Uint32Array(rows.length),
    codes: [],
  }
  const totals = measures.map((m) => measureValues(data, m, rows, whole)[0])
  const sourceRows = rows.length
  const crowd = data.people ? (peopleIn(data, rows, whole)[0] ?? 0) : 0
  const tooFew = Boolean(data.people) && crowd > 0 && crowd < (data.people?.min ?? 0)

  // One measure per member of one dimension, to rank the members.
  const known = new Map<string, Float64Array>()
  const valuesByMember = (d: number, index: number): Float64Array => {
    const key = `${d}:${index}`
    const found = known.get(key)
    if (found) return found
    const size = sizes[d] as number
    const out = new Float64Array(size).fill(NaN)
    const measure = measures[index] ?? measures[0]
    if (measure) {
      const groups = groupRows(rows, [{ codes: dimCodes[d] as Codes, size }])
      const values = measureValues(data, measure, rows, groups)
      const codes = groups.codes[0] as Uint32Array
      for (let g = 0; g < groups.count; g += 1) out[codes[g] as number] = values[g] as number
    }
    known.set(key, out)
    return out
  }

  // Keep the largest (or smallest) members; the rest goes or becomes "Lainnya".
  const first = members[0]
  let otherCode = -1
  let memberCount = 0
  if (first) {
    const present = new Uint8Array(first.keys.length)
    for (const row of rows) present[first.codes[row] as number] = 1
    for (const p of present) memberCount += p
    const { limit } = query
    if (limit && memberCount > limit.count) {
      const index = query.sort?.by === 'VALUE' ? query.sort.measure : 0
      const compare = byValue(valuesByMember(0, index), limit.from === 'TOP' ? -1 : 1)
      const order = [...present.keys()]
        .filter((code) => present[code])
        .sort((a, b) => compare(a, b) || (first.rank[a] as number) - (first.rank[b] as number))
      const kept = new Uint8Array(first.keys.length)
      for (const code of order.slice(0, limit.count)) kept[code] = 1
      if (limit.other) {
        otherCode = first.keys.length
        const codes = new Uint32Array(data.table.rows)
        for (const row of rows) {
          const code = first.codes[row] as number
          codes[row] = kept[code] ? code : otherCode
        }
        dimCodes[0] = codes
        sizes[0] = first.keys.length + 1
      } else rows = rows.filter((row) => kept[first.codes[row] as number] === 1)
      known.clear()
    }
  }

  const groups = groupRows(
    rows,
    dimCodes.map((codes, d) => ({ codes, size: sizes[d] as number })),
  )
  const values = measures.map((m) => measureValues(data, m, rows, groups))
  const people = data.people ? peopleIn(data, rows, groups) : null
  // A list of names without figures (the choices of a filter) simply leaves small groups out.
  const namesOnly = measures.length === 0
  const hidden =
    people && data.people && !namesOnly
      ? hideSmallGroups(people, groups.codes, data.people.min)
      : null
  const offered = (g: number) =>
    !namesOnly || !people || (people[g] as number) >= (data.people?.min ?? 0)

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
  const flatCompare = flat
    ? byValue(
        values[query.sort?.measure ?? 0] ?? (values[0] as Float64Array),
        query.sort?.dir === 'DESC' ? -1 : 1,
      )
    : null
  const order = Array.from({ length: groups.count }, (_, g) => g)
    .filter(offered)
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

  let masked = 0
  const out = order.slice(0, QUERY_LIMITS.rows).map((g): ResultRow => {
    const isHidden = hidden?.[g] === 1 || tooFew
    const isOther = otherCode >= 0 && groups.codes[0]?.[g] === otherCode
    if (isHidden) masked += 1
    return {
      d: members.map((m, d) =>
        isOther && d === 0 ? null : (m.keys[groups.codes[d]?.[g] as number] as string | null),
      ),
      m: values.map((v) => {
        const value = v[g] as number
        return isHidden || Number.isNaN(value) ? null : value
      }),
      ...(isHidden && { x: 1 as const }),
      ...(isOther && { o: 1 as const }),
    }
  })

  const result: QueryResult = {
    dims: dimSpecs.map((dim) => describeDim(data, dim)),
    has_series: Boolean(query.series),
    measures: measures.map((measure) => describeMeasure(data, measure)),
    rows: out,
    totals: totals.map((t) => (tooFew || t === undefined || Number.isNaN(t) ? null : t)),
    members: memberCount,
    masked,
    truncated: groups.count > QUERY_LIMITS.rows,
    source_rows: sourceRows,
    stamp: data.stamp,
  }
  measures.forEach((measure, index) => applyCalculation(result, measure, index))
  return result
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

const EMPTY_KEY = '\u0000'

/** Shares, running totals and changes, worked out on the finished table. */
function applyCalculation(result: QueryResult, measure: QueryMeasure, index: number): void {
  const { calc } = measure
  if (!calc) return
  const valueOf = (row: ResultRow) => row.m[index] ?? null
  if (calc === 'PERCENT_OF_TOTAL') {
    const total = result.totals[index] ?? null
    for (const row of result.rows) {
      const v = valueOf(row)
      row.m[index] = v === null || !total ? null : v / total
    }
    result.totals[index] = total === null ? null : 1
    return
  }
  if (calc === 'PERCENT_OF_GROUP') {
    // Share inside each member of the first dimension (across the colours).
    const key = (row: ResultRow) => `${row.o ?? 0}${row.d[0] ?? EMPTY_KEY}`
    const sums = new Map<string, number>()
    for (const row of result.rows) {
      sums.set(key(row), (sums.get(key(row)) ?? 0) + (valueOf(row) ?? 0))
    }
    for (const row of result.rows) {
      const v = valueOf(row)
      const sum = sums.get(key(row)) ?? 0
      row.m[index] = v === null || sum === 0 ? null : v / sum
    }
    result.totals[index] = null
    return
  }
  // Along the first dimension, separately for every combination of the others.
  const previous = new Map<string, number>()
  for (const row of result.rows) {
    const line = row.d
      .slice(1)
      .map((v) => v ?? EMPTY_KEY)
      .join('\u0001')
    const v = valueOf(row)
    const before = previous.get(line)
    if (calc === 'RUNNING_TOTAL') {
      const sum = (before ?? 0) + (v ?? 0)
      if (v !== null) previous.set(line, sum)
      row.m[index] = v === null && before === undefined ? null : sum
      continue
    }
    if (v !== null) previous.set(line, v)
    if (v === null || before === undefined) row.m[index] = null
    else if (calc === 'CHANGE') row.m[index] = v - before
    else row.m[index] = before === 0 ? null : (v - before) / Math.abs(before)
  }
  if (calc !== 'RUNNING_TOTAL') result.totals[index] = null
}
