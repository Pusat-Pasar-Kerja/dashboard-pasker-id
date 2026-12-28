import type { FieldValue, QueryFilter } from '@dashboard/shared'
import { groupRows, peopleIn, type Grouping } from './aggregate.js'
import { hideSmallGroups, linesOf } from './people.js'
import { membersFor, selectRows, type EngineData } from './select.js'

export interface ValueCounts {
  /** Most rows first, at most `limit`. */
  values: FieldValue[]
  /** Values there are to show, before the limit. */
  total: number
  /** Values left out because too few people stand behind them. */
  hidden: number
  /** Values longer than `longest`, which a clean-up step cannot hold. */
  long: number
  /** Small groups shown anyway, because `everything` was asked for. */
  revealed: number
  /** Rows without a value; left out when too few people stand behind them. */
  blank: number
}

export interface ValueOptions {
  /** The person's own limits on rows. */
  rules: QueryFilter[]
  /** Show small groups too: only for someone who may open every row anyway. */
  everything: boolean
  limit: number
  longest: number
}

const collator = new Intl.Collator('id', { numeric: true, sensitivity: 'base' })

/**
 * Every value of one column with its number of rows, for merging spellings of one name. In
 * data about people a value with too few people behind it stays hidden, exactly as it does
 * among the choices of a filter, unless `everything` is set.
 */
export function valueCounts(data: EngineData, fieldId: string, options: ValueOptions): ValueCounts {
  const members = membersFor(data, { field: fieldId })
  const rows = selectRows(data, options.rules)
  const groups = groupRows(rows, [{ codes: members.codes, size: members.keys.length }])
  const counts = new Uint32Array(groups.count)
  for (const g of groups.of) counts[g] = (counts[g] as number) + 1

  const rule = data.people
  let hidden: Uint8Array | null = null
  if (rule) {
    const whole: Grouping = {
      count: rows.length > 0 ? 1 : 0,
      of: new Uint32Array(rows.length),
      codes: [],
    }
    const crowd = peopleIn(data, rows, whole)[0] ?? 0
    // Too few people in all of it: every value would point at them.
    hidden =
      rule.min <= 0 || crowd >= rule.min
        ? hideSmallGroups(
            peopleIn(data, rows, groups),
            () => linesOf(groups.codes, groups.count),
            rule.min,
          )
        : new Uint8Array(groups.count).fill(1)
  }

  const out: FieldValue[] = []
  let left = 0
  let long = 0
  let revealed = 0
  let blank = 0
  groups.codes[0]?.forEach((code, g) => {
    const value = members.keys[code]
    if (value === null || value === undefined) {
      if (!hidden?.[g] || options.everything) blank += counts[g] as number
      return
    }
    if (hidden?.[g]) {
      if (!options.everything) {
        left += 1
        return
      }
      revealed += 1
    }
    if (value.length > options.longest) {
      long += 1
      return
    }
    out.push({ value, rows: counts[g] as number })
  })
  out.sort(
    (a, b) => b.rows - a.rows || collator.compare(a.value, b.value) || (a.value < b.value ? -1 : 1),
  )
  return {
    values: out.slice(0, options.limit),
    total: out.length,
    hidden: left,
    long,
    revealed,
    blank,
  }
}
