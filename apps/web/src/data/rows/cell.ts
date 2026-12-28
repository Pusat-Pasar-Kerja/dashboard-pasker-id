import { formatDay, formatNumber, NO_VALUE, type Locale, type RowsPage } from '@dashboard/shared'
import { isDate, isNumber } from '../fields'

export type RowColumn = RowsPage['columns'][number]

export interface RowSort {
  field: string
  dir: 'ASC' | 'DESC'
}

/**
 * A click on a heading: up, then down, then back to the table's own order. On the column the
 * table is already ordered by, the first click turns that order round.
 */
export function nextSort(field: string, sort: RowSort | null, own: RowSort | null): RowSort | null {
  const now = sort ?? own
  if (now?.field !== field) return { field, dir: 'ASC' }
  if (!sort) return { field, dir: now.dir === 'ASC' ? 'DESC' : 'ASC' }
  if (own?.field === field) return null
  return now.dir === 'ASC' ? { field, dir: 'DESC' } : null
}

/** Years and codes are names written in digits: 2026, never 2.026. */
const DIGITS_ONLY = /(^|[\s_])(tahun|year|kode|code|id|nomor|no)([\s_]|$)/i

export function numberText(value: number, column: RowColumn, locale: Locale): string {
  const plain = Object.keys(column.format).length === 0 && DIGITS_ONLY.test(column.label)
  return plain ? String(value) : formatNumber(value, column.format, locale)
}

/** One cell as people read it. Nothing known is never written as 0. */
export function cellText(
  value: string | number | null | undefined,
  column: RowColumn,
  locale: Locale,
  words: { yes: string; no: string },
): string {
  if (value === null || value === undefined || value === '') return NO_VALUE
  if (column.type === 'BOOLEAN') return value === 'true' ? words.yes : words.no
  if (isDate(column.type)) return formatDay(String(value), locale)
  return isNumber(column.type) && typeof value === 'number'
    ? numberText(value, column, locale)
    : String(value)
}
