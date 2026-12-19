import {
  CSV_MIME,
  filterChoice,
  filtersFor,
  formatDay,
  formatPeriod,
  formatWib,
  toCsv,
  wibDay,
  type BundleWorksheet,
  type CanvasPage,
  type Locale,
  type QueryResult,
  type TabularValue,
} from '@dashboard/shared'
import type { TFunction } from 'i18next'
import { memberText, tableOf, type ChartWords } from '../charts/shape'
import { inLocale } from '../i18n/use-locale'
import type { Board } from './board-context'

/** "Kinerja Pasar Kerja 2026-12-19.pdf": readable, and safe on every computer. */
export function fileName(title: string, extension: string, now = Date.now()): string {
  const clean = [...title]
    .map((letter) => (letter < ' ' || '\\/:*?"<>|'.includes(letter) ? ' ' : letter))
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
    .replace(/[. ]+$/, '')
  return `${clean || 'Dashboard'} ${wibDay(now)}.${extension}`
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

/** The choices in force on a page, in words: "Tahun: 2025", "Provinsi: Jawa Barat, Bali". */
export function choicesInWords(
  board: Pick<Board, 'bundle' | 'state'>,
  page: CanvasPage,
  locale: Locale,
  words: ChartWords,
): string[] {
  const { bundle, state } = board
  const out: string[] = []
  for (const item of filtersFor(bundle, page)) {
    const choice = filterChoice(item, state)
    const target = item.config.targets?.[0]
    const field = target && bundle.datasets[target.dataset]?.fields[target.field]
    if (!field) continue
    const title = item.config.title
      ? inLocale(locale, item.config.title, item.config.title_en)
      : inLocale(locale, field.label, field.label_en)
    const values = choice.values ?? []
    if (values.length > 0) {
      const dim = { type: field.type, grain: target.grain ?? null }
      const names = values.slice(0, 6).map((value) => memberText(dim, value, locale, words))
      out.push(`${title}: ${names.join(', ')}${values.length > 6 ? ' …' : ''}`)
    } else if (choice.from || choice.to) {
      const day = (value?: string | null) => (value ? formatPeriod(value, 'DAY', locale) : '…')
      out.push(`${title}: ${day(choice.from)} – ${day(choice.to)}`)
    }
  }
  const fields = Object.values(bundle.datasets).flatMap((d) => Object.values(d.fields))
  for (const click of Object.values(state.clicks)) {
    const field = fields.find((f) => f.id === click.field)
    if (!field) continue
    const dim = { type: field.type, grain: click.grain ?? null }
    out.push(
      `${inLocale(locale, field.label, field.label_en)}: ${click.values
        .map((value) => memberText(dim, value, locale, words))
        .join(', ')}`,
    )
  }
  return out
}

/** One line per dataset in use: name, source, and how old its figures are. */
export function sourcesInWords(
  board: Pick<Board, 'bundle' | 'stamps'>,
  locale: Locale,
  t: TFunction,
  worksheets: BundleWorksheet[] = Object.values(board.bundle.worksheets),
): string[] {
  const used = new Set(worksheets.map((w) => w.dataset_id))
  return Object.values(board.bundle.datasets)
    .filter((dataset) => used.has(dataset.id))
    .map((dataset) => {
      const stamp = board.stamps[dataset.id]
      return [
        inLocale(locale, dataset.name, dataset.name_en),
        t('board.source', {
          source: inLocale(locale, dataset.source_label, dataset.source_label_en),
        }),
        stamp?.as_of && t('board.asOf', { date: formatDay(stamp.as_of, locale, true) }),
      ]
        .filter(Boolean)
        .join(' · ')
    })
}

export const downloadedAt = (locale: Locale, t: TFunction) =>
  t('board.download.from', {
    time: formatWib(new Date().toISOString(), locale),
    site: `${window.location.host}${import.meta.env.BASE_URL.replace(/\/$/, '')}`,
  })
