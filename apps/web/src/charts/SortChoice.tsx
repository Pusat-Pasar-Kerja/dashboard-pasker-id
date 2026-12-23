import { useId } from 'react'
import { useTranslation } from 'react-i18next'

export type SortKind = 'NAME' | 'FIGURE' | 'TIME'

export interface CardSort {
  column: number
  down: boolean
}

/** Upwards and downwards, in words. */
const WORDS = {
  NAME: ['chart.sortAz', 'chart.sortZa'],
  FIGURE: ['chart.sortSmall', 'chart.sortLarge'],
  TIME: ['chart.sortOld', 'chart.sortNew'],
} as const satisfies Record<SortKind, readonly [string, string]>

/**
 * How the cards of a table too wide for a phone are ordered, now that the heads of its
 * columns, which a reader taps to sort, are gone. Figures and dates come largest and newest
 * first: what a reader looks for first.
 */
export function SortChoice({
  columns,
  value,
  onChange,
}: {
  columns: { name: string; kind: SortKind }[]
  value: CardSort | null
  onChange: (next: CardSort | null) => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const choices = columns.flatMap(({ name, kind }, column) => {
    const [up, down] = WORDS[kind]
    const both = [
      { value: `${column}:up`, label: t(up, { name }) },
      { value: `${column}:down`, label: t(down, { name }) },
    ]
    return kind === 'NAME' ? both : both.reverse()
  })
  return (
    <div className="flex shrink-0 items-center gap-2 pb-2 text-xs">
      <label htmlFor={id} className="shrink-0 font-semibold text-ink-muted">
        {t('chart.sortBy')}
      </label>
      <select
        id={id}
        value={value ? `${value.column}:${value.down ? 'down' : 'up'}` : ''}
        onChange={(event) => {
          const [column, way] = event.target.value.split(':')
          onChange(event.target.value ? { column: Number(column), down: way === 'down' } : null)
        }}
        className="min-h-9 min-w-0 flex-1 rounded-lg border border-line-strong bg-surface px-2 text-sm text-ink pointer-coarse:min-h-11"
      >
        <option value="">{t('chart.sortDefault')}</option>
        {choices.map((choice) => (
          <option key={choice.value} value={choice.value}>
            {choice.label}
          </option>
        ))}
      </select>
    </div>
  )
}
