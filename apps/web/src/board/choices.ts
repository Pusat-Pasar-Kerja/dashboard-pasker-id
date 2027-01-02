import {
  chartQueryFor,
  filterChoice,
  filtersFor,
  formatPeriod,
  linkedFilter,
  referenceOf,
  stateFilters,
  type CanvasItem,
  type CanvasPage,
  type DashboardState,
  type DateGrain,
  type Locale,
} from '@dashboard/shared'
import type { TFunction } from 'i18next'
import { memberText, type ChartWords } from '../charts/shape'
import { inLocale } from '../i18n/use-locale'
import type { Board } from './board-context'
import { sameChoices } from './state-url'

/** One choice in force: "Provinsi", "Jawa Barat, Bali", and the chosen names apart. */
export interface Choice {
  title: string
  value: string
  names: string[]
}

export interface ChoiceWords {
  board: Pick<Board, 'bundle' | 'state' | 'fieldName'>
  locale: Locale
  words: ChartWords
  t: TFunction
}

/** What one filter holds, in words; null while it is left open. */
export function filterInWords(
  { board: { bundle, state }, locale, words }: ChoiceWords,
  item: CanvasItem,
): Choice | null {
  const target = item.config.targets?.[0]
  const field = target && bundle.datasets[target.dataset]?.fields[target.field]
  if (!field) return null
  const title = item.config.title
    ? inLocale(locale, item.config.title, item.config.title_en)
    : inLocale(locale, field.label, field.label_en)
  const { values, from, to } = filterChoice(item, state)
  if (values?.length) {
    const dim = { type: field.type, grain: target.grain ?? null }
    const names = values.map((value) => memberText(dim, value, locale, words))
    const value = `${names.slice(0, 6).join(', ')}${names.length > 6 ? ' …' : ''}`
    return { title, value, names }
  }
  if (!from && !to) return null
  const day = (value?: string | null) => (value ? formatPeriod(value, 'DAY', locale) : '…')
  const range = `${day(from)} – ${day(to)}`
  return { title, value: range, names: [range] }
}

/**
 * The choices in force on these pages, in words. For one chart only those that reach it: the
 * file of a chart the month filter leaves alone must not say that it shows March.
 */
export function choicesOf(
  job: ChoiceWords,
  pages: readonly CanvasPage[],
  chart?: string,
): Choice[] {
  const { board, locale, words, t } = job
  const { bundle, state, fieldName } = board
  const bound = chart ? chartQueryFor(bundle, chart, state) : null
  const fields = Object.values(bundle.datasets).flatMap((d) => Object.values(d.fields))
  const out = new Map<string, Choice>()
  const add = (choice: Choice | null) => {
    if (choice) out.set(`${choice.title}: ${choice.value}`, choice)
  }
  for (const { key: pageKey } of pages) {
    // The whole page: the deck of one chart hands over a page with that chart alone.
    const page = bundle.pages.find((p) => p.key === pageKey)
    if (!page) continue
    const asked =
      chart && bound
        ? stateFilters(bundle, page, bound.dataset_id, state, { key: chart, isFilter: false })
        : null
    const reaches = (field: string, grain: DateGrain | undefined) =>
      !asked ||
      asked.some(
        (filter) =>
          fieldName(filter.field) === fieldName(field) &&
          (filter.grain ?? null) === (grain ?? null),
      )
    for (const item of filtersFor(bundle, page)) {
      const target = bound && item.config.targets?.find((t) => t.dataset === bound.dataset_id)
      if (!bound || (target && reaches(target.field, target.grain))) add(filterInWords(job, item))
    }
    for (const [key, click] of Object.entries(state.clicks)) {
      const field = fields.find((f) => f.id === click.field)
      if (!field || !page.items.some((item) => item.config.key === key)) continue
      // The filter at the top that shows the click has said it already.
      const filter = linkedFilter(bundle, key, click.field, click.grain)
      if (filter && filterChoice(filter, state).values?.length) continue
      if (!reaches(click.field, click.grain)) continue
      const dim = { type: field.type, grain: click.grain ?? null }
      const names = click.values.map((value) => memberText(dim, value, locale, words))
      add({
        title: inLocale(locale, field.label, field.label_en),
        value: names.join(', '),
        names,
      })
    }
    if (referenceOf(bundle, page, state) === 'TODAY') {
      const today = t('board.reference.today')
      add({ title: t('board.reference.label'), value: today, names: [today] })
    }
  }
  return [...out.values()]
}

/** "Tahun: 2025", "Provinsi: Jawa Barat, Bali": what a file says of its choices. */
export const choicesInWords = (...asked: Parameters<typeof choicesOf>): string[] =>
  choicesOf(...asked).map(({ title, value }) => `${title}: ${value}`)

/**
 * Whether the choices on the screen differ from the first ones. For one chart, whether its own
 * question does: a chart that the chosen filter leaves alone has only one file to offer.
 */
export function isChanged(
  { bundle, state, controls: { original } }: Pick<Board, 'bundle' | 'state' | 'controls'>,
  chart?: string,
): boolean {
  if (sameChoices(state, original)) return false
  if (!chart) return true
  const asked = (from: DashboardState) => JSON.stringify(chartQueryFor(bundle, chart, from)?.query)
  return asked(state) !== asked(original)
}

/** The same dashboard as it was first opened, for a file without the reader's choices. */
export const asFirstOpened = (board: Board): Board => ({ ...board, state: board.controls.original })

/** What the name of a file says of its choices: nothing while they are the first ones. */
export function namesForFile(
  job: ChoiceWords & { board: Pick<Board, 'controls'> },
  pages: readonly CanvasPage[],
  chart?: string,
): string[] {
  if (!isChanged(job.board, chart)) return []
  const names = choicesOf(job, pages, chart).flatMap((choice) => choice.names)
  return names.length > 0 ? names : [job.t('board.download.noFilter')]
}
