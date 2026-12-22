import { MIN_PEOPLE_CELL, type DatasetDetail } from '@dashboard/shared'
import { TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Switch } from '../../components/a11y/Switch'
import { DescriptionList, Section } from '../../components/ui/Section'
import { inLocale, useLocale } from '../../i18n/use-locale'
import { formatNumber } from '../../lib/format'
import { ClassificationBadge } from '../badges'
import { differences, isEmpty, isNumber } from '../fields'
import { ClassificationChoice, PeopleFields } from '../ProtectionFields'
import { useSaveDataset } from '../use-dataset'
import { EditButton, EditForm, type PartProps } from './EditForm'

const PART = 'protection'

/** Who may see the figures, and how people in the data are protected. */
export function ProtectionPart(props: PartProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { dataset, editing, onEdit } = props
  const key = dataset.fields.find((field) => field.field_key === dataset.people_field_key)
  return (
    <Section
      title={t('data.protect.title')}
      action={
        <EditButton
          editing={editing}
          label={t('data.protect.title')}
          onClick={() => onEdit(PART)}
        />
      }
    >
      {editing === PART ? (
        <ProtectionForm {...props} />
      ) : (
        <DescriptionList
          items={[
            {
              label: t('data.protect.classification'),
              value: (
                <span className="flex flex-col items-start gap-1.5">
                  <ClassificationBadge value={dataset.classification_code} />
                  <span>{t(`data.classificationMeaning.${dataset.classification_code}`)}</span>
                </span>
              ),
              wide: true,
            },
            {
              label: t('data.protect.people'),
              value: dataset.is_people ? t('data.protect.peopleYes') : t('data.protect.peopleNo'),
            },
            {
              label: t('data.protect.rowAccess'),
              value: t(`data.rowAccess.${dataset.row_access_code}`),
            },
            ...(dataset.is_people
              ? [
                  {
                    label: t('data.protect.peopleKey'),
                    value: key
                      ? inLocale(locale, key.label, key.label_en)
                      : t('data.protect.onePerRow'),
                  },
                  {
                    label: t('data.protect.figures'),
                    value: dataset.exact_people
                      ? t('data.protect.figuresExact')
                      : t('data.protect.figuresProtected', {
                          count: dataset.min_cell_size,
                          number: formatNumber(dataset.min_cell_size, locale),
                        }),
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
  classification: dataset.classification_code,
  people: dataset.is_people,
  people_key: dataset.people_field_key ?? '',
  min_cell: String(Math.max(MIN_PEOPLE_CELL, dataset.min_cell_size)),
  exact: dataset.exact_people,
})

function ProtectionForm({ code, dataset, isAdmin, onEdit }: PartProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const [before] = useState(() => formOf(dataset))
  const [form, setForm] = useState(before)
  const [tried, setTried] = useState(false)
  const save = useSaveDataset(code, dataset.id, () => onEdit(null))
  // Only an administrator may make the protection of people weaker.
  const locked = dataset.is_people && !isAdmin
  const least = locked ? Math.max(MIN_PEOPLE_CELL, dataset.min_cell_size) : MIN_PEOPLE_CELL
  const cell = Number(form.min_cell)
  const cellOk = Number.isInteger(cell) && cell >= least && cell <= 1000
  const changes = differences(before, form)
  const closes = before.classification === 'TERBUKA' && form.classification !== 'TERBUKA'
  // Open rows and people do not go together: they close, and reopen per person.
  const closesRows = form.people && dataset.row_access_code === 'MEMBERS'
  const valid = (!form.people || cellOk) && (!closesRows || isAdmin)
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
        const turned = form.people && !before.people
        save.mutate({
          ...(changes.classification && { classification_code: form.classification }),
          ...(changes.people !== undefined && { is_people: form.people }),
          ...(form.people &&
            (turned || changes.people_key !== undefined) && {
              people_field_key: form.people_key || null,
            }),
          ...(form.people && (turned || changes.min_cell !== undefined) && { min_cell_size: cell }),
          ...(form.people && changes.exact !== undefined && { exact_people: form.exact }),
          ...(closesRows && isAdmin && { row_access_code: 'NONE' as const }),
        })
      }}
    >
      <ClassificationChoice
        value={form.classification}
        current={dataset.classification_code}
        isAdmin={isAdmin}
        onChange={(classification) => setForm({ ...form, classification })}
      />
      {closes && <Notice text={t('data.protect.closesPublic')} />}
      <PeopleFields
        people={form.people}
        peopleKey={form.people_key}
        minCell={form.min_cell}
        columns={dataset.fields
          .filter((field) => !field.formula && isNumber(field.data_type))
          .map((field) => ({
            key: field.field_key,
            label: inLocale(locale, field.label, field.label_en),
          }))}
        locked={locked}
        least={least}
        errors={{
          min_cell: tried && !cellOk ? t('data.protect.minCellInvalid', { min: least }) : undefined,
        }}
        onChange={(change) => setForm((now) => ({ ...now, ...change }))}
      />
      {form.people && (
        <Switch
          label={t('data.protect.exact')}
          hint={
            isAdmin || form.exact ? t('data.protect.exactHint') : t('data.protect.exactByAdmin')
          }
          checked={form.exact}
          // Turning it on lowers the protection: an administrator's call. Anybody may turn it off.
          disabled={!isAdmin && !form.exact}
          onChange={(exact) => setForm({ ...form, exact })}
        />
      )}
      {form.people && form.exact && !before.exact && <Notice text={t('data.protect.exactOn')} />}
      {closesRows && (
        <Notice text={isAdmin ? t('data.protect.closesRows') : t('data.protect.closeRowsFirst')} />
      )}
      {before.people !== form.people && <Notice text={t('data.protect.rereads')} />}
    </EditForm>
  )
}

/** What else happens when this is saved. */
export function Notice({ text }: { text: string }) {
  return (
    <p
      role="status"
      className="flex animate-fade-in items-start gap-2 rounded-lg bg-warning-soft p-3 text-sm text-warning"
    >
      <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <span className="min-w-0">{text}</span>
    </p>
  )
}
