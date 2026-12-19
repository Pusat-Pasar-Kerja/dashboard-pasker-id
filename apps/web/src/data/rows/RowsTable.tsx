import type { RowsPage } from '@dashboard/shared'
import { ArrowDown, ArrowUp } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { inLocale, useLocale } from '../../i18n/use-locale'
import { isDate, isNumber } from '../fields'
import { cellText, type RowSort } from './cell'

/** Rows as they are in the data; a click on a heading sorts, the third click stops sorting. */
export function RowsTable({
  page,
  sort,
  onSort,
  caption,
  faded,
}: {
  page: RowsPage
  sort: RowSort | null
  onSort: (sort: RowSort | null) => void
  caption: string
  /** The next page is on its way. */
  faded: boolean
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
      className={`max-h-[min(70dvh,44rem)] overflow-auto rounded-lg border border-line transition-opacity ${
        faded ? 'opacity-60' : ''
      }`}
    >
      <table className="w-full border-separate border-spacing-0 text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {page.columns.map((column) => {
              const active = sort?.field === column.id
              const down = active && sort.dir === 'DESC'
              const Arrow = down ? ArrowDown : ArrowUp
              const right = isNumber(column.type)
              return (
                <th
                  key={column.id}
                  scope="col"
                  aria-sort={active ? (down ? 'descending' : 'ascending') : 'none'}
                  className="sticky top-0 z-10 border-b border-line-strong bg-brand-50 p-0"
                >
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
                    className={`flex min-h-10 w-full min-w-24 items-center gap-1 px-3 py-2 text-xs font-bold text-brand-800 hover:bg-brand-100 pointer-coarse:min-h-11 ${
                      right ? 'justify-end text-right' : 'text-left'
                    }`}
                  >
                    <span className="break-words">
                      {inLocale(locale, column.label, column.label_en)}
                    </span>
                    <Arrow
                      aria-hidden="true"
                      className={`size-3.5 shrink-0 ${active ? '' : 'opacity-0'}`}
                    />
                  </button>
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
