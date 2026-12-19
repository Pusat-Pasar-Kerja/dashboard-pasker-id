import { FIELD_TYPES, type FieldType } from '@dashboard/shared'
import { ArrowLeft, ArrowRight, ShieldCheck, TriangleAlert } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/ui/Button'
import { FormAlert } from '../../components/ui/Form'
import { Section } from '../../components/ui/Section'
import { useLocale } from '../../i18n/use-locale'
import { formatNumber } from '../../lib/format'
import type { DraftColumn } from '../columns'
import { RowNotes } from '../RowNotes'
import {
  columnProblem,
  keptColumns,
  type ColumnEdit,
  type ColumnEdits,
  type Prepared,
} from './draft'

const CONTROL =
  'min-h-11 w-full rounded-lg border bg-surface px-3 text-sm text-ink focus:border-brand-500 disabled:bg-neutral-soft disabled:text-ink-muted'

/** Step 2: look at every column before anything is stored. */
export function ColumnsStep({
  prepared,
  edits,
  onEdit,
  onBack,
  onNext,
}: {
  prepared: Prepared
  edits: ColumnEdits
  onEdit: (key: string, change: ColumnEdit) => void
  onBack: () => void
  onNext: () => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const id = useId()
  const [tried, setTried] = useState(false)
  const { source, columns, rows } = prepared
  const personal = columns.filter((column) => column.personal)
  const others = columns.filter((column) => !column.personal)
  const kept = keptColumns(columns, edits)
  const problem = columnProblem(source.kind, columns, edits)

  const next = () => {
    if (!problem) return onNext()
    setTried(true)
    // Straight to the column that still needs an answer.
    if (problem.key) document.getElementById(`${id}-${problem.key}`)?.focus()
  }

  return (
    <Section
      title={t('data.new.columnsTitle')}
      description={t('data.new.columnsIntro')}
      action={
        <p className="text-sm text-ink-muted tabular-nums">
          {rows !== null &&
            `${
              // A database only estimates how long its tables are.
              source.kind === 'TABLE'
                ? t('data.sql.aboutRows', { rows: formatNumber(rows, locale) })
                : t('data.rows', { count: rows, rows: formatNumber(rows, locale) })
            } · `}
          {t('data.new.kept', { count: kept.length })}
        </p>
      }
    >
      <div className="space-y-5">
        {personal.length > 0 && (
          <div className="flex items-start gap-3 rounded-xl bg-success-soft p-4 text-sm text-success">
            <ShieldCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
            <div className="min-w-0 break-words">
              <p className="font-semibold">{t('data.new.personalTitle')}</p>
              <p className="mt-1">
                {t('data.new.personalBody', {
                  names: personal.map((column) => column.source).join(', '),
                })}
              </p>
            </div>
          </div>
        )}

        {source.kind === 'FILE' && <RowNotes preview={source.upload} />}

        <div className="rounded-xl border border-line">
          <div
            aria-hidden="true"
            className="hidden grid-cols-[minmax(0,1.3fr)_13rem_minmax(0,1.4fr)] gap-4 border-b border-line px-4 py-2 text-xs font-medium tracking-wide text-ink-muted uppercase md:grid"
          >
            <span>{t('data.new.columnName')}</span>
            <span>{t('data.new.columnType')}</span>
            <span>{t('data.new.columnSamples')}</span>
          </div>
          <ul className="divide-y divide-line">
            {others.map((column) => (
              <ColumnRow
                key={column.key}
                id={`${id}-${column.key}`}
                kind={source.kind}
                column={column}
                edit={edits[column.key] ?? {}}
                wrong={tried && problem?.key === column.key}
                onEdit={(change) => onEdit(column.key, change)}
              />
            ))}
          </ul>
        </div>

        {tried && problem && <FormAlert message={t(`data.new.problem.${problem.code}`)} />}
        <div className="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:justify-between">
          <Button variant="secondary" icon={ArrowLeft} onClick={onBack}>
            {t('actions.back')}
          </Button>
          <Button icon={ArrowRight} onClick={next}>
            {t('data.new.toDetails')}
          </Button>
        </div>
      </div>
    </Section>
  )
}

function ColumnRow({
  id,
  kind,
  column,
  edit,
  wrong,
  onEdit,
}: {
  id: string
  kind: Prepared['source']['kind']
  column: DraftColumn
  edit: ColumnEdit
  wrong: boolean
  onEdit: (change: ColumnEdit) => void
}) {
  const { t } = useTranslation()
  const left = edit.skip || (edit.verdict === 'PERSONAL' && kind === 'TABLE')
  const label = edit.label ?? column.label
  const name = column.source
  return (
    <li
      id={id}
      tabIndex={-1}
      className={`grid gap-3 p-3 outline-none focus:bg-brand-50/60 md:grid-cols-[minmax(0,1.3fr)_13rem_minmax(0,1.4fr)] md:items-start md:gap-4 md:px-4 ${
        wrong ? 'bg-danger-soft/50' : ''
      }`}
    >
      <div className="min-w-0">
        <input
          aria-label={t('data.new.columnNameOf', { name })}
          value={label}
          maxLength={150}
          disabled={left}
          aria-invalid={label.trim() ? undefined : true}
          onChange={(event) => onEdit({ label: event.target.value })}
          className={`${CONTROL} ${label.trim() ? 'border-line-strong' : 'border-danger'}`}
        />
        {(name !== label || column.comment) && (
          <p className="mt-1 text-xs break-words text-ink-muted">
            {[name !== label ? name : null, column.comment].filter(Boolean).join(' · ')}
          </p>
        )}
      </div>
      <select
        aria-label={t('data.new.columnTypeOf', { name })}
        value={edit.type ?? column.type}
        disabled={left}
        onChange={(event) => onEdit({ type: event.target.value as FieldType })}
        className={`${CONTROL} border-line-strong`}
      >
        {FIELD_TYPES.map((type) => (
          <option key={type} value={type}>
            {t(`data.type.${type}`)}
          </option>
        ))}
      </select>
      <div className="min-w-0 space-y-2 text-sm md:pt-2.5">
        <p className={`break-words ${column.samples.length > 0 ? '' : 'text-ink-muted'}`}>
          <span className="sr-only">{t('data.new.columnSamples')}: </span>
          {column.samples.length > 0 ? column.samples.join(' · ') : t('data.new.noSamples')}
        </p>
        {kind === 'TABLE' && (
          <label className="inline-flex min-h-6 cursor-pointer items-center gap-2 text-xs font-medium pointer-coarse:min-h-11">
            <input
              type="checkbox"
              checked={!left}
              disabled={edit.verdict === 'PERSONAL'}
              onChange={(event) => onEdit({ skip: !event.target.checked })}
              className="size-4 accent-brand-700"
            />
            <span>
              {t('data.new.take')}
              <span className="sr-only">: {name}</span>
            </span>
          </label>
        )}
      </div>
      {column.doubtful && !edit.skip && (
        <Verdict kind={kind} name={name} value={edit.verdict} onEdit={onEdit} />
      )}
    </li>
  )
}

/** The question only a person can answer: does this column hold personal data? */
function Verdict({
  kind,
  name,
  value,
  onEdit,
}: {
  kind: Prepared['source']['kind']
  name: string
  value: ColumnEdit['verdict']
  onEdit: (change: ColumnEdit) => void
}) {
  const { t } = useTranslation()
  const group = useId()
  return (
    <fieldset
      className={`min-w-0 rounded-lg p-3 text-sm md:col-span-3 ${
        value === 'SAFE' ? 'bg-neutral-soft' : 'bg-warning-soft text-warning'
      }`}
    >
      <legend className="sr-only">{t('data.new.verdictOf', { name })}</legend>
      <p className="flex items-start gap-2">
        {value !== 'SAFE' && (
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        )}
        <span className="min-w-0">
          {value === 'SAFE'
            ? t('data.new.verdictSafe')
            : value === 'PERSONAL'
              ? t(`data.new.verdictPersonal.${kind}`)
              : t('data.new.verdictAsk')}
        </span>
      </p>
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
        {(['SAFE', 'PERSONAL'] as const).map((choice) => (
          <label
            key={choice}
            className="inline-flex min-h-9 cursor-pointer items-center gap-2 font-medium text-ink pointer-coarse:min-h-11"
          >
            <input
              type="radio"
              name={group}
              checked={value === choice}
              onChange={() => onEdit({ verdict: choice })}
              className="size-4 accent-brand-700"
            />
            {t(`data.new.verdict.${choice}`)}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
