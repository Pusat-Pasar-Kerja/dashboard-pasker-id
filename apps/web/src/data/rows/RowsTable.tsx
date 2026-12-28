import { webAddressOf, type RowsPage } from '@dashboard/shared'
import { ArrowDown, ArrowUp, ExternalLink, EyeOff } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { SortChoice } from '../../charts/SortChoice'
import { useTooWide } from '../../charts/use-too-wide'
import { inLocale, useLocale } from '../../i18n/use-locale'
import { isDate, isNumber } from '../fields'
import { cellText, nextSort, type RowColumn, type RowSort } from './cell'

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
  own = page.order ?? null,
  link = page.link ?? null,
  info,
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
  /** The table's own order while the reader has chosen none; its heading shows it. */
  own?: RowSort | null
  /** The column whose web addresses open the original ad in a new tab. */
  link?: string | null
  /** The (i) of a heading, beside its sort button: a button may not hold another. */
  info?: (column: RowsPage['columns'][number]) => ReactNode
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const words = { yes: t('chart.words.yes'), no: t('chart.words.no') }
  // On a phone a table wider than its box becomes one card per row.
  const { area, table, cards } = useTooWide<HTMLDivElement>()
  const name = (column: RowsPage['columns'][number]) => (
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
  // The order the rows are in: the reader's, or else the table's own.
  const current = (sortable ? sort : null) ?? own
  const at = current ? page.columns.findIndex((column) => column.id === current.field) : -1
  const cell = (
    value: RowsPage['rows'][number][number] | undefined,
    column: RowColumn,
  ): ReactNode => {
    const address = column.id === link ? webAddressOf(value) : null
    return address ? <AdLink href={address} /> : cellText(value, column, locale, words)
  }
  return (
    <>
      {cards && sortable && page.rows.length > 1 && (
        <SortChoice
          columns={page.columns.map((column) => ({
            name: inLocale(locale, column.label, column.label_en),
            kind: isNumber(column.type) ? 'FIGURE' : isDate(column.type) ? 'TIME' : 'NAME',
          }))}
          value={at >= 0 && current ? { column: at, down: current.dir === 'DESC' } : null}
          onChange={(next) => {
            const column = next ? page.columns[next.column] : undefined
            onSort(column && next ? { field: column.id, dir: next.down ? 'DESC' : 'ASC' } : null)
          }}
        />
      )}
      <div
        ref={area}
        role="region"
        tabIndex={0}
        aria-label={caption}
        aria-busy={faded || undefined}
        className={`overflow-auto transition-opacity ${cards ? '' : 'rounded-lg border border-line'} ${
          bounded ? 'max-h-[min(70dvh,44rem)]' : ''
        } ${faded ? 'opacity-60' : ''}`}
      >
        {cards ? (
          <ul className="space-y-2">
            {page.rows.map((row, n) => (
              <li key={n} className="rounded-lg border border-line bg-surface p-3">
                <dl className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-3 gap-y-1 text-sm">
                  {page.columns.map((column, i) => (
                    <div key={column.id} className="contents">
                      <dt className="flex items-start gap-1 text-ink-muted">
                        {name(column)}
                        {/* Once, in the first card: every card has the same headings. */}
                        {n === 0 && info?.(column)}
                      </dt>
                      <dd
                        className={`break-words ${i === 0 ? 'font-semibold' : ''} ${
                          isNumber(column.type) ? 'tabular-nums' : ''
                        }`}
                      >
                        {cell(row[i], column)}
                      </dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
        ) : (
          <table ref={table} className="w-full border-separate border-spacing-0 text-sm">
            <caption className="sr-only">{caption}</caption>
            <thead>
              <tr>
                {page.columns.map((column) => {
                  const active = current?.field === column.id
                  const down = active && current.dir === 'DESC'
                  const Arrow = down ? ArrowDown : ArrowUp
                  const right = isNumber(column.type) ? 'justify-end text-right' : 'text-left'
                  const label = name(column)
                  return (
                    <th
                      key={column.id}
                      scope="col"
                      aria-sort={
                        active ? (down ? 'descending' : 'ascending') : sortable ? 'none' : undefined
                      }
                      className="sticky top-0 z-10 border-b border-line-strong bg-brand-50 p-0"
                    >
                      <div className="flex items-center">
                        {sortable ? (
                          <button
                            type="button"
                            onClick={() => onSort(nextSort(column.id, sort, own))}
                            className={`${HEAD} min-w-0 flex-1 hover:bg-brand-100 pointer-coarse:min-h-11 ${right}`}
                          >
                            {label}
                            <Arrow
                              aria-hidden="true"
                              className={`size-3.5 shrink-0 ${active ? '' : 'opacity-0'}`}
                            />
                          </button>
                        ) : (
                          <span className={`${HEAD} min-w-0 flex-1 ${right}`}>
                            {label}
                            {active && <Arrow aria-hidden="true" className="size-3.5 shrink-0" />}
                          </span>
                        )}
                        {info && <span className="-ml-2 flex shrink-0 pr-1.5">{info(column)}</span>}
                      </div>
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
                      {cell(row[i], column)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  )
}

/** A web address of the original ad: opened in a new tab, never as plain text to copy. */
function AdLink({ href }: { href: string }) {
  const { t } = useTranslation()
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer nofollow"
      // The words on screen first, then where it opens (as the embed's own links say it).
      aria-label={`${t('board.rows.openAd')} ${t('board.rows.newTab')}`}
      className="tap-area inline-flex items-center gap-1 rounded font-semibold whitespace-nowrap text-brand-700 underline underline-offset-2 hover:text-brand-800"
    >
      {t('board.rows.openAd')}
      <ExternalLink aria-hidden="true" className="size-3.5 shrink-0" />
    </a>
  )
}
