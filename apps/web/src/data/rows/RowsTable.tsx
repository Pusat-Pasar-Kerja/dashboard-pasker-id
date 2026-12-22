import type { RowsPage } from '@dashboard/shared'
import { ArrowDown, ArrowUp, EyeOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { inLocale, useLocale } from '../../i18n/use-locale'
import { isDate, isNumber } from '../fields'
import { cellText, type RowSort } from './cell'

const HEAD =
  'flex min-h-10 w-full min-w-24 items-center gap-1 px-3 py-2 text-xs font-bold text-brand-800'

/** Rows as they are in the data; a click on a heading sorts, the third click stops sorting. */
export function RowsTable({
  page,
  sort,
  onSort,
  caption,
  faded,
  sortable = page.sortable,
  hidden = page.hidden_identity,
  bounded = true,
}: {
  page: RowsPage
  sort: RowSort | null
  onSort: (sort: RowSort | null) => void
  caption: string
  /** The next page is on its way. */
  faded: boolean
  /** Off for rows read straight from a source table: they come in the order of the source. */
  sortable?: boolean
  /** Columns whose values are kept back, such as NIK and names; they are marked as hidden. */
  hidden?: readonly string[]
  /** Scrolls inside a set height; off where the page grows with a short table instead. */
  bounded?: boolean
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const words = { yes: t('chart.words.yes'), no: t('chart.words.no') }
  return (
    <div
      role="region"
      tabIndex={0}
      aria-label={caption}
      aria-busy={faded || undefined}
      className={`overflow-auto rounded-lg border border-line transition-opacity ${
        bounded ? 'max-h-[min(70dvh,44rem)]' : ''
      } ${faded ? 'opacity-60' : ''}`}
    >
      <table className="w-full border-separate border-spacing-0 text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {page.columns.map((column) => {
              const active = sortable && sort?.field === column.id
              const down = active && sort?.dir === 'DESC'
              const Arrow = down ? ArrowDown : ArrowUp
              const right = isNumber(column.type) ? 'justify-end text-right' : 'text-left'
              const label = (
                <span className="break-words">
                  {inLocale(locale, column.label, column.label_en)}
                  {hidden.includes(column.id) && (
                    <>
                      {' '}
                      <EyeOff aria-hidden="true" className="inline size-3.5 align-[-0.15em]" />
                      <span className="sr-only">({t('data.row.hidden')})</span>
                    </>
                  )}
                </span>
              )
              return (
                <th
                  key={column.id}
                  scope="col"
                  aria-sort={
                    sortable ? (active ? (down ? 'descending' : 'ascending') : 'none') : undefined
                  }
                  className="sticky top-0 z-10 border-b border-line-strong bg-brand-50 p-0"
                >
                  {sortable ? (
                    <button
                      type="button"
                      onClick={() =>
                        onSort(
                          !active
                            ? { field: column.id, dir: 'ASC' }
                            : down
                              ? null
                              : { field: column.id, dir: 'DESC' },
                        )
                      }
                      className={`${HEAD} hover:bg-brand-100 pointer-coarse:min-h-11 ${right}`}
                    >
                      {label}
                      <Arrow
                        aria-hidden="true"
                        className={`size-3.5 shrink-0 ${active ? '' : 'opacity-0'}`}
                      />
                    </button>
                  ) : (
                    <span className={`${HEAD} ${right}`}>{label}</span>
                  )}
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {page.rows.map((row, at) => (
            <tr key={at} className="odd:bg-surface even:bg-canvas/60">
              {page.columns.map((column, i) => (
                <td
                  key={column.id}
                  className={`max-w-80 border-b border-line px-3 py-1.5 align-top break-words ${
                    isNumber(column.type) ? 'text-right whitespace-nowrap tabular-nums' : ''
                  } ${isDate(column.type) ? 'whitespace-nowrap' : ''}`}
                >
                  {cellText(row[i], column, locale, words)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
