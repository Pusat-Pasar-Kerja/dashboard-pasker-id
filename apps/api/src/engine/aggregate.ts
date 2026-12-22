import {
  PEOPLE_STEP,
  type Aggregation,
  type FormulaNode,
  type QueryMeasure,
} from '@dashboard/shared'
import { groupValues, rowColumn } from './evaluate.js'
import { membersOf, type Members } from './members.js'
import { asShare, countsPeople, filledIn, inFives, weightsOf } from './people.js'
import {
  cached,
  columnFor,
  fieldOf,
  membersFor,
  nameOf,
  QueryProblem,
  type EngineData,
} from './select.js'
import type { Codes, Column } from './table.js'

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

/** Rows with a value, or the people in those rows. */
function countFilled(
  column: Column,
  rows: Uint32Array,
  groups: Grouping,
  weight: Float64Array | null = null,
): Float64Array {
  const filled = filledIn(column)
  const out = new Float64Array(groups.count)
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i] as number
    if (!filled(row)) continue
    const g = groups.of[i] as number
    out[g] = (out[g] as number) + peopleOf(weight, row)
  }
  return out
}

/** People in one row; a number that is missing counts as one person, the least it can be. */
function peopleOf(weight: Float64Array | null, row: number): number {
  const n = weight ? (weight[row] as number) : 1
  return Number.isNaN(n) ? 1 : n
}

function countMembers(members: Members, rows: Uint32Array, groups: Grouping): Float64Array {
  const { of, count } = groups
  const { codes } = members
  const size = members.keys.length
  const out = new Float64Array(count)
  const dense = count * size <= 1 << 26 ? new Uint8Array(count * size) : null
  const sparse = new Set<number>()
  for (let i = 0; i < of.length; i += 1) {
    const code = codes[rows[i] as number] as number
    if (code === 0) continue
    const g = of[i] as number
    const at = g * size + code
    if (dense ? dense[at] === 1 : sparse.has(at)) continue
    if (dense) dense[at] = 1
    else sparse.add(at)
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

/**
 * The middle value when every row counts as often as its weight, such as a wage weighted by
 * openings: the first value, in rising order, at which the running weight reaches half of the
 * total. Two middle values are never averaged, so the answer is always a value that occurs.
 * Rows without a value or without a positive weight do not count.
 */
export function weightedMedian(
  values: Float64Array,
  weights: Float64Array,
  rows: Uint32Array,
  groups: Grouping,
): Float64Array {
  const { of, count } = groups
  const members: number[][] = Array.from({ length: count }, () => [])
  for (let i = 0; i < of.length; i += 1) {
    const row = rows[i] as number
    const w = weights[row] as number
    if (Number.isNaN(values[row] as number) || !(w > 0)) continue
    ;(members[of[i] as number] as number[]).push(row)
  }
  const out = new Float64Array(count).fill(NaN)
  for (let g = 0; g < count; g += 1) {
    const part = members[g] as number[]
    if (part.length === 0) continue
    part.sort((a, b) => (values[a] as number) - (values[b] as number))
    let total = 0
    for (const row of part) total += weights[row] as number
    let running = 0
    for (const row of part) {
      running += weights[row] as number
      if (running * 2 >= total) {
        out[g] = values[row] as number
        break
      }
    }
  }
  return out
}

function totalNumbers(
  agg: Exclude<Aggregation, 'COUNT' | 'COUNT_DISTINCT'>,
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
    if (n === 0) out[g] = NaN
    else if (agg === 'AVG') out[g] = (out[g] as number) / n
  }
  return out
}

/** How many people are in each group; NaN = nobody knows. */
export function peopleIn(data: EngineData, rows: Uint32Array, groups: Grouping): Float64Array {
  const weight = weightsOf(data)
  return weight ? totalNumbers('SUM', weight, rows, groups) : countRows(groups)
}

/** One measure for every group. */
export interface Figures {
  values: Float64Array
  /** Data about people: how many of them each figure speaks about. */
  people: Float64Array | null
  /** The figure as visitors get it, never finer than one person. */
  coarse: (value: number, people: number) => number
}

/** A column to total: a field of its own, or the inside of SUM( ) in a formula. */
interface Source {
  column: Column
  name: string
  /** Worked out per row, where 0 may mean "does not count": IF([kota] = 'A', [upah], 0). */
  calculated: boolean
  members: () => Members
}

const exact = (value: number) => value

/** How many people a total speaks about: not those without a value. */
function speakers(
  data: EngineData,
  agg: Aggregation,
  { column, name, calculated }: Source,
  rows: Uint32Array,
  groups: Grouping,
): { people: Float64Array; heads: boolean } {
  const weight = weightsOf(data)
  if (column.kind !== 'number' || (agg !== 'SUM' && agg !== 'AVG')) {
    return { people: countFilled(column, rows, groups, weight), heads: false }
  }
  const { values } = column
  const heads = countsPeople(data, name, values)
  if (!heads && !calculated) {
    return { people: countFilled(column, rows, groups, weight), heads }
  }
  const people = new Float64Array(groups.count)
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i] as number
    const v = values[row] as number
    if (Number.isNaN(v) || v === 0) continue
    const g = groups.of[i] as number
    people[g] = (people[g] as number) + (heads ? v : peopleOf(weight, row))
  }
  return { people, heads }
}

