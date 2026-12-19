import type { Aggregation, QueryMeasure } from '@dashboard/shared'
import { groupValues, rowColumn } from './evaluate.js'
import { membersOf } from './members.js'
import { cached, columnFor, fieldOf, membersFor, numbersFor, type EngineData } from './select.js'
import type { Codes } from './table.js'

export interface Grouping {
  count: number
  /** For every selected row, its group. */
  of: Uint32Array
  /** codes[d][g] = member of dimension d in group g. */
  codes: Uint32Array[]
}

const MAX_DENSE = 1 << 22

/** Put every selected row into the group of its members. */
export function groupRows(rows: Uint32Array, dims: { codes: Codes; size: number }[]): Grouping {
  const of = new Uint32Array(rows.length)
  if (dims.length === 0) return { count: rows.length > 0 ? 1 : 0, of, codes: [] }
  const product = dims.reduce((size, dim) => size * dim.size, 1)
  const firstRow: number[] = []
  const keyOf = (row: number) => {
    let key = 0
    for (const dim of dims) key = key * dim.size + (dim.codes[row] as number)
    return key
  }
  if (product <= MAX_DENSE) {
    const seen = new Uint32Array(product)
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i] as number
      const key = keyOf(row)
      let g = seen[key] as number
      if (g === 0) {
        firstRow.push(row)
        g = firstRow.length
        seen[key] = g
      }
      of[i] = g - 1
    }
  } else {
    // Beyond 2^53 combinations a number is no longer exact; a text key always is.
    const exact = product <= Number.MAX_SAFE_INTEGER
    const seen = new Map<number | string, number>()
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i] as number
      const key = exact ? keyOf(row) : dims.map((dim) => dim.codes[row]).join('|')
      let g = seen.get(key)
      if (g === undefined) {
        g = firstRow.length
        firstRow.push(row)
        seen.set(key, g)
      }
      of[i] = g
    }
  }
  return {
    count: firstRow.length,
    of,
    codes: dims.map((dim) => Uint32Array.from(firstRow, (row) => dim.codes[row] as number)),
  }
}

function countRows(groups: Grouping): Float64Array {
  const out = new Float64Array(groups.count)
  for (const g of groups.of) out[g] = (out[g] as number) + 1
  return out
}

function countMembers(
  distinct: boolean,
  codes: Codes,
  size: number,
  rows: Uint32Array,
  groups: Grouping,
): Float64Array {
  const { of, count } = groups
  const out = new Float64Array(count)
  const dense = count * size <= 1 << 26 ? new Uint8Array(distinct ? count * size : 0) : null
  const sparse = new Set<number>()
  for (let i = 0; i < of.length; i += 1) {
    const code = codes[rows[i] as number] as number
    if (code === 0) continue
    const g = of[i] as number
    if (distinct) {
      const at = g * size + code
      if (dense ? dense[at] === 1 : sparse.has(at)) continue
      if (dense) dense[at] = 1
      else sparse.add(at)
    }
    out[g] = (out[g] as number) + 1
  }
  return out
}

function median(values: Float64Array, rows: Uint32Array, groups: Grouping): Float64Array {
  const { of, count } = groups
  const start = new Uint32Array(count + 1)
  for (let i = 0; i < of.length; i += 1) {
    if (Number.isNaN(values[rows[i] as number] as number)) continue
    const at = (of[i] as number) + 1
    start[at] = (start[at] as number) + 1
  }
  for (let g = 0; g < count; g += 1) start[g + 1] = (start[g + 1] as number) + (start[g] as number)
  const sorted = new Float64Array(start[count] as number)
  const next = start.slice(0, count)
  for (let i = 0; i < of.length; i += 1) {
    const v = values[rows[i] as number] as number
    if (Number.isNaN(v)) continue
    const g = of[i] as number
    sorted[next[g] as number] = v
    next[g] = (next[g] as number) + 1
  }
  const out = new Float64Array(count)
  for (let g = 0; g < count; g += 1) {
    const part = sorted.subarray(start[g], start[g + 1]).sort()
    const half = part.length >> 1
    if (part.length === 0) out[g] = NaN
    else if (part.length % 2 === 1) out[g] = part[half] as number
    else out[g] = ((part[half - 1] as number) + (part[half] as number)) / 2
  }
  return out
}

