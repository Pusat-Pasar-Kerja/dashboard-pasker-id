import { PEOPLE_STEP } from '@dashboard/shared'
import { cached, type EngineData } from './select.js'
import { NO_DAY, type Column } from './table.js'

/**
 * Rules for data about people. A figure is shown when at least `min` people stand behind it,
 * and never when it could be worked out from the figures around it.
 */

/** How many people each row stands for; null = every row is one person. */
export function weightsOf(data: EngineData): Float64Array | null {
  const key = data.people?.column
  const column = key ? data.table.columns.get(key) : undefined
  return column?.kind === 'number' ? column.values : null
}

export function filledIn(column: Column): (row: number) => boolean {
  if (column.kind === 'text') {
    const { codes } = column
    return (row) => codes[row] !== 0
  }
  if (column.kind === 'number') {
    const { values } = column
    return (row) => !Number.isNaN(values[row] as number)
  }
  const { days } = column
  return (row) => days[row] !== NO_DAY
}

/**
 * Whole numbers that never exceed the people of their row count people themselves: the women
 * among the applicants, or a yes written as 1.
 */
export function countsPeople(data: EngineData, name: string, values: Float64Array): boolean {
  return cached(data.table, `heads:${data.people?.column ?? ''}:${name}`, () => {
    const weight = weightsOf(data)
    return values.every((v, row) => {
      const most = weight ? (weight[row] as number) : 1
      return Number.isNaN(v) || Number.isNaN(most) || (Number.isInteger(v) && v >= 0 && v <= most)
    })
  })
}

/** Groups that differ in one dimension only, for every dimension: each list adds up to a total. */
export function linesOf(codes: Uint32Array[], count: number): number[][] {
  const out: number[][] = []
  for (let axis = 0; axis < Math.max(1, codes.length); axis += 1) {
    const others = codes.filter((_, d) => d !== axis)
    const bases = others.map((c) => c.reduce((high, code) => Math.max(high, code), 0) + 1)
    // Beyond 2^53 combinations a number is no longer exact; a text key always is.
    const exact = bases.reduce((size, base) => size * base, 1) <= Number.MAX_SAFE_INTEGER
    const lines = new Map<number | string, number[]>()
    for (let g = 0; g < count; g += 1) {
      const key = exact
        ? others.reduce((sum, c, i) => sum * (bases[i] as number) + (c[g] as number), 0)
        : others.map((c) => c[g]).join('|')
      const line = lines.get(key)
      if (line) line.push(g)
      else lines.set(key, [g])
    }
    for (const line of lines.values()) out.push(line)
  }
  return out
}

/**
 * Which groups stay hidden: those that are too small or of unknown size, and then the next
 * smallest of every line until at least two are hidden that hold `min` people together.
 * Otherwise a total minus the visible figures would give the hidden one away, if not in this
 * line then in the one that crosses it. `already` = groups left out for another reason.
 *
 * `like` makes the answer agree with another one about the same groups, such as the whole
 * list behind a chart: what that one hides stays hidden (and protects like a small group,
 * never as harmless), and what it shows cannot be hidden to protect anybody any more.
 *
 * With `twoFields`, a group alone in a line is never picked: the total of that line is a chart
 * by the other field, which shows it unless `like` hides the group already. With more fields
 * that total belongs to a chart by two or more, which often hides it: there hiding does protect.
 */
export function hideSmallGroups(
  people: Float64Array,
  lines: () => number[][],
  min: number,
  already?: Uint8Array,
  like?: { hidden: Uint8Array; shown: Uint8Array },
  twoFields = false,
): Uint8Array {
  const hidden = already ? already.slice() : new Uint8Array(people.length)
  like?.hidden.forEach((h, g) => {
    if (h) hidden[g] = 1
  })
  // 0 = exact figures, an administrator's call: no group is too small, not even an unknown one.
  if (min <= 0) return hidden
  let any = false
  people.forEach((n, g) => {
    if (n !== 0 && !(n >= min)) hidden[g] = 1
    if (hidden[g]) any = true
  })
  if (!any) return hidden
  const all = lines()
  // Hiding a group that is alone in a line protects nobody where the line's total tells it.
  const told = new Uint8Array(people.length)
  if (twoFields) {
    for (const line of all) {
      const filled = line.filter((g) => people[g] !== 0)
      if (filled.length === 1) told[filled[0] as number] = 1
    }
  }
  for (let changed = true; changed;) {
    changed = false
    for (const line of all) {
      let held = 0
      let holes = 0
      let harmless = true
      for (const g of line) {
        const n = people[g] as number
        if (!hidden[g] || n === 0) continue
        holes += 1
        if (n > 0) held += n
        // Left out, but large enough to be known: it protects nobody by itself.
        if (!already?.[g] || like?.hidden[g] || !(n >= min)) harmless = false
      }
      const enough = () => held >= min && (holes > 1 || harmless)
      if (holes === 0 || enough()) continue
      const next = line
        .filter((g) => !hidden[g] && !like?.shown[g] && !told[g] && (people[g] as number) > 0)
        .sort((a, b) => (people[a] as number) - (people[b] as number))
      for (const g of next) {
        if (enough()) break
        hidden[g] = 1
        holes += 1
        held += people[g] as number
        changed = true
      }
    }
  }
  return hidden
}

/**
 * The hidden groups that protect somebody, as hideSmallGroups left them: those in a line where
 * some hidden group is not harmless. What the others hold may come out without harm.
 */
export function leanedOn(
  people: Float64Array,
  lines: number[][],
  min: number,
  hidden: Uint8Array,
  already?: Uint8Array,
  like?: { hidden: Uint8Array },
): Uint8Array {
  const out = new Uint8Array(people.length)
  if (min <= 0) return out
  for (const line of lines) {
    const holes = line.filter((g) => hidden[g] && people[g] !== 0)
    const harmless = holes.every(
      (g) => already?.[g] && !like?.hidden[g] && (people[g] as number) >= min,
    )
    if (!harmless) for (const g of holes) out[g] = 1
  }
  return out
}

// ---------------------------------------------------------------------------- what visitors see

/** The next round step (1, 2 or 5, with zeros) that is at least this large. */
function roundStep(size: number): number {
  const power = 10 ** Math.floor(Math.log10(size))
  const lead = size / power
  return (lead <= 1 ? 1 : lead <= 2 ? 2 : lead <= 5 ? 5 : 10) * power
}

const toStep = (value: number, step: number) =>
  // The last digits of a division are noise: 0.30000000000000004.
  Number((Math.round(value / step) * step).toPrecision(12))

/** A number of people, in fives. */
export const inFives = (value: number) => Math.round(value / PEOPLE_STEP) * PEOPLE_STEP

/**
 * Any other figure: no finer than the share of this many people. The average pay of twelve
 * people is told in half millions, that of a million people to the rupiah.
 */
export const asShare =
  (heads: number) =>
  (value: number, people: number): number =>
    value === 0 || !(people > 0)
      ? value
      : toStep(value, roundStep((Math.abs(value) / people) * heads))
