import type { ChartStyle, Locale, QueryResult, ResultDim } from '@dashboard/shared'
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { figure, tableOf, type ChartWords, type Member } from './shape'

const collator = new Intl.Collator('id', { numeric: true, sensitivity: 'base' })

/** The figures behind a chart, or a chart of the kind "Tabel". Sorts and pages by itself. */
export function DataTable({
  result,
  style,
  locale,
  words,
  caption,
  color,
  onPick,
  selected,
}: {
  result: QueryResult
  style: ChartStyle
  locale: Locale
  words: ChartWords
  caption: string
  color: string
  onPick?: (member: Member, dim: ResultDim) => void
  selected?: ReadonlySet<string | null> | null
}) {
  const { t } = useTranslation()
  const [sort, setSort] = useState<{ column: number; down: boolean } | null>(null)
  const [page, setPage] = useState(1)
  const dims = result.dims.length
  const { header, rows } = useMemo(() => tableOf(result, locale, words), [result, locale, words])
  const pageSize = style.table?.page_size ?? 50
  const pages = Math.max(1, Math.ceil(rows.length / pageSize))
  const current = Math.min(page, pages)

  const order = useMemo(() => {
    const places = rows.map((_, i) => i)
    if (!sort) return places
    const { column, down } = sort
    return places.sort((a, b) => {
      const [x, y] = [rows[a], rows[b]]
      if (!x || !y) return 0
      if (column < dims) {
        // Periods and codes sort by their key, so "Feb" comes after "Jan".
        const [p, q] = [result.rows[a]?.d[column] ?? '', result.rows[b]?.d[column] ?? '']
        const isPeriod = Boolean(result.dims[column]?.grain)
        const way = isPeriod
          ? p < q
            ? -1
            : p > q
              ? 1
              : 0
          : collator.compare(x.members[column] ?? '', y.members[column] ?? '')
        return down ? -way : way
      }
      const [p, q] = [x.values[column - dims] ?? null, y.values[column - dims] ?? null]
      if (p === null || q === null) return p === q ? 0 : p === null ? 1 : -1
      return down ? q - p : p - q
    })
  }, [rows, sort, dims, result])

  const largest = useMemo(
    () =>
      result.measures.map((_, i) =>
        rows.reduce((max, row) => Math.max(max, Math.abs(row.values[i] ?? 0)), 0),
      ),
    [rows, result.measures],
  )
  const withTotals = style.table?.totals !== false && rows.length > 1 && dims > 0
  const shown = order.slice((current - 1) * pageSize, current * pageSize)

  const tall = onPick ? 'py-1.5 pointer-coarse:py-3' : 'py-1.5'

  const choose = (column: number) => {
    setPage(1)
    setSort((now) =>
      now?.column === column
        ? column < dims === now.down
          ? null
          : { column, down: !now.down }
        : { column, down: column >= dims },
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div
        className="min-h-0 flex-1 overflow-auto rounded-lg border border-line"
        tabIndex={0}
        role="region"
        aria-label={caption}
      >
        <table className="w-full border-separate border-spacing-0 text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              {header.map((name, column) => {
                const active = sort?.column === column
                const Arrow = active && sort.down ? ArrowDown : ArrowUp
                return (
                  <th
                    key={column}
                    scope="col"
                    aria-sort={active ? (sort.down ? 'descending' : 'ascending') : 'none'}
                    className={`sticky top-0 z-10 border-b border-line-strong bg-brand-50 p-0 ${
                      column < dims ? 'text-left' : 'text-right'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => choose(column)}
                      // The arrow of a figure stands before its name: both end where the figures end.
                      className={`flex w-full items-center gap-1 px-3 py-2 text-xs font-bold text-brand-800 hover:bg-brand-100 pointer-coarse:min-h-11 ${
                        column < dims ? 'text-left' : 'flex-row-reverse text-right'
                      }`}
                    >
                      <span className="break-words">{name}</span>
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
            {shown.map((at) => {
              const row = rows[at]
              const source = result.rows[at]
              if (!row || !source) return null
              const key = source.d[0] ?? null
              const faded = selected && !selected.has(key)
              return (
                <tr
                  key={at}
                  className={`odd:bg-surface even:bg-canvas/60 ${faded ? 'opacity-45' : ''}`}
                >
                  {row.members.map((member, column) => (
                    <td
                      key={column}
                      className={`relative border-b border-line px-3 align-top break-words ${tall}`}
                    >
                      {column === 0 && onPick && !source.o ? (
                        <button
                          type="button"
                          aria-pressed={selected?.has(key) ?? false}
                          onClick={() =>
                            onPick(
                              { key, other: false, label: member },
                              result.dims[0] as ResultDim,
                            )
                          }
                          // The whole cell answers a tap, not only the letters.
                          className="text-left font-medium text-brand-700 underline decoration-brand-200 underline-offset-2 after:absolute after:inset-0 hover:decoration-brand-600"
                        >
                          {member}
                        </button>
                      ) : (
                        member
                      )}
                    </td>
                  ))}
                  {row.values.map((value, i) => (
                    <td
                      key={i}
                      className={`relative border-b border-line px-3 text-right align-top tabular-nums ${tall}`}
                    >
                      {style.table?.bars && value !== null && (largest[i] ?? 0) > 0 && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-y-1 right-0 rounded-l opacity-20"
                          style={{
                            width: `calc((100% - 1rem) * ${Math.abs(value) / (largest[i] as number)})`,
                            backgroundColor: color,
                          }}
                        />
                      )}
                      <span className="relative">
                        {row.masked && value === null ? (
                          <abbr title={t('chart.maskedCell')} className="no-underline">
                            ***
                          </abbr>
                        ) : (
                          figure(value, result.measures[i]?.format ?? {}, locale)
                        )}
                      </span>
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
          {withTotals && (
            <tfoot>
              <tr>
                <th
                  scope="row"
                  colSpan={dims}
                  className="sticky bottom-0 border-t border-line-strong bg-brand-50 px-3 py-2 text-left text-xs font-bold text-brand-800"
                >
                  {words.total}
                </th>
                {result.totals.map((value, i) => (
                  <td
                    key={i}
                    className="sticky bottom-0 border-t border-line-strong bg-brand-50 px-3 py-2 text-right text-xs font-bold text-brand-800 tabular-nums"
                  >
                    {figure(value, result.measures[i]?.format ?? {}, locale)}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      {pages > 1 && (
        <nav
          aria-label={t('chart.tablePages')}
          className="flex shrink-0 items-center justify-end gap-2 pt-2 text-xs text-ink-muted"
        >
          <span className="tabular-nums">{t('chart.tablePage', { page: current, pages })}</span>
          <button
            type="button"
            disabled={current === 1}
            onClick={() => setPage(current - 1)}
            aria-label={t('pagination.previous')}
            className="inline-flex size-8 items-center justify-center rounded-lg border border-line-strong hover:bg-canvas disabled:opacity-40 pointer-coarse:size-11"
          >
            <ChevronLeft aria-hidden="true" className="size-4" />
          </button>
          <button
            type="button"
            disabled={current === pages}
            onClick={() => setPage(current + 1)}
            aria-label={t('pagination.next')}
            className="inline-flex size-8 items-center justify-center rounded-lg border border-line-strong hover:bg-canvas disabled:opacity-40 pointer-coarse:size-11"
          >
            <ChevronRight aria-hidden="true" className="size-4" />
          </button>
        </nav>
      )}
    </div>
  )
}
