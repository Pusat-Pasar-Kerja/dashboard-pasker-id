import type { QueryResult } from '@dashboard/shared'
import type { TFunction } from 'i18next'

export interface Nothing {
  title: string
  body: string
  /** The figures exist, but showing them would tell something about a few people. */
  withheld: boolean
}

/** No rows at all. About people, "nobody" and "too few" get the same answer on purpose. */
export function noRows(result: QueryResult, t: TFunction): Nothing | null {
  if (result.source_rows > 0 && (result.rows.length > 0 || result.masked > 0)) return null
  const people = result.stamp.people
  return {
    title: t('chart.empty'),
    body: people ? t('chart.emptyPeople', { count: people.min }) : t('chart.emptyBody'),
    withheld: false,
  }
}

/** Rows without a single figure, or with every group left out: nothing to draw. */
export function noFigures(result: QueryResult, t: TFunction): Nothing | null {
  if (result.rows.length > 0 && result.measures.length === 0) return null
  if (result.rows.some((row) => row.m.some((value) => value !== null))) return null
  const withheld = result.masked > 0 || result.rows.some((row) => row.x === 1)
  return withheld
    ? { title: t('chart.allMasked'), body: t('chart.allMaskedBody'), withheld }
    : { title: t('chart.empty'), body: t('chart.emptyFigures'), withheld }
}

/** What was left out to protect people, in words for under the chart. */
export function withheldNotes(result: QueryResult, t: TFunction): string[] {
  if (noRows(result, t)) return []
  return [
    result.masked > 0 && t('chart.masked', { count: result.masked }),
    result.rows.some((row) => row.x === 1) && t('chart.maskedSome'),
  ].filter((note): note is string => Boolean(note))
}

/** The name of a province or period without a figure. */
export const missingFigure = (result: QueryResult, t: TFunction): string =>
  result.stamp.people ? t('chart.noValuePeople') : t('chart.noValue')
