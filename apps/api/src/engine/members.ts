import type { DateGrain } from '@dashboard/shared'
import { DAY_MS, dayText, makeCodes, NO_DAY, type Codes, type Column } from './table.js'

/** A column as a list of members plus, for every row, which member it belongs to. */
export interface Members {
  codes: Codes
  /** keys[code]; code 0 is always "no value". */
  keys: (string | null)[]
  /** Order of the codes when sorted naturally (numbers by size, periods by time). */
  rank: Float64Array
}

const collator = new Intl.Collator('id', { numeric: true, sensitivity: 'base' })

/** The period a day belongs to. */
export function periodKey(day: number, grain: DateGrain): string {
  if (grain === 'DAY') return dayText(day)
  // Monday = 1 ... Sunday = 7; 1 January 1970 was a Thursday.
  const weekday = ((((day + 3) % 7) + 7) % 7) + 1
  if (grain === 'DAY_OF_WEEK') return String(weekday)
  if (grain === 'WEEK') return dayText(day - weekday + 1)
  const date = new Date(day * DAY_MS)
  const year = date.getUTCFullYear()
  const month = date.getUTCMonth() + 1
  if (grain === 'YEAR') return String(year)
  if (grain === 'QUARTER') return `${year}-Q${Math.ceil(month / 3)}`
  if (grain === 'MONTH') return `${year}-${String(month).padStart(2, '0')}`
  return String(month)
}

function ranked(keys: (string | null)[], natural?: (key: string) => number): Float64Array {
  const rank = new Float64Array(keys.length)
  const order = keys.map((_, i) => i).filter((i) => i > 0)
  if (natural) order.sort((a, b) => natural(keys[a] as string) - natural(keys[b] as string))
  else order.sort((a, b) => collator.compare(keys[a] as string, keys[b] as string))
  order.forEach((code, position) => {
    rank[code] = position + 1
  })
  // Rows without a value come last, whatever the order.
  rank[0] = keys.length + 1
  return rank
}

export function membersOf(column: Column, grain: DateGrain | null): Members {
  if (column.kind === 'text') {
    const keys = [null, ...column.dict]
    return { codes: column.codes, keys, rank: ranked(keys) }
  }
  if (column.kind === 'number') {
    const { values } = column
    const index = new Map<number, number>()
    const raw = new Uint32Array(values.length)
    const keys: (string | null)[] = [null]
    for (let i = 0; i < values.length; i += 1) {
      const v = values[i] as number
      if (Number.isNaN(v)) continue
      let code = index.get(v)
      if (code === undefined) {
        code = keys.length
        index.set(v, code)
        keys.push(String(v))
      }
      raw[i] = code
    }
    const codes = makeCodes(values.length, keys.length)
    codes.set(raw)
    return { codes, keys, rank: ranked(keys, Number) }
  }
  const { days } = column
  let low = Infinity
  let high = -Infinity
  for (const day of days) {
    if (day === NO_DAY) continue
    if (day < low) low = day
    if (day > high) high = day
  }
  const keys: (string | null)[] = [null]
  if (low === Infinity) return { codes: new Uint8Array(days.length), keys, rank: ranked(keys) }
  const index = new Map<string, number>()
  const byDay = new Uint32Array(high - low + 1)
  const raw = new Uint32Array(days.length)
  for (let i = 0; i < days.length; i += 1) {
    const day = days[i] as number
    if (day === NO_DAY) continue
    let code = byDay[day - low] as number
    if (code === 0) {
      const key = periodKey(day, grain ?? 'DAY')
      const known = index.get(key)
      if (known === undefined) {
        code = keys.length
        index.set(key, code)
        keys.push(key)
      } else code = known
      byDay[day - low] = code
    }
    raw[i] = code
  }
  const codes = makeCodes(days.length, keys.length)
  codes.set(raw)
  const cyclic = grain === 'MONTH_OF_YEAR' || grain === 'DAY_OF_WEEK'
  return { codes, keys, rank: ranked(keys, cyclic ? Number : undefined) }
}