function totalOf(
  data: EngineData,
  agg: Aggregation,
  source: Source,
  rows: Uint32Array,
  groups: Grouping,
): Figures {
  const { column } = source
  // The smallest and the largest value always belong to one person.
  if (data.people && (agg === 'MIN' || agg === 'MAX')) {
    const values = new Float64Array(groups.count).fill(NaN)
    return { values, people: new Float64Array(groups.count), coarse: exact }
  }
  let values: Float64Array
  if (agg === 'COUNT') values = countFilled(column, rows, groups)
  else if (agg === 'COUNT_DISTINCT') values = countMembers(source.members(), rows, groups)
  else if (column.kind === 'number') values = totalNumbers(agg, column.values, rows, groups)
  else throw new QueryProblem('NOT_A_NUMBER', source.name)
  if (!data.people) return { values, people: null, coarse: exact }

  const { people, heads } = speakers(data, agg, source, rows, groups)
  let coarse: Figures['coarse'] = asShare(1)
  if (agg === 'COUNT' || (agg === 'SUM' && heads)) coarse = inFives
  // Part of everybody, such as 37 of 1,200: five people more or less must not show.
  else if (agg === 'AVG' && heads) coarse = asShare(PEOPLE_STEP)
  else if (agg === 'COUNT_DISTINCT') {
    // Nearly as many different values as people: the column numbers the people themselves.
    coarse = (value, n) => (value * 2 > n ? inFives(value) : value)
  }
  return { values, people, coarse }
}

/** A weighted middle value; about people it is treated like any other middle value. */
function weightedOf(
  data: EngineData,
  source: Source,
  weight: Source,
  rows: Uint32Array,
  groups: Grouping,
): Figures {
  if (source.column.kind !== 'number') throw new QueryProblem('NOT_A_NUMBER', source.name)
  if (weight.column.kind !== 'number') throw new QueryProblem('NOT_A_NUMBER', weight.name)
  const values = weightedMedian(source.column.values, weight.column.values, rows, groups)
  if (!data.people) return { values, people: null, coarse: exact }
  const { people } = speakers(data, 'MEDIAN', source, rows, groups)
  return { values, people, coarse: asShare(1) }
}

/** The smallest number of people behind any part of a formula. */
const fewest = (a: Float64Array | null, b: Float64Array): Float64Array =>
  a
    ? a.map((n, g) => {
        const m = b[g] as number
        return n === 0 ? m : m === 0 ? n : Math.min(n, m)
      })
    : b

export function figuresFor(
  data: EngineData,
  measure: QueryMeasure,
  rows: Uint32Array,
  groups: Grouping,
): Figures {
  const everybody = (): Figures => ({
    values: countRows(groups),
    people: data.people ? peopleIn(data, rows, groups) : null,
    coarse: data.people ? inFives : exact,
  })
  const { field: id } = measure
  if (id === null) return everybody()
  const field = fieldOf(data, id)
  if (!field.formula?.aggregate) {
    const source = {
      column: columnFor(data, id),
      name: nameOf(data, id),
      calculated: field.formula !== null,
      members: () => membersFor(data, { field: id }),
    }
    if (source.column.kind !== 'number' && !measure.agg.startsWith('COUNT')) {
      throw new QueryProblem('NOT_A_NUMBER', id)
    }
    return totalOf(data, measure.agg, source, rows, groups)
  }

  const sourceOf = (argument: FormulaNode): Source => {
    const name = `formula:${JSON.stringify(argument)}`
    const column = cached(data.table, name, () =>
      rowColumn(argument, data.table.rows, (inner) => columnFor(data, inner)),
    )
    const members = () => cached(data.table, `members::${name}`, () => membersOf(column, null))
    return { column, name, calculated: argument.t !== 'field', members }
  }

  let people: Float64Array | null = null
  const values = groupValues(field.formula.node, groups.count, (call) => {
    const [argument, weight] = call.args
    let part: Figures
    if (call.fn === 'WEIGHTED_MEDIAN' && argument && weight) {
      part = weightedOf(data, sourceOf(argument), sourceOf(weight), rows, groups)
    } else if (argument) {
      part = totalOf(data, call.fn as Aggregation, sourceOf(argument), rows, groups)
    } else part = everybody()
    if (!part.people) return part.values
    const speaking = part.people
    people = fewest(people, speaking)
    // Every part is rounded by itself, so subtracting two of them reveals nobody either.
    return data.people?.rounded
      ? part.values.map((v, g) => (Number.isNaN(v) ? v : part.coarse(v, speaking[g] as number)))
      : part.values
  })
  return { values, people, coarse: exact }
}
