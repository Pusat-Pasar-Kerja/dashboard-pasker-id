import type { BundleDataset, BundleField, DatasetDetail, Locale } from '@dashboard/shared'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Eye } from 'lucide-react'
import { useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Overlay } from '../../board/Overlay'
import { RadioCards } from '../../components/admin/RadioCards'
import { Button } from '../../components/ui/Button'
import { CloseButton } from '../../components/ui/CloseButton'
import { FormAlert, SelectField, TextArea, TextField } from '../../components/ui/Form'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { formOf, NEW_FIELD, settled, withField, type FieldForm } from '../../data/detail/field-form'
import { FormulaInput } from '../../data/detail/FormulaInput'
import { checkFormula } from '../../data/fields'
import {
  columnsFor,
  TEMPLATES,
  templateFormula,
  templateWordKey,
  type TemplateKey,
} from '../../data/formula-templates'
import { useSaveDataset } from '../../data/use-dataset'
import { inLocale, useLocale } from '../../i18n/use-locale'
import { apiErrorText } from '../../lib/api-errors'
import { formatNumber } from '../../lib/format'
import { ApiClientError } from '../../services/api-client'
import { useDataSource } from '../../services/use-data-source'

/** Choices shown while trying a formula out; the rest are counted. */
const SHOWN = 12

/** "Tulis Sendiri" among the templates. */
const OWN = 'OWN'

/** A calculated column for readers to filter by, saved in its dataset. */
export interface MadeFilterField {
  datasetId: string
  field: BundleField
  /** Every column the dataset now offers, the new one included. */
  fields: Record<string, BundleField>
}

/**
 * "Buat Filter dengan Rumus": a calculated column for a filter, from a template or written
 * by hand, with the choices it would give tried out before it is saved in its dataset.
 */
