import type { Calculation } from '@dashboard/shared'
import type { Grouping } from './aggregate.js'

/** One measure over every group, the hidden ones included. */
export interface Cells {
  /** Exact figures. */
  values: Float64Array
  /** As they may be shown; NaN = nothing to show. */
  shown: Float64Array
  /** 1 = too few people to be shown. */
  blank: Uint8Array | null
  people: Float64Array | null
  /** Rounds a sum of exact figures for whoever is asking. */
  seen: (value: number, people: number) => number
}

export interface Course {
  /** Place of every member of the first dimension; totals run on and changes look back along it. */
  place: Float64Array
  /** Members without a place in time: no value, or "Lainnya". */
  loose: (code: number) => boolean
  /**
   * Whether the line through a group may end on its true total, hidden groups included: a chart
   * by the other dimensions would show that total.
   */
  ends: (g: number) => boolean
}

/** Shares, running totals and changes, worked out before small groups and long tails drop out. */
export function calculate(
  calc: Calculation,
  cells: Cells,
  groups: Grouping,
  total: number | null,
  course: Course,
): Float64Array {
  const { shown } = cells
  if (calc === 'PERCENT_OF_TOTAL') return shown.map((v) => (total ? v / total : NaN))
  const first = groups.codes[0]
  const codeOf = (g: number) => first?.[g] ?? 0

  if (calc === 'PERCENT_OF_GROUP') {
    // Share inside each member of the first dimension (across the colours).
    const sums = new Map<number, { value: number; people: number }>()
    cells.values.forEach((v, g) => {
      const sum = sums.get(codeOf(g)) ?? { value: 0, people: 0 }
      if (!Number.isNaN(v)) sum.value += v
      sum.people += cells.people?.[g] || 0
      sums.set(codeOf(g), sum)
    })
    return shown.map((v, g) => {
      const sum = sums.get(codeOf(g))
      const whole = sum ? cells.seen(sum.value, sum.people) : 0
      return whole === 0 ? NaN : v / whole
    })
  }

  const out = new Float64Array(groups.count).fill(NaN)
  for (const line of linesAlong(groups, course.place)) {
    if (calc === 'RUNNING_TOTAL') runOn(line, cells, course.ends(line[0] as number), out)
    else lookBack(calc, line, cells, (g) => course.loose(codeOf(g)), out)
  }
  return out
}

/** The groups along the first dimension, separately for every combination of the others. */
function linesAlong(groups: Grouping, place: Float64Array): number[][] {
  const [first, ...others] = groups.codes
  const lines = new Map<string, number[]>()
  for (let g = 0; g < groups.count; g += 1) {
    const key = others.map((codes) => codes[g]).join('|')
    const line = lines.get(key)
    if (line) line.push(g)
    else lines.set(key, [g])
  }
  const at = (g: number) => (first ? (place[first[g] as number] as number) : 0)
  return [...lines.values()].map((line) =>
    line.sort((a, b) => (at(a) === at(b) ? a - b : at(a) < at(b) ? -1 : 1)),
  )
}

/**
 * A running total is true or not shown at all. From the first hidden group of a line on, a point
 * would either leave that group out, a wrong figure, or tell what it holds; so it shows nothing.
 * Only the last point shows the true total of the line, and only where a chart by the other
 * dimensions shows that total too.
 */
function runOn(line: number[], cells: Cells, ends: boolean, out: Float64Array): void {
  const { values, blank, people, seen } = cells
  const peopleOf = (g: number) => people?.[g] || 0
  let sum = 0
  let count = 0
  let started = false
  let broken = false
  line.forEach((g, i) => {
    const v = values[g] as number
    if (!Number.isNaN(v)) {
      sum += v
      count += peopleOf(g)
      started = true
    }
    if (blank?.[g]) {
      broken = true
      return
    }
    if (broken && !(ends && i === line.length - 1)) return
    if (started) out[g] = seen(sum, count)
  })
}

/** Difference with the period before; unknown when that one is hidden. */
function lookBack(
  calc: 'CHANGE' | 'CHANGE_PERCENT',
  line: number[],
  { shown, blank }: Cells,
  loose: (g: number) => boolean,
  out: Float64Array,
): void {
  let before = NaN
  for (const g of line) {
    if (loose(g)) continue
    const now = shown[g] as number
    if (blank?.[g]) before = NaN
    else if (!Number.isNaN(now)) {
      const change = now - before
      out[g] = calc === 'CHANGE' ? change : before === 0 ? NaN : change / Math.abs(before)
      before = now
    }
  }
}
