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
  /** The data's name: left out when it says the same as the source, or when several share. */
  name: string | null
  text: string
}

interface Group {
  names: Set<string>
  source: string
  asOf: string | null
  people: string | null
  /** The latest time any of them was copied, as ISO text. */
  refreshed: string | null
}

/**
 * Where the figures come from and how old they are. Data with the same source, the same
 * "Data per" and the same note on people share one line, with the latest update time: six
 * copies of Karirhub read as one line, not as six that differ by minutes (owner, 23 December
 * 2026).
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
  const groups = new Map<string, Group>()
  for (const dataset of Object.values(board.bundle.datasets)) {
    if (!used.has(dataset.id)) continue
    const name = inLocale(locale, dataset.name, dataset.name_en)
    const source = inLocale(locale, dataset.source_label, dataset.source_label_en)
    const stamp = board.stamps[dataset.id]
    const people = stamp?.people
      ? t(stamp.people.rounded ? 'board.peopleRounded' : 'board.people', {
          count: stamp.people.min,
          step: PEOPLE_STEP,
        })
      : null
    const asOf = stamp?.as_of ?? null
    const key = JSON.stringify([source, asOf, people])
    const group = groups.get(key) ?? { names: new Set(), source, asOf, people, refreshed: null }
    group.names.add(name)
    const refreshed = stamp?.refreshed_at ?? null
    if (refreshed && (!group.refreshed || Date.parse(refreshed) > Date.parse(group.refreshed))) {
      group.refreshed = refreshed
    }
    groups.set(key, group)
  }
  return [...groups.values()].map((group) => {
    const [only] = group.names.size === 1 ? [...group.names] : [null]
    return {
      name: only && only !== group.source ? only : null,
      text: [
        t('board.source', { source: group.source }),
        group.asOf && t('board.asOf', { date: formatDay(group.asOf, locale, true) }),
        withTime &&
          group.refreshed &&
          t('board.refreshed', { time: formatWib(group.refreshed, locale) }),
        group.people,
      ]
        .filter(Boolean)
        .join(' · '),
    }
  })
}
