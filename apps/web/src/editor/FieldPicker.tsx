import type { BundleField, FieldType } from '@dashboard/shared'
import {
  CalendarDays,
  Hash,
  ListOrdered,
  Plus,
  Sigma,
  ToggleLeft,
  Type,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Popover, type TriggerProps } from '../components/ui/Popover'
import { inLocale, useLocale } from '../i18n/use-locale'
import { isTotalField } from './fields'

const ICON: Record<FieldType, LucideIcon> = {
  TEXT: Type,
  INTEGER: Hash,
  DECIMAL: Hash,
  DATE: CalendarDays,
  DATETIME: CalendarDays,
  BOOLEAN: ToggleLeft,
}

export interface FieldGroup {
  title: string
  fields: BundleField[]
}

export function FieldIcon({ field }: { field: BundleField | null }) {
  const Icon = !field ? ListOrdered : isTotalField(field) ? Sigma : ICON[field.type]
  return <Icon aria-hidden="true" className="size-4 shrink-0 text-brand-700" />
}

/** "+ Tambah": every field one may choose here, searchable, with what it means. */
export function FieldPicker({
  label,
  groups,
  countRows = false,
  onPick,
  trigger,
  align = 'end',
  rootClass,
}: {
  label: string
  groups: FieldGroup[]
  /** Also offer "Jumlah Baris" (null). */
  countRows?: boolean
  onPick: (field: BundleField | null) => void
  trigger?: (props: TriggerProps) => React.ReactNode
  align?: 'start' | 'end'
  /** Classes of the box around button and panel, for a button that fills its row. */
  rootClass?: string
}) {
  const { t } = useTranslation()
  return (
    <Popover
      label={label}
      align={align}
      rootClass={rootClass}
      className="w-72"
      trigger={(props) =>
        trigger ? (
          trigger(props)
        ) : (
          <button
            type="button"
            {...props}
            aria-label={label}
            className="inline-flex min-h-9 pointer-coarse:min-h-11 items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-2.5 text-xs font-semibold text-brand-700 hover:bg-brand-50"
          >
            <Plus aria-hidden="true" className="size-4" />
            {t('actions.add')}
          </button>
        )
      }
    >
      {(close) => (
        <Choices
          label={label}
          groups={groups}
          countRows={countRows}
          onPick={(field) => {
            close()
            onPick(field)
          }}
        />
      )}
    </Popover>
  )
}

function Choices({
  label,
  groups,
  countRows,
  onPick,
}: {
  label: string
  groups: FieldGroup[]
  countRows: boolean
  onPick: (field: BundleField | null) => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const [words, setWords] = useState('')
  const asked = words.trim().toLowerCase()
  const name = (field: BundleField) => inLocale(locale, field.label, field.label_en)
  const found = groups
    .map((group) => ({
      ...group,
      fields: group.fields.filter((field) => name(field).toLowerCase().includes(asked)),
    }))
    .filter((group) => group.fields.length > 0)
  const withRows = countRows && t('editor.rows').toLowerCase().includes(asked)
  const item =
    'flex min-h-10 pointer-coarse:min-h-11 w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm hover:bg-brand-50'
  return (
    <div className="space-y-1">
      <input
        type="search"
        autoFocus
        value={words}
        onChange={(event) => setWords(event.target.value)}
        aria-label={`${t('actions.search')}: ${label}`}
        placeholder={t('editor.searchField')}
        className="mb-1 min-h-10 pointer-coarse:min-h-11 w-full rounded-lg border border-line-strong bg-surface px-2.5 text-sm"
      />
      <div className="max-h-72 overflow-y-auto">
        {withRows && (
          <button type="button" onClick={() => onPick(null)} className={item}>
            <FieldIcon field={null} />
            <span className="font-semibold">{t('editor.rows')}</span>
          </button>
        )}
        {found.map((group) => (
          <div key={group.title} role="group" aria-label={group.title}>
            <p className="px-2.5 pt-2 pb-1 text-xs font-semibold text-ink-muted">{group.title}</p>
            {group.fields.map((field) => (
              <button key={field.id} type="button" onClick={() => onPick(field)} className={item}>
                <FieldIcon field={field} />
                <span className="min-w-0">
                  <span className="block break-words">{name(field)}</span>
                  {field.description && (
                    <span className="line-clamp-2 block text-xs text-ink-muted">
                      {inLocale(locale, field.description, field.description_en)}
                    </span>
                  )}
                  {/* A calculated column without words says at least what it counts. */}
                  {!field.description && field.formula_text && (
                    <span className="line-clamp-2 block font-mono text-xs break-all text-ink-muted">
                      {field.formula_text}
                    </span>
                  )}
                </span>
              </button>
            ))}
          </div>
        ))}
        {found.length === 0 && !withRows && (
          <p className="px-2.5 py-3 text-sm text-ink-muted">{t('states.noSearchResult')}</p>
        )}
      </div>
    </div>
  )
}
