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
  /** Least number of people; 0 = not about people. */
  min: number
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
    if (calc === 'RUNNING_TOTAL') runOn(line, cells, course.min, out)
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
 * Hidden groups join a running total only when they, and those still to come, are large enough
 * together. The last figure is then the true total, and no step gives a small group away.
 */
function runOn(line: number[], cells: Cells, min: number, out: Float64Array): void {
  const { values, blank, people, seen } = cells
  const peopleOf = (g: number) => people?.[g] || 0
  let ahead = 0
  for (const g of line) if (blank?.[g]) ahead += peopleOf(g)
  let sum = 0
  let count = 0
  let held = { value: 0, people: 0 }
  let started = false
  for (const g of line) {
    const v = values[g] as number
    if (blank?.[g]) {
      if (!Number.isNaN(v)) held.value += v
      held.people += peopleOf(g)
      ahead -= peopleOf(g)
      if (held.people < min || (ahead > 0 && ahead < min)) continue
      sum += held.value
      count += held.people
      held = { value: 0, people: 0 }
      continue
    }
    if (!Number.isNaN(v)) {
      sum += v
      count += peopleOf(g)
      started = true
    }
    if (started) out[g] = seen(sum, count)
  }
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
