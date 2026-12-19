import type { SourceTable } from '@dashboard/shared'
import { ChevronRight, Plus, Table2 } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { useLocale } from '../../i18n/use-locale'
import { formatNumber } from '../../lib/format'
import { searchTables, SHOWN, sqlName, useSourceTables } from './tables'

/** A filter box that answers while typing: the list is already on this device. */
export function QuickSearch({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (value: string) => void
}) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-ink-muted">
        {label}
      </label>
      <input
        id={id}
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="min-h-11 w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink focus:border-brand-600"
      />
    </div>
  )
}

/** The tables of a connection; a click puts a name into the statement. */
export function TableTree({
  code,
  connection,
  onInsert,
  onStart,
}: {
  code: string
  connection: string
  onInsert: (text: string) => void
  /** Begin a statement for this table. */
  onStart: (table: SourceTable) => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const tables = useSourceTables(code, connection)
  const [words, setWords] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  if (tables.isPending) return <LoadingState rows={6} />
  if (tables.isError) {
    return <ErrorState error={tables.error} onRetry={() => void tables.refetch()} />
  }
  const found = searchTables(tables.data, words)
  return (
    <div className="space-y-3">
      <QuickSearch label={t('data.sql.searchTables')} value={words} onChange={setWords} />
      {found.length === 0 && (
        <EmptyState filtered={words !== ''} description={t('data.sql.noTables')} />
      )}
      <ul className="max-h-72 space-y-1 overflow-y-auto pr-1 xl:max-h-[calc(100dvh-24rem)]">
        {found.slice(0, SHOWN).map((table) => {
          const expanded = open === table.name
          return (
            <li key={table.name} className="rounded-lg border border-transparent">
              <button
                type="button"
                aria-expanded={expanded}
                onClick={() => setOpen(expanded ? null : table.name)}
                className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left text-sm hover:bg-brand-50"
              >
                <ChevronRight
                  aria-hidden="true"
                  className={`size-4 shrink-0 text-ink-muted transition-transform ${expanded ? 'rotate-90' : ''}`}
                />
                <Table2 aria-hidden="true" className="size-4 shrink-0 text-brand-700" />
                <span className="min-w-0 flex-1 font-medium break-all">{table.name}</span>
                {table.rows !== null && (
                  <span className="shrink-0 text-xs text-ink-muted tabular-nums">
                    {t('data.sql.aboutRows', { rows: formatNumber(table.rows, locale) })}
                  </span>
                )}
              </button>
              {expanded && (
                <div className="mt-1 mb-2 ml-4 animate-fade-in space-y-1 border-l border-line pl-3">
                  {table.comment && <p className="text-xs text-ink-muted">{table.comment}</p>}
                  <button
                    type="button"
                    onClick={() => onStart(table)}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-xs pointer-coarse:min-h-11 font-semibold text-brand-700 hover:bg-brand-50"
                  >
                    <Plus aria-hidden="true" className="size-3.5" />
                    {t('data.sql.startSelect')}
                  </button>
                  <ul>
                    {table.columns.map((column) => (
                      <li key={column.name}>
                        <button
                          type="button"
                          title={column.comment ?? undefined}
                          aria-label={t('data.sql.insert', { name: column.name })}
                          onClick={() => onInsert(sqlName(column.name))}
                          className="flex min-h-8 w-full items-baseline pointer-coarse:min-h-11 gap-2 rounded-md px-2 py-1 text-left text-xs hover:bg-brand-50"
                        >
                          <span className="min-w-0 flex-1 font-mono break-all">{column.name}</span>
                          <span className="max-w-24 shrink-0 truncate text-ink-muted">
                            {column.type}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      {found.length > SHOWN && (
        <p className="text-xs text-ink-muted">
          {t('data.sql.moreTables', { count: found.length - SHOWN })}
        </p>
      )}
    </div>
  )
}
