import { ROW_ACCESS, type DatasetDetail } from '@dashboard/shared'
import { ArrowDown, ArrowUp, Ban, UserCheck, UsersRound, X } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/ui/Button'
import { FormAlert } from '../../components/ui/Form'
import { DescriptionList, Section } from '../../components/ui/Section'
import { inLocale, useLocale } from '../../i18n/use-locale'
import { ChoiceCards } from '../ChoiceCards'
import { differences, isEmpty } from '../fields'
import { useSaveDataset } from '../use-dataset'
import { EditButton, EditForm, type PartProps } from './EditForm'
import { moved } from './steps'

const PART = 'row-access'
const ICONS = { NONE: Ban, MEMBERS: UsersRound, GRANTED: UserCheck }
/** As many columns as the server keeps in the order. */
const MOST = 20

/** Who may open the rows behind the charts, and what is blanked first when they are people. */
export function RowAccessPart(props: PartProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { dataset, editing, onEdit } = props
  const label = (key: string) => {
    const field = dataset.fields.find((f) => f.field_key === key)
    return field ? inLocale(locale, field.label, field.label_en) : key
  }
  return (
    <Section
      title={t('data.access.title')}
      action={
        <EditButton editing={editing} label={t('data.access.title')} onClick={() => onEdit(PART)} />
      }
    >
      {editing === PART ? (
        <RowAccessForm {...props} label={label} />
      ) : (
        <DescriptionList
          items={[
            {
              label: t('data.protect.rowAccess'),
              value: `${t(`data.rowAccess.${dataset.row_access_code}`)}. ${t(`data.rowAccessMeaning.${dataset.row_access_code}`)}`,
              wide: true,
            },
            ...(dataset.is_people && dataset.mask_order.length > 0
              ? [
                  {
                    label: t('data.access.maskOrder'),
                    value: dataset.mask_order.map(label).join(' → '),
                    wide: true,
                  },
                ]
              : []),
          ]}
        />
      )}
    </Section>
  )
}

const formOf = (dataset: DatasetDetail) => ({
  row_access_code: dataset.row_access_code,
  mask_order: dataset.mask_order,
})

function RowAccessForm({
  code,
  dataset,
  onEdit,
  label,
}: PartProps & { label: (key: string) => string }) {
  const { t } = useTranslation()
  const [before] = useState(() => formOf(dataset))
  const [form, setForm] = useState(before)
  const [tried, setTried] = useState(false)
  const save = useSaveDataset(code, dataset.id, () => onEdit(null))
  // Rows about people need to know what may be blanked before they can be opened at all.
  const needsOrder = dataset.is_people && form.row_access_code === 'GRANTED'
  const valid = !needsOrder || form.mask_order.length > 0
  const changes = differences(before, form)
  return (
    <EditForm
      dirty={!isEmpty(changes)}
      valid={valid}
      busy={save.isPending}
      error={save.error}
      onCancel={() => onEdit(null)}
      onSubmit={() => {
        setTried(true)
        if (!valid) return
        if (isEmpty(changes)) return onEdit(null)
        save.mutate(changes)
      }}
    >
      <ChoiceCards
        legend={t('data.protect.rowAccess')}
        columns={3}
        value={form.row_access_code}
        onChange={(row_access_code) => setForm((now) => ({ ...now, row_access_code }))}
        choices={ROW_ACCESS.map((access) => ({
          value: access,
          label: t(`data.rowAccess.${access}`),
          hint: t(`data.rowAccessMeaning.${access}`),
          icon: ICONS[access],
          blocked:
            access === 'MEMBERS' && dataset.is_people ? t('data.access.notForPeople') : undefined,
        }))}
      />
      {needsOrder && (
        <MaskOrder
          columns={dataset.fields
            .filter(
              (field) =>
                !field.formula && !field.is_hidden && field.field_key !== dataset.people_field_key,
            )
            .map((field) => field.field_key)}
          order={form.mask_order}
          label={label}
          onChange={(mask_order) => setForm((now) => ({ ...now, mask_order }))}
        />
      )}
      <FormAlert message={tried && !valid ? t('data.access.orderNeeded') : null} />
    </EditForm>
  )
}

/** Columns in the order they are blanked until a row fits enough people. */
function MaskOrder({
  columns,
  order,
  label,
  onChange,
}: {
  columns: string[]
  order: string[]
  label: (key: string) => string
  onChange: (order: string[]) => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const [pick, setPick] = useState('')
  const left = columns.filter((key) => !order.includes(key))
  const ICON =
    'inline-flex size-11 items-center justify-center rounded-lg text-ink-muted hover:bg-neutral-soft disabled:opacity-40'
  return (
    <fieldset className="min-w-0 animate-fade-in space-y-3">
      <legend className="text-sm font-medium">{t('data.access.maskOrder')}</legend>
      <p className="text-xs text-ink-muted">{t('data.access.maskOrderHint')}</p>
      {order.length > 0 && (
        <ol className="divide-y divide-line rounded-xl border border-line">
          {order.map((key, i) => (
            <li key={key} className="flex items-center gap-2 px-3 py-1">
              <span className="w-6 shrink-0 text-sm font-semibold text-ink-muted tabular-nums">
                {i + 1}
              </span>
              <span className="min-w-0 flex-1 text-sm break-words">{label(key)}</span>
              <button
                type="button"
                aria-label={t('data.access.earlier', { name: label(key) })}
                disabled={i === 0}
                onClick={() => onChange(moved(order, i, -1))}
                className={ICON}
              >
                <ArrowUp aria-hidden="true" className="size-4" />
              </button>
              <button
                type="button"
                aria-label={t('data.access.later', { name: label(key) })}
                disabled={i === order.length - 1}
                onClick={() => onChange(moved(order, i, 1))}
                className={ICON}
              >
                <ArrowDown aria-hidden="true" className="size-4" />
              </button>
              <button
                type="button"
                aria-label={t('data.access.removeFromOrder', { name: label(key) })}
                onClick={() => onChange(order.filter((other) => other !== key))}
                className={ICON}
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            </li>
          ))}
        </ol>
      )}
      {left.length > 0 && order.length < MOST && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="min-w-0 sm:w-80">
            <label htmlFor={id} className="mb-1 block text-sm font-medium">
              {t('data.access.column')}
            </label>
            <select
              id={id}
              value={pick}
              onChange={(event) => setPick(event.target.value)}
              className="min-h-11 w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink focus:border-brand-500"
            >
              <option value="">{t('data.relation.pick')}</option>
              {left.map((key) => (
                <option key={key} value={key}>
                  {label(key)}
                </option>
              ))}
            </select>
          </div>
          <Button
            variant="secondary"
            disabled={!pick}
            onClick={() => {
              onChange([...order, pick])
              setPick('')
            }}
          >
            {t('actions.add')}
          </Button>
        </div>
      )}
    </fieldset>
  )
}