function totalNumbers(
  agg: Aggregation,
  values: Float64Array,
  rows: Uint32Array,
  groups: Grouping,
): Float64Array {
  if (agg === 'MEDIAN') return median(values, rows, groups)
  const { of, count } = groups
  const out = new Float64Array(count)
  const filled = new Uint32Array(count)
  if (agg === 'MIN') out.fill(Infinity)
  if (agg === 'MAX') out.fill(-Infinity)
  for (let i = 0; i < of.length; i += 1) {
    const v = values[rows[i] as number] as number
    if (Number.isNaN(v)) continue
    const g = of[i] as number
    filled[g] = (filled[g] as number) + 1
    const now = out[g] as number
    if (agg === 'MIN') out[g] = Math.min(now, v)
    else if (agg === 'MAX') out[g] = Math.max(now, v)
    else out[g] = now + v
  }
  for (let g = 0; g < count; g += 1) {
    const n = filled[g] as number
    // Nothing filled in is "no data"; only a count can honestly be zero.
    if (agg === 'COUNT') out[g] = n
    else if (n === 0) out[g] = NaN
    else if (agg === 'AVG') out[g] = (out[g] as number) / n
  }
  return out
}

/** One measure for every group. */
export function measureValues(
  data: EngineData,
  measure: QueryMeasure,
  rows: Uint32Array,
  groups: Grouping,
): Float64Array {
  if (measure.field === null) return countRows(groups)
  const field = fieldOf(data, measure.field)
  if (field.formula?.aggregate) {
    return groupValues(field.formula.node, groups.count, (call) => {
      const argument = call.args[0]
      if (!argument) return countRows(groups)
      const column = cached(data.table, `formula:part:${JSON.stringify(argument)}`, () =>
        rowColumn(argument, data.table.rows, (id) => columnFor(data, id)),
      )
      const agg = call.fn as Aggregation
      if (column.kind === 'number' && agg !== 'COUNT_DISTINCT') {
        return totalNumbers(agg, column.values, rows, groups)
      }
      const members = membersOf(column, null)
      return countMembers(
        agg === 'COUNT_DISTINCT',
        members.codes,
        members.keys.length,
        rows,
        groups,
      )
    })
  }
  if (measure.agg === 'COUNT' || measure.agg === 'COUNT_DISTINCT') {
    const members = membersFor(data, { field: measure.field })
    return countMembers(
      measure.agg === 'COUNT_DISTINCT',
      members.codes,
      members.keys.length,
      rows,
      groups,
    )
  }
  return totalNumbers(measure.agg, numbersFor(data, measure.field), rows, groups)
}

/** How many people stand behind each group. */
export function peopleIn(data: EngineData, rows: Uint32Array, groups: Grouping): Float64Array {
  const key = data.people?.column
  const column = key ? data.table.columns.get(key) : undefined
  if (column?.kind !== 'number') return countRows(groups)
  return totalNumbers('SUM', column.values, rows, groups)
}

/**
 * Hide groups that are too small. Where exactly one group of a line is hidden, its number
 * could be worked out from the total, so the next smallest is hidden with it.
 */
export function hideSmallGroups(
  people: Float64Array,
  codes: Uint32Array[],
  min: number,
): Uint8Array {
  const hidden = new Uint8Array(people.length)
  let any = false
  people.forEach((n, g) => {
    if (n > 0 && n < min) {
      hidden[g] = 1
      any = true
    }
  })
  if (!any) return hidden
  const axes = Math.max(1, codes.length)
  const linesOf = (axis: number) => {
    const lines = new Map<string, number[]>()
    const others = codes.filter((_, d) => d !== axis)
    for (let g = 0; g < people.length; g += 1) {
      const line = others.map((c) => c[g]).join('|')
      const list = lines.get(line)
      if (list) list.push(g)
      else lines.set(line, [g])
    }
    return [...lines.values()]
  }
  const perAxis = Array.from({ length: axes }, (_, axis) => linesOf(axis))
  for (let pass = 0; pass < 20; pass += 1) {
    let changed = false
    for (const lines of perAxis) {
      for (const line of lines) {
        let count = 0
        let next = -1
        for (const g of line) {
          if (hidden[g]) count += 1
          else if ((people[g] as number) > 0) {
            if (next < 0 || (people[g] as number) < (people[next] as number)) next = g
          }
        }
        if (count === 1 && next >= 0) {
          hidden[next] = 1
          changed = true
        }
      }
    }
    if (!changed) break
  }
  return hidden
}
