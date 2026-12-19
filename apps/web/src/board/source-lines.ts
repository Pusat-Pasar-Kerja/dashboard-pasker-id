import {
  formatDay,
  formatWib,
  PEOPLE_STEP,
  type BundleWorksheet,
  type Locale,
} from '@dashboard/shared'
import type { TFunction } from 'i18next'
import { inLocale } from '../i18n/use-locale'
import type { Board } from './board-context'

export interface SourceLine {
  /** Left out when it says the same as the source, as on public pages. */
  name: string | null
  text: string
}

/**
 * Where the figures come from and how old they are. Datasets that read the same share one line.
 */
export function sourceLines(
  board: Pick<Board, 'bundle' | 'stamps'>,
  locale: Locale,
  t: TFunction,
  {
    worksheets = Object.values(board.bundle.worksheets),
    withTime = false,
  }: { worksheets?: BundleWorksheet[]; withTime?: boolean } = {},
): SourceLine[] {
  const used = new Set(worksheets.map((w) => w.dataset_id))
  const lines = new Map<string, SourceLine>()
  for (const dataset of Object.values(board.bundle.datasets)) {
    if (!used.has(dataset.id)) continue
    const name = inLocale(locale, dataset.name, dataset.name_en)
    const source = inLocale(locale, dataset.source_label, dataset.source_label_en)
    const stamp = board.stamps[dataset.id]
    const line = {
      name: name === source ? null : name,
      text: [
        t('board.source', { source }),
        stamp?.as_of && t('board.asOf', { date: formatDay(stamp.as_of, locale, true) }),
        withTime &&
          stamp?.refreshed_at &&
          t('board.refreshed', { time: formatWib(stamp.refreshed_at, locale) }),
        stamp?.people &&
          t(stamp.people.rounded ? 'board.peopleRounded' : 'board.people', {
            count: stamp.people.min,
            step: PEOPLE_STEP,
          }),
      ]
        .filter(Boolean)
        .join(' · '),
    }
    lines.set(JSON.stringify(line), line)
  }
  return [...lines.values()]
}
