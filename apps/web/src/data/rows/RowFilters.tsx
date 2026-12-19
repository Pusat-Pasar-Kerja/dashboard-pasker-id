import type { QueryFilter } from '@dashboard/shared'
import { ListFilterPlus, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/ui/Button'
import { SelectField, TextField } from '../../components/ui/Form'
import { inLocale, useLocale } from '../../i18n/use-locale'
import { isNumber } from '../fields'
import type { RowColumn } from './cell'
import { opsFor, rowFilter, type RowFilterDraft, type RowOp } from './filters'
import { useFilterText } from './use-filter-text'

const EMPTY = { text: '', from: '', to: '' }
/** As many as one question may carry, the person's own restrictions included. */
const MOST = 10

/** Narrow the rows down: one condition at a time, each shown as a button that removes it. */
export function RowFilters({
  columns,
  filters,
  onChange,
}: {
  columns: RowColumn[]
  filters: QueryFilter[]
  onChange: (filters: QueryFilter[]) => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const first = columns[0]
  const [field, setField] = useState(first?.id ?? '')
  const column = columns.find((c) => c.id === field) ?? first
  const [draft, setDraft] = useState<RowFilterDraft>(() => ({
    op: opsFor(first?.type ?? 'TEXT')[0] as RowOp,
    ...EMPTY,
  }))
  const [tried, setTried] = useState(false)
  if (!column) return null
  const ops = opsFor(column.type)
  const ready = rowFilter(column.id, column.type, draft)
  const wrong =
    tried && !ready
      ? draft.op === 'BETWEEN'
        ? t('data.rowFilter.incomplete')
        : t('data.rowFilter.empty')
      : undefined
  const set = (change: Partial<RowFilterDraft>) => setDraft((now) => ({ ...now, ...change }))

  return (
    <div className="space-y-3">
      <form
        className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1.8fr)_auto]"
        onSubmit={(event) => {
          event.preventDefault()
          setTried(true)
          if (!ready) return
          // The same condition twice changes nothing.
          const known = filters.map((filter) => JSON.stringify(filter))
          if (!known.includes(JSON.stringify(ready))) onChange([...filters, ready])
          set(EMPTY)
          setTried(false)
        }}
      >
        <SelectField
          label={t('data.rowFilter.column')}
          required
          value={column.id}
          onChange={(event) => {
            const next = columns.find((c) => c.id === event.target.value)
            setField(event.target.value)
            setTried(false)
            setDraft({ op: opsFor(next?.type ?? 'TEXT')[0] as RowOp, ...EMPTY })
          }}
          options={columns.map((c) => ({
            value: c.id,
            label: inLocale(locale, c.label, c.label_en),
          }))}
        />
        <SelectField
          label={t('data.rowFilter.condition')}
          required
          value={draft.op}
          onChange={(event) => set({ op: event.target.value as RowOp })}
          options={ops.map((op) => ({ value: op, label: t(`data.rowFilter.op.${op}`) }))}
        />
        {draft.op === 'CONTAINS' || draft.op === 'IS' ? (
          <TextField
            label={t('data.rowFilter.value')}
            required
            maxLength={200}
            value={draft.text}
            error={wrong}
            onChange={(event) => set({ text: event.target.value })}
          />
        ) : draft.op === 'BETWEEN' ? (
          <div className="grid grid-cols-2 gap-3">
            <TextField
              label={t('data.rowFilter.from')}
              type={isNumber(column.type) ? 'number' : 'date'}
              step="any"
              value={draft.from}
              error={wrong}
              onChange={(event) => set({ from: event.target.value })}
            />
            <TextField
              label={t('data.rowFilter.to')}
              type={isNumber(column.type) ? 'number' : 'date'}
              step="any"
              value={draft.to}
              onChange={(event) => set({ to: event.target.value })}
            />
          </div>
        ) : (
          <span className="hidden lg:block" />
        )}
        <Button
          type="submit"
          variant="secondary"
          icon={ListFilterPlus}
          disabled={filters.length >= MOST}
          className="sm:mt-6"
        >
          {t('data.rowFilter.add')}
        </Button>
      </form>
      {filters.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label={t('data.rowFilter.active')}>
          {filters.map((filter, i) => (
            <li key={JSON.stringify(filter)}>
              <button
                type="button"
                onClick={() => onChange(filters.filter((_, at) => at !== i))}
                className="inline-flex min-h-9 max-w-full animate-pop-in items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-3 text-left text-sm text-brand-800 hover:border-brand-600 pointer-coarse:min-h-11"
              >
                <span className="min-w-0 break-words">
                  <FilterText filter={filter} columns={columns} />
                </span>
                <X aria-hidden="true" className="size-3.5 shrink-0" />
                <span className="sr-only">{t('actions.removeThis')}</span>
              </button>
            </li>
          ))}
          <li>
            <button
              type="button"
              onClick={() => onChange([])}
              className="inline-flex min-h-9 items-center rounded-full px-3 text-sm font-medium text-brand-700 hover:bg-brand-50 pointer-coarse:min-h-11"
            >
              {t('data.rowFilter.clear')}
            </button>
          </li>
        </ul>
      )}
    </div>
  )
}

function FilterText({ filter, columns }: { filter: QueryFilter; columns: RowColumn[] }) {
  return useFilterText()(filter, columns)
}