export function FormulaFilterDialog({
  code,
  datasets,
  editing,
  onClose,
  onSaved,
}: {
  code: string
  /** Where the new column may go; the first one is chosen at the start. */
  datasets: BundleDataset[]
  /** The calculated column of a filter, to change its formula; none = a new one. */
  editing?: { datasetId: string; fieldId: string }
  onClose: () => void
  onSaved: (made: MadeFilterField) => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const ds = useDataSource()
  const [datasetId, setDatasetId] = useState(editing?.datasetId ?? datasets[0]?.id ?? '')
  const detail = useQuery({
    queryKey: ['dataset', code, datasetId],
    queryFn: () => ds.getDataset(code, datasetId),
    enabled: datasetId !== '',
  })
  const title = t(editing ? 'editor.formulaFilter.titleEdit' : 'editor.formulaFilter.title')
  const chosen = datasets.find((dataset) => dataset.id === datasetId)
  const choice =
    !editing && datasets.length > 1 ? (
      <SelectField
        label={t('editor.formulaFilter.dataset')}
        value={datasetId}
        options={datasets.map((dataset) => ({
          value: dataset.id,
          label: inLocale(locale, dataset.name, dataset.name_en),
        }))}
        onChange={(event) => setDatasetId(event.target.value)}
      />
    ) : null
  return (
    <Overlay label={title} onClose={onClose} className="flex max-h-full max-w-4xl flex-col">
      <header className="flex shrink-0 items-start justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">{title}</h2>
          <p className="text-sm text-ink-muted">
            {t('editor.formulaFilter.lead', {
              name: chosen ? inLocale(locale, chosen.name, chosen.name_en) : '',
            })}
          </p>
        </div>
        <CloseButton onClick={onClose} first={false} />
      </header>
      {detail.data ? (
        <Composer
          key={datasetId}
          code={code}
          detail={detail.data}
          editingId={editing?.fieldId ?? null}
          before={choice}
          onClose={onClose}
          onSaved={onSaved}
        />
      ) : (
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
          {choice}
          {detail.isError ? (
            <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />
          ) : (
            <LoadingState rows={4} />
          )}
        </div>
      )}
    </Overlay>
  )
}

/** A new calculated column starts as a category: readers choose among its values. */
const START: FieldForm = {
  ...NEW_FIELD,
  field_role: 'DIMENSION',
  data_type: 'TEXT',
  default_aggregation: 'NONE',
}

function Composer({
  code,
  detail,
  editingId,
  before,
  onClose,
  onSaved,
}: {
  code: string
  detail: DatasetDetail
  editingId: string | null
  before: ReactNode
  onClose: () => void
  onSaved: (made: MadeFilterField) => void
}) {
  const { t, i18n } = useTranslation()
  const locale = useLocale()
  const ds = useDataSource()
  const id = useId()
  const fields = detail.fields
  const old = editingId ? (fields.find((field) => field.id === editingId) ?? null) : null
  const [template, setTemplate] = useState<TemplateKey | typeof OWN>(OWN)
  const [column, setColumn] = useState('')
  const [form, setForm] = useState<FieldForm>(() => (old ? formOf(old) : START))
  // What the person typed themselves is never overwritten by a template.
  const [typed, setTyped] = useState({ label: Boolean(old), description: Boolean(old) })
  const [tried, setTried] = useState(false)
  const set = (change: Partial<FieldForm>) => setForm((now) => ({ ...now, ...change }))
  const formula = form.formula ?? ''
  const checked = useMemo(
    () => checkFormula(formula, fields, old?.field_key ?? null),
    [formula, fields, old],
  )
  const total = checked.ok && checked.aggregate
  const named = form.label.trim() !== ''
  const usable = TEMPLATES.filter((key) => columnsFor(key, fields).length > 0)

  // The words become the choices readers see, in both languages: always the Indonesian ones.
  const write = (key: TemplateKey, columnKey: string) =>
    templateFormula(
      key,
      columnKey,
      (word) => i18n.getFixedT('id')(templateWordKey(key, word)),
      locale,
    )
  /** The template's name and explanation, in both languages of the column. */
  const wordsOf = (key: TemplateKey) => {
    const inLanguage = (language: Locale, part: 'label' | 'hint') =>
      i18n.getFixedT(language)(`editor.formulaFilter.template.${key}.${part}`)
    return {
      ...(!typed.label && {
        label: inLanguage('id', 'label'),
        label_en: inLanguage('en', 'label'),
      }),
      ...(!typed.description && {
        description: inLanguage('id', 'hint'),
        description_en: inLanguage('en', 'hint'),
      }),
    }
  }
  const pick = (key: TemplateKey | typeof OWN) => {
    setTemplate(key)
    if (key === OWN) {
      set({
        formula: old?.formula ?? '',
        ...(!typed.label && { label: old?.label ?? '', label_en: old?.label_en ?? '' }),
        ...(!typed.description && {
          description: old?.description ?? '',
          description_en: old?.description_en ?? '',
        }),
      })
      return
    }
    const first = columnsFor(key, fields)[0]
    if (!first) return
    setColumn(first.field_key)
    set({ formula: write(key, first.field_key), ...wordsOf(key) })
  }

  const preview = useMutation({
    mutationFn: (text: string) => ds.tryFormula(code, detail.id, text),
  })
  const fresh = preview.variables === formula.trim()
  const noData = preview.error instanceof ApiClientError && preview.error.status === 409

  const known = useRef<Set<string>>(new Set())
  const [linking, setLinking] = useState(false)
  const save = useSaveDataset(code, detail.id, (saved) => {
    const made = old ?? saved.fields.find((field) => !known.current.has(field.id))
    if (!made) return onClose()
    setLinking(true)
    // The column as charts and filters see it, with the settings the server settled.
    ds.getSchema(code, detail.id).then(
      (schema) => {
        const field = schema.fields[made.id]
        if (field) onSaved({ datasetId: detail.id, field, fields: schema.fields })
        else onClose()
      },
      () => onClose(),
    )
  })
  const valid = named && checked.ok && !total
  const submit = () => {
    setTried(true)
    if (!valid) return
    save.mutate((newest) => {
      known.current = new Set(newest.fields.map((field) => field.id))
      return { fields: withField(newest, old?.id ?? null, settled(form, checked)) }
    })
  }

  return (
    <>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4 sm:px-6">
        {before}
        <div className="space-y-1.5">
          <RadioCards
            legend={t('editor.formulaFilter.pickTemplate')}
            value={template}
            columns="sm:grid-cols-2"
            options={[
              ...usable.map((key) => ({
                value: key,
                label: t(`editor.formulaFilter.template.${key}.title`),
                hint: t(`editor.formulaFilter.template.${key}.hint`),
              })),
              {
                value: OWN,
                label: t('editor.formulaFilter.own'),
                hint: t('editor.formulaFilter.ownHint'),
              },
            ]}
            onChange={pick}
          />
          <p className="text-xs text-ink-muted">
            {usable.length > 0
              ? t('editor.formulaFilter.pickTemplateHint')
              : t('editor.formulaFilter.noTemplate')}
          </p>
        </div>

        {template !== OWN && (
          <SelectField
            required
            label={t('editor.formulaFilter.column')}
            hint={t('editor.formulaFilter.columnHint')}
            value={column}
            options={columnsFor(template, fields).map((field) => ({
              value: field.field_key,
              label: inLocale(locale, field.label, field.label_en),
            }))}
            onChange={(event) => {
              setColumn(event.target.value)
              set({ formula: write(template, event.target.value) })
            }}
          />
        )}

        <div className="grid items-start gap-4 sm:grid-cols-2">
          <TextField
            label={t('editor.formulaFilter.name')}
            hint={t('editor.formulaFilter.nameHint')}
            required
            maxLength={150}
            value={form.label}
            error={tried && !named ? t('form.required') : undefined}
            onChange={(event) => {
              setTyped((now) => ({ ...now, label: true }))
              set({ label: event.target.value })
            }}
          />
          <TextField
            label={t('editor.formulaFilter.nameEn')}
            maxLength={150}
            value={form.label_en}
            onChange={(event) => {
              setTyped((now) => ({ ...now, label: true }))
              set({ label_en: event.target.value })
            }}
          />
        </div>

        <FormulaInput
          value={formula}
          onChange={(text) => set({ formula: text })}
          checked={checked}
          fields={fields}
          self={old?.field_key ?? null}
          tried={tried}
          examples={false}
          perRow
        />
        {total && (
          <p role="alert" className="-mt-3 text-sm text-danger">
            {t('editor.formulaFilter.total')}
          </p>
        )}
        {old && <p className="text-xs text-ink-muted">{t('editor.formulaFilter.shared')}</p>}

        <TextArea
          label={t('editor.formulaFilter.description')}
          hint={t('editor.formulaFilter.descriptionHint')}
          rows={2}
          maxLength={1000}
          value={form.description}
          onChange={(event) => {
            setTyped((now) => ({ ...now, description: true }))
            // The template's English text no longer matches a description of the editor's own.
            set({
              description: event.target.value,
              ...(!typed.description && { description_en: '' }),
            })
          }}
        />

        <section aria-labelledby={`${id}-preview`} className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 id={`${id}-preview`} className="text-sm font-semibold">
                {t('editor.formulaFilter.previewTitle')}
              </h3>
              <p className="text-xs text-ink-muted">{t('editor.formulaFilter.previewHint')}</p>
            </div>
            <Button
              variant="secondary"
              icon={Eye}
              disabled={!checked.ok || total}
              loading={preview.isPending}
              onClick={() => preview.mutate(formula.trim())}
            >
              {t('editor.formulaFilter.preview')}
            </Button>
          </div>
          <div role="status" aria-live="polite" className="space-y-2 text-sm">
            {preview.isError && (
              <p className="text-danger">
                {noData ? t('editor.formulaFilter.noData') : apiErrorText(t, preview.error)}
              </p>
            )}
            {preview.isSuccess && (
              <>
                {!fresh && <p className="text-warning">{t('editor.formulaFilter.previewOld')}</p>}
                {preview.data.values.length === 0 ? (
                  <p className="text-ink-muted">{t('editor.formulaFilter.none')}</p>
                ) : (
                  <ul className="divide-y divide-line rounded-xl border border-line">
                    {preview.data.values.slice(0, SHOWN).map((value) => (
                      <li
                        key={value.value}
                        className="flex items-start justify-between gap-3 px-3 py-2"
                      >
                        <span className="min-w-0 break-words">{value.value}</span>
                        <span className="shrink-0 text-ink-muted tabular-nums">
                          {t('data.rows', {
                            count: value.rows,
                            rows: formatNumber(value.rows, locale),
                          })}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {[
                  ['more', preview.data.total - Math.min(SHOWN, preview.data.values.length)],
                  ['blank', preview.data.blank],
                  ['hidden', preview.data.hidden],
                ].map(([key, count]) =>
                  Number(count) > 0 ? (
                    <p key={key} className="text-xs text-ink-muted">
                      {t(`editor.formulaFilter.${key as 'more' | 'blank' | 'hidden'}`, {
                        count: Number(count),
                        number: formatNumber(Number(count), locale),
                      })}
                    </p>
                  ) : null,
                )}
              </>
            )}
          </div>
        </section>
      </div>
      <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line px-5 py-3 sm:px-6">
        <div className="mr-auto min-w-0">
          <FormAlert message={save.error ? apiErrorText(t, save.error) : null} />
        </div>
        <Button variant="secondary" onClick={onClose}>
          {t('actions.cancel')}
        </Button>
        <Button loading={save.isPending || linking} onClick={submit}>
          {t(old ? 'editor.formulaFilter.saveEdit' : 'editor.formulaFilter.save')}
        </Button>
      </footer>
    </>
  )
}
