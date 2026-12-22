import { FIELD_ROLES, type DatasetFieldDto, type FieldType } from '@dashboard/shared'
import {
  Calculator,
  CalendarDays,
  Combine,
  Eye,
  EyeOff,
  Hash,
  Plus,
  ToggleLeft,
  Type,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Section } from '../../components/ui/Section'
import { EmptyState } from '../../components/ui/States'
import { useToast } from '../../components/ui/toast-context'
import { inLocale, useLocale } from '../../i18n/use-locale'
import { apiErrorText } from '../../lib/api-errors'
import { isTotal, toInput } from '../fields'
import { QuickSearch } from '../sql/TableTree'
import { useSaveDataset } from '../use-dataset'
import type { PartProps } from './EditForm'
import { FieldEditor } from './FieldEditor'
import { mergeColumns } from './merge'
import { MergeDialog } from './MergeDialog'
import { StepsPart } from './StepsPart'

const ICONS: Record<FieldType, LucideIcon> = {
  TEXT: Type,
  INTEGER: Hash,
  DECIMAL: Hash,
  DATE: CalendarDays,
  DATETIME: CalendarDays,
  BOOLEAN: ToggleLeft,
}

const NEW = 'field:new'
const partOf = (field: DatasetFieldDto) => `field:${field.id}`

/** The columns as chart makers see them. */
export function FieldsTab(props: PartProps) {
  const { t } = useTranslation()
  const { code, dataset, editing, onEdit } = props
  const [words, setWords] = useState('')
  /** The column whose values are being merged ('' = the first one), or null. */
  const [merging, setMerging] = useState<string | null>(null)
  // Values come from the data in use, so there is nothing to merge before it was read.
  const canMerge = dataset.row_count !== null && mergeColumns(dataset).length > 0
  const wanted = words.trim().toLowerCase()
  const shown = dataset.fields.filter(
    (field) =>
      // The one being changed stays: hiding it would throw away what was typed.
      editing === partOf(field) ||
      [field.label, field.label_en, field.field_key].some((text) =>
        text?.toLowerCase().includes(wanted),
      ),
  )
  if (dataset.fields.length === 0) {
    return (
      <Section>
        <EmptyState title={t('data.field.noneTitle')} description={t('data.field.none')} />
      </Section>
    )
  }
  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="sm:w-80">
          <QuickSearch label={t('data.field.search')} value={words} onChange={setWords} />
        </div>
        {editing === null && (
          <Button icon={Plus} onClick={() => onEdit(NEW)}>
            {t('data.field.add')}
          </Button>
        )}
      </div>
      {editing === NEW && (
        <Section title={t('data.field.add')} description={t('data.field.addHint')}>
          <FieldEditor code={code} dataset={dataset} field={null} onClose={() => onEdit(null)} />
        </Section>
      )}
      {shown.length === 0 && (
        <Section>
          <EmptyState filtered description={t('states.noSearchResult')} />
        </Section>
      )}
      {FIELD_ROLES.map((role) => {
        const fields = shown.filter((field) => field.field_role === role)
        return (
          fields.length > 0 && (
            <Section
              key={role}
              title={
                <span className="flex items-center gap-2">
                  {t(`data.role.${role}`)}
                  <span className="rounded-full bg-neutral-soft px-2 text-xs font-medium tabular-nums">
                    {fields.length}
                  </span>
                </span>
              }
              description={t(`data.roleHint.${role}`)}
            >
              <FieldList
                {...props}
                fields={fields}
                onMerge={canMerge ? (key) => setMerging(key) : undefined}
              />
            </Section>
          )
        )
      })}
      <StepsPart {...props} onMerge={canMerge ? () => setMerging('') : undefined} />
      {merging !== null && (
        <MergeDialog
          code={code}
          dataset={dataset}
          field={merging || undefined}
          onClose={() => setMerging(null)}
        />
      )}
    </div>
  )
}

