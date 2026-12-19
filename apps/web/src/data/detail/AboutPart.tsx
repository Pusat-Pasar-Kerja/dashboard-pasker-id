import { NO_VALUE, type DatasetDetail } from '@dashboard/shared'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TextArea, TextField } from '../../components/ui/Form'
import { DescriptionList, Section } from '../../components/ui/Section'
import { differences, isEmpty, orNull } from '../fields'
import { useSaveDataset } from '../use-dataset'
import { EditButton, EditForm, type PartProps } from './EditForm'

const PART = 'about'

/** What the data is, who made it, and the source line people read below every chart. */
export function AboutPart(props: PartProps) {
  const { t } = useTranslation()
  const { dataset, editing, onEdit } = props
  return (
    <Section
      title={t('data.about.title')}
      action={
        <EditButton editing={editing} label={t('data.about.title')} onClick={() => onEdit(PART)} />
      }
    >
      {editing === PART ? (
        <AboutForm {...props} />
      ) : (
        <DescriptionList
          items={[
            {
              label: t('fields.description'),
              value: dataset.description || t('data.about.noDescription'),
              wide: true,
            },
            { label: t('data.about.source'), value: dataset.source_label },
            { label: t('data.about.producer'), value: dataset.data_producer || NO_VALUE },
            { label: t('fields.nameEn'), value: dataset.name_en || NO_VALUE },
            { label: t('data.about.sourceEn'), value: dataset.source_label_en || NO_VALUE },
          ]}
        />
      )}
    </Section>
  )
}

const formOf = (dataset: DatasetDetail) => ({
  name: dataset.name,
  name_en: dataset.name_en ?? '',
  description: dataset.description ?? '',
  source_label: dataset.source_label,
  source_label_en: dataset.source_label_en ?? '',
  data_producer: dataset.data_producer ?? '',
})

function AboutForm({ code, dataset, onEdit }: PartProps) {
  const { t } = useTranslation()
  const [before] = useState(() => formOf(dataset))
  const [form, setForm] = useState(before)
  const [tried, setTried] = useState(false)
  const save = useSaveDataset(code, dataset.id, () => onEdit(null))
  const changes = differences(before, form)
  const valid = Boolean(form.name.trim() && form.source_label.trim())
  const missing = (value: string) => (tried && !value.trim() ? t('form.required') : undefined)
  const set = (change: Partial<typeof form>) => setForm((now) => ({ ...now, ...change }))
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
        save.mutate({
          ...(changes.name !== undefined && { name: form.name.trim() }),
          ...(changes.name_en !== undefined && { name_en: orNull(form.name_en) }),
          ...(changes.description !== undefined && { description: orNull(form.description) }),
          ...(changes.source_label !== undefined && { source_label: form.source_label.trim() }),
          ...(changes.source_label_en !== undefined && {
            source_label_en: orNull(form.source_label_en),
          }),
          ...(changes.data_producer !== undefined && {
            data_producer: orNull(form.data_producer),
          }),
        })
      }}
    >
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <TextField
          label={t('data.about.name')}
          hint={t('data.about.nameHint')}
          required
          maxLength={200}
          value={form.name}
          error={missing(form.name)}
          onChange={(event) => set({ name: event.target.value })}
        />
        <TextField
          label={t('fields.nameEn')}
          maxLength={200}
          value={form.name_en}
          onChange={(event) => set({ name_en: event.target.value })}
        />
        <TextArea
          className="sm:col-span-2"
          label={t('fields.description')}
          hint={t('data.about.descriptionHint')}
          rows={3}
          maxLength={5000}
          value={form.description}
          onChange={(event) => set({ description: event.target.value })}
        />
        <TextField
          label={t('data.about.source')}
          hint={t('data.about.sourceHint')}
          required
          maxLength={300}
          value={form.source_label}
          error={missing(form.source_label)}
          onChange={(event) => set({ source_label: event.target.value })}
        />
        <TextField
          label={t('data.about.sourceEn')}
          maxLength={300}
          value={form.source_label_en}
          onChange={(event) => set({ source_label_en: event.target.value })}
        />
        <TextField
          label={t('data.about.producer')}
          hint={t('data.about.producerHint')}
          maxLength={200}
          value={form.data_producer}
          onChange={(event) => set({ data_producer: event.target.value })}
        />
      </div>
    </EditForm>
  )
}
