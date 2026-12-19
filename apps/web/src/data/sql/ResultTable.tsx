import type { SqlResult } from '@dashboard/shared'
import { EyeOff } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pagination } from '../../components/ui/Pagination'
import { EmptyState } from '../../components/ui/States'
import { useLocale } from '../../i18n/use-locale'
import { formatNumber } from '../../lib/format'

const PAGE = 50

/** What a statement answered. Values are shown as the database gave them, without make-up. */
export function ResultTable({ result }: { result: SqlResult }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const [page, setPage] = useState(1)
  // Another answer starts at its first page.
  const [seen, setSeen] = useState(result)
  if (seen !== result) {
    setSeen(result)
    setPage(1)
  }
  const hidden = result.columns.filter((column) => column.hidden)
  const start = (page - 1) * PAGE
  return (
    <div className="space-y-3">
      <p role="status" className="text-sm text-ink-muted">
        {t('data.sql.took', {
          rows: formatNumber(result.row_count, locale),
          seconds: formatNumber(Math.max(0.01, Math.round(result.duration_ms / 10) / 100), locale),
        })}
        {result.truncated && (
          <span className="font-medium text-warning">
            {' '}
            {t('data.sql.truncated', { rows: formatNumber(result.row_count, locale) })}
          </span>
        )}
      </p>
      {hidden.length > 0 && (
        <p className="flex items-start gap-2 rounded-lg bg-info-soft p-3 text-sm text-info">
          <EyeOff aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span className="min-w-0 break-words">
            {t('data.sql.hiddenNote', { names: hidden.map((column) => column.name).join(', ') })}
          </span>
        </p>
      )}
      {result.rows.length === 0 ? (
        <EmptyState title={t('data.sql.noRowsTitle')} description={t('data.sql.noRows')} />
      ) : (
        <>
          <div
            role="region"
            aria-label={t('data.sql.result')}
            tabIndex={0}
            className="max-h-[28rem] overflow-auto rounded-lg border border-line"
          >
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr>
                  <th className="sticky top-0 bg-neutral-soft px-3 py-2 text-xs text-ink-muted">
                    #
                  </th>
                  {result.columns.map((column, i) => (
                    <th
                      key={i}
                      scope="col"
                      className="sticky top-0 bg-neutral-soft px-3 py-2 text-xs font-semibold whitespace-nowrap"
                    >
                      {column.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.rows.slice(start, start + PAGE).map((row, i) => (
                  <tr key={start + i} className="border-t border-line hover:bg-brand-50/60">
                    <td className="px-3 py-1.5 text-xs text-ink-muted tabular-nums">
                      {start + i + 1}
                    </td>
                    {row.map((value, j) => {
                      const column = result.columns[j]
                      return (
                        <td
                          key={j}
                          className={`max-w-80 px-3 py-1.5 ${typeof value === 'number' ? 'text-right tabular-nums' : ''}`}
                        >
                          {column?.hidden ? (
                            <span className="text-xs text-ink-muted italic">
                              {t('data.sql.hidden')}
                            </span>
                          ) : value === null ? (
                            <span className="text-xs text-ink-muted italic">NULL</span>
                          ) : (
                            <span className="line-clamp-2 break-words">{value}</span>
                          )}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={page}
            pageSize={PAGE}
            total={result.rows.length}
            onPageChange={setPage}
          />
        </>
      )}
    </div>
  )
}
