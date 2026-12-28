import {
  FIELD_ROLES,
  FIELD_TYPES,
  formatNumber,
  NUMBER_STYLES,
  type DatasetDetail,
  type DatasetFieldDto,
  type FieldRole,
  type FieldType,
  type NumberStyle,
} from '@dashboard/shared'
import { Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/Dialog'
import { CheckboxField, SelectField, TextArea, TextField } from '../../components/ui/Form'
import { inLocale, useLocale } from '../../i18n/use-locale'
import { aggregationsFor, checkFormula, differences, isEmpty, isNumber, toInput } from '../fields'
import { useSaveDataset } from '../use-dataset'
import { EditForm } from './EditForm'
import {
  formatOf,
  formOf,
  NEW_FIELD,
  settled,
  usedInFormulas,
  withField,
  withRole,
  type FieldForm,
} from './field-form'
import { FormulaInput } from './FormulaInput'

/** A number that shows decimals and thousands at once. */
const EXAMPLE = 1234567.891
const EXAMPLE_SHARE = 0.4567
const DIGITS = ['', '0', '1', '2', '3', '4', '5', '6']

/** One column: its name, how it is used, how it looks; and the formula of a calculated one. */
export function FieldEditor({
  code,
  dataset,
  field,
  onClose,
}: {
  code: string
  dataset: DatasetDetail
  /** null = a new calculated column. */
  field: DatasetFieldDto | null
  onClose: () => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const [before] = useState<FieldForm>(() => (field ? formOf(field) : NEW_FIELD))
  const [typed, setTyped] = useState(before)
  const [tried, setTried] = useState(false)
  const [asking, setAsking] = useState(false)
  const save = useSaveDataset(code, dataset.id, onClose)
  const checked = useMemo(
    () =>
      typed.formula === null
        ? null
        : checkFormula(typed.formula, dataset.fields, field?.field_key ?? null),
    [typed.formula, dataset.fields, field],
  )
  // Type and role follow from the formula, so the form below always shows what will be saved.
  const form = settled(typed, checked)
  const set = (change: Partial<FieldForm>) => setTyped((now) => ({ ...now, ...change }))
  const named = form.label.trim() !== ''
  const valid = named && (checked === null || checked.ok)
  const dirty = !isEmpty(differences(before, typed))
  const total = checked?.ok === true && checked.aggregate
  const sample = form.style === 'PERCENT' ? EXAMPLE_SHARE : EXAMPLE
  const dependents = field ? usedInFormulas(field, dataset.fields) : []
  const inUse = (field?.used_by ?? 0) > 0 || dependents.length > 0

  return (
    <>
      <EditForm
        dirty={dirty}
        valid={valid}
        busy={save.isPending}
        error={save.error}
        submitLabel={field ? undefined : t('data.field.addThis')}
        onCancel={onClose}
        onSubmit={() => {
          setTried(true)
          if (!valid) return
          if (field && !dirty) return onClose()
          save.mutate((newest) => ({ fields: withField(newest, field?.id ?? null, form) }))
        }}
      >
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <TextField
            label={t('data.field.label')}
            hint={t('data.field.labelHint')}
            required
            maxLength={150}
            value={form.label}
            error={tried && !named ? t('form.required') : undefined}
            onChange={(event) => set({ label: event.target.value })}
          />
          <TextField
            label={t('data.field.labelEn')}
            maxLength={150}
            value={form.label_en}
            onChange={(event) => set({ label_en: event.target.value })}
          />
        </div>

        {form.formula !== null && checked && (
          <FormulaInput
            value={form.formula}
            onChange={(formula) => set({ formula })}
            checked={checked}
            fields={dataset.fields}
            self={field?.field_key ?? null}
            tried={tried}
          />
        )}

        <div className="grid items-start gap-4 sm:grid-cols-2">
          {form.formula === null && (
            <SelectField
              label={t('data.field.type')}
              hint={
                form.data_type === before.data_type
                  ? t('data.field.typeHint')
                  : t('data.field.typeChanged')
              }
              required
              value={form.data_type}
              onChange={(event) =>
                setTyped((now) => withRole(now, { data_type: event.target.value as FieldType }))
              }
              options={FIELD_TYPES.map((type) => ({ value: type, label: t(`data.type.${type}`) }))}
            />
          )}
          <SelectField
            label={t('data.field.role')}
            hint={total ? t('data.field.roleTotal') : t(`data.roleHint.${form.field_role}`)}
            required
            disabled={total}
            value={form.field_role}
            onChange={(event) =>
              setTyped((now) => withRole(now, { field_role: event.target.value as FieldRole }))
            }
            options={FIELD_ROLES.map((role) => ({ value: role, label: t(`data.role.${role}`) }))}
          />
          {form.field_role === 'MEASURE' && !total && (
            <SelectField
              label={t('data.field.aggregation')}
              hint={t('data.field.aggregationHint')}
              required
              value={form.default_aggregation}
              onChange={(event) =>
                set({
                  default_aggregation: event.target.value as FieldForm['default_aggregation'],
                })
              }
              options={aggregationsFor(form.data_type, {
                people: dataset.is_people,
                now: form.default_aggregation,
              }).map((aggregation) => ({
                value: aggregation,
                label: t(`data.aggregation.${aggregation}`),
              }))}
            />
          )}
        </div>

        {isNumber(form.data_type) && (
          <fieldset className="min-w-0 rounded-xl border border-line p-4">
            <legend className="px-1 text-sm font-medium">{t('data.field.format')}</legend>
            <div className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <SelectField
                label={t('data.field.style')}
                required
                value={form.style}
                onChange={(event) => set({ style: event.target.value as NumberStyle })}
                options={NUMBER_STYLES.map((style) => ({
                  value: style,
                  label: t(`data.numberStyle.${style}`),
                }))}
              />
              <SelectField
                label={t('data.field.decimals')}
                required
                value={form.decimals}
                onChange={(event) => set({ decimals: event.target.value })}
                options={DIGITS.map((digits) => ({
                  value: digits,
                  label: digits === '' ? t('data.field.decimalsAuto') : digits,
                }))}
              />
              <TextField
                label={t('data.field.prefix')}
                maxLength={12}
                value={form.prefix}
                onChange={(event) => set({ prefix: event.target.value })}
              />
              <TextField
                label={t('data.field.suffix')}
                maxLength={12}
                value={form.suffix}
                onChange={(event) => set({ suffix: event.target.value })}
              />
              <TextField
                label={t('data.field.prefixEn')}
                maxLength={12}
                value={form.prefix_en}
                onChange={(event) => set({ prefix_en: event.target.value })}
                className="lg:col-start-3"
              />
              <TextField
                label={t('data.field.suffixEn')}
                maxLength={12}
                value={form.suffix_en}
                onChange={(event) => set({ suffix_en: event.target.value })}
              />
            </div>
            <p className="mt-3 text-sm text-ink-muted">
              {t('data.field.formatExample')}{' '}
              <strong className="font-semibold text-ink tabular-nums">
                {formatNumber(sample, formatOf(form), 'id')}
              </strong>
              {' · '}
              {t('data.field.formatExampleEn')}{' '}
              <strong className="font-semibold text-ink tabular-nums">
                {formatNumber(sample, formatOf(form), 'en')}
              </strong>
            </p>
            <p className="mt-1 text-xs text-ink-muted">{t('data.field.affixEnHint')}</p>
          </fieldset>
        )}

        <div className="grid items-start gap-4 sm:grid-cols-2">
          <TextArea
            label={t('fields.description')}
            hint={t('data.field.descriptionHint')}
            rows={2}
            maxLength={500}
            value={form.description}
            onChange={(event) => set({ description: event.target.value })}
          />
          <TextArea
            label={t('fields.descriptionEn')}
            rows={2}
            maxLength={500}
            value={form.description_en}
            onChange={(event) => set({ description_en: event.target.value })}
          />
        </div>
        <CheckboxField
          label={t('data.field.showReaders')}
          hint={
            form.description.trim() === ''
              ? t('data.field.showReadersEmpty')
              : t('data.field.showReadersHint')
          }
          checked={form.description_public && form.description.trim() !== ''}
          disabled={form.description.trim() === ''}
          onChange={(event) => set({ description_public: event.target.checked })}
        />
        <CheckboxField
          label={t('data.field.hide')}
          hint={t('data.field.hideHint')}
          checked={form.is_hidden}
          onChange={(event) => set({ is_hidden: event.target.checked })}
        />
        {dataset.classification_code === 'TERBUKA' && (field?.used_by ?? 0) > 0 && (
          <p className="text-sm text-ink-muted">{t('data.field.frozen')}</p>
        )}
        {field?.formula && (
          <div className="flex flex-col items-start gap-2 border-t border-line pt-4 sm:flex-row sm:items-center">
            <Button
              variant="ghost"
              icon={Trash2}
              disabled={inUse}
              className="text-danger hover:bg-danger-soft"
              onClick={() => setAsking(true)}
            >
              {t('data.field.delete')}
            </Button>
            {inUse && (
              <p className="text-sm text-ink-muted">
                {dependents.length > 0
                  ? t('data.field.inFormulas', {
                      names: dependents
                        .map((other) => inLocale(locale, other.label, other.label_en))
                        .join(', '),
                    })
                  : t('data.field.inCharts', { count: field.used_by })}
              </p>
            )}
          </div>
        )}
      </EditForm>
      <ConfirmDialog
        open={asking}
        title={t('data.field.deleteTitle', {
          name: field ? inLocale(locale, field.label, field.label_en) : '',
        })}
        body={t('data.field.deleteBody')}
        confirmLabel={t('actions.delete')}
        busy={save.isPending}
        onCancel={() => setAsking(false)}
        onConfirm={() =>
          save.mutate(
            (newest) => ({
              fields: newest.fields.filter((other) => other.id !== field?.id).map(toInput),
            }),
            { onSettled: () => setAsking(false) },
          )
        }
      />
    </>
  )
}
