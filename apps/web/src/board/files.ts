import {
  CSV_MIME,
  formatWib,
  toCsv,
  wibDay,
  type BundleWorksheet,
  type Locale,
  type QueryResult,
  type TabularValue,
} from '@dashboard/shared'
import type { TFunction } from 'i18next'
import { tableOf, type ChartWords } from '../charts/shape'
import type { Board } from './board-context'
import { sourceLines } from './source-lines'

/** Control characters and the signs Windows refuses become spaces. */
const safe = (text: string) =>
  [...text]
    .map((letter) => (letter < ' ' || '\\/:*?"<>|'.includes(letter) ? ' ' : letter))
    .join('')
    .replace(/\s+/g, ' ')
    .trim()

/** The chosen names as far as they fit, then how many are left: "Jawa Barat, Bali, +3". */
function shortList(names: readonly string[]): string {
  const short = names.map(safe).map((name) => {
    return name.length > 40 ? `${name.slice(0, 39).replace(/[\s,]+$/, '')}…` : name
  })
  let kept = short.length
  while (kept > 1 && short.slice(0, kept).join(', ').length > 60) kept -= 1
  const left = short.length - kept
  return [...short.slice(0, kept), ...(left > 0 ? [`+${left}`] : [])].join(', ')
}

/**
 * "Kinerja Pasar Kerja 2026-12-19.pdf": readable, and safe on every computer. A file with the
 * reader's own choices names them, so that it is never mistaken for the original beside it:
 * "Kinerja Pasar Kerja (Kota Depok, Perempuan) 2026-12-19.pdf".
 */
export function fileName(
  title: string,
  extension: string,
  chosen: readonly string[] = [],
  now = Date.now(),
): string {
  const name = safe(title)
    .slice(0, 80)
    .replace(/[. ]+$/, '')
  const choices = chosen.length > 0 ? ` (${shortList(chosen)})` : ''
  return `${name || 'Dashboard'}${choices} ${wibDay(now)}.${extension}`
}

/** Rows of an answer for a file: names as text, figures as figures. */
export function sheetOf(result: QueryResult, locale: Locale, words: ChartWords) {
  const { header, rows } = tableOf(result, locale, words)
  return {
    header,
    rows: rows.map((row): TabularValue[] => [...row.members, ...row.values]),
  }
}

export function csvBlob(result: QueryResult, locale: Locale, words: ChartWords): Blob {
  const { header, rows } = sheetOf(result, locale, words)
  return new Blob([toCsv(header, rows)], { type: CSV_MIME })
}

/** One line per dataset in use: name, source, and how old its figures are. */
export function sourcesInWords(
  board: Pick<Board, 'bundle' | 'stamps'>,
  locale: Locale,
  t: TFunction,
  worksheets?: BundleWorksheet[],
): string[] {
  return sourceLines(board, locale, t, { worksheets }).map((line) =>
    [line.name, line.text].filter(Boolean).join(' · '),
  )
}

export const downloadedAt = (locale: Locale, t: TFunction) =>
  t('board.download.from', {
    time: formatWib(new Date().toISOString(), locale),
    site: `${window.location.host}${import.meta.env.BASE_URL.replace(/\/$/, '')}`,
  })