function FieldList({
  code,
  dataset,
  editing,
  onEdit,
  fields,
  onMerge,
}: PartProps & { fields: DatasetFieldDto[]; onMerge?: (key: string) => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const [turning, setTurning] = useState<string | null>(null)
  const save = useSaveDataset(code, dataset.id)
  const toggle = (field: DatasetFieldDto) => {
    setTurning(field.id)
    save.mutate(
      (newest) => ({
        fields: newest.fields.map((other) => ({
          ...toInput(other),
          ...(other.id === field.id && { is_hidden: !field.is_hidden }),
        })),
      }),
      {
        onError: (error) => toast.show(apiErrorText(t, error), 'error'),
        onSettled: () => setTurning(null),
      },
    )
  }
  return (
    <ul className="divide-y divide-line">
      {fields.map((field) => (
        <li key={field.id} className="py-3 first:pt-0 last:pb-0">
          <FieldRow
            field={field}
            fields={dataset.fields}
            open={editing === partOf(field)}
            idle={editing === null}
            busy={turning === field.id}
            blocked={turning !== null}
            onToggle={() => toggle(field)}
            onEdit={() => onEdit(partOf(field))}
            onMerge={
              onMerge && field.data_type === 'TEXT' && !field.formula
                ? () => onMerge(field.field_key)
                : undefined
            }
          />
          {editing === partOf(field) && (
            <div className="mt-4 rounded-xl border border-line bg-canvas/50 p-4">
              <FieldEditor
                code={code}
                dataset={dataset}
                field={field}
                onClose={() => onEdit(null)}
              />
            </div>
          )}
        </li>
      ))}
    </ul>
  )
}

function FieldRow({
  field,
  fields,
  open,
  idle,
  busy,
  blocked,
  onToggle,
  onEdit,
  onMerge,
}: {
  field: DatasetFieldDto
  fields: DatasetFieldDto[]
  open: boolean
  /** Nothing is being edited. */
  idle: boolean
  busy: boolean
  /** Another change is on its way; two at once could undo each other. */
  blocked: boolean
  onToggle: () => void
  onEdit: () => void
  /** Only for a text column of the data itself. */
  onMerge?: () => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const Icon = field.formula ? Calculator : ICONS[field.data_type]
  const name = inLocale(locale, field.label, field.label_en)
  const about = inLocale(locale, field.description ?? '', field.description_en)
  const facts = [
    t(`data.type.${field.data_type}`),
    field.field_role === 'MEASURE' &&
      !isTotal(field, fields) &&
      field.default_aggregation !== 'NONE' &&
      t(`data.aggregation.${field.default_aggregation}`),
    field.used_by > 0 && t('data.field.usedBy', { count: field.used_by }),
  ].filter(Boolean)
  const Turn = field.is_hidden ? EyeOff : Eye
  return (
    <div className="flex items-start gap-3">
      <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
        <Icon aria-hidden="true" className="size-4.5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span
            className={`min-w-0 text-sm font-semibold break-words ${field.is_hidden ? 'text-ink-muted' : ''}`}
          >
            {name}
          </span>
          {field.formula && (
            <Badge tone="info" icon={Calculator} label={t('data.field.calculated')} />
          )}
          {field.is_hidden && <Badge tone="muted" icon={EyeOff} label={t('data.field.hidden')} />}
        </p>
        <p className="mt-0.5 text-xs break-words text-ink-muted">{facts.join(' · ')}</p>
        {about && <p className="mt-1 text-sm break-words">{about}</p>}
        {field.formula && !open && (
          <code className="mt-1 block font-mono text-xs break-words text-ink-muted">
            {field.formula}
          </code>
        )}
      </div>
      {idle && (
        <div className="flex shrink-0 items-center gap-1">
          {onMerge && (
            <button
              type="button"
              aria-label={t('data.merge.openFor', { name })}
              title={t('data.merge.open')}
              disabled={blocked}
              onClick={onMerge}
              className="inline-flex size-11 items-center justify-center rounded-lg text-ink-muted hover:bg-neutral-soft disabled:opacity-50"
            >
              <Combine aria-hidden="true" className="size-4.5" />
            </button>
          )}
          <button
            type="button"
            aria-pressed={field.is_hidden}
            aria-label={t('data.field.hideName', { name })}
            title={field.is_hidden ? t('data.field.show') : t('data.field.hide')}
            disabled={blocked}
            aria-busy={busy || undefined}
            onClick={onToggle}
            className="inline-flex size-11 items-center justify-center rounded-lg text-ink-muted hover:bg-neutral-soft disabled:opacity-50"
          >
            <Turn aria-hidden="true" className="size-4.5" />
          </button>
          <button
            type="button"
            onClick={onEdit}
            className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-brand-700 hover:bg-brand-50"
          >
            {t('actions.edit')}
            <span className="sr-only">: {name}</span>
          </button>
        </div>
      )}
    </div>
  )
}
