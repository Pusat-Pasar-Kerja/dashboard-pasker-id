import { formatWib, NO_VALUE, REFRESH_CHOICES, type DatasetDetail } from '@dashboard/shared'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SelectField, TextField } from '../../components/ui/Form'
import { DescriptionList, Section } from '../../components/ui/Section'
import { useLocale } from '../../i18n/use-locale'
import { differences, isEmpty } from '../fields'
import { FIRST_TIME, hasTime, isRefreshChoice, wibTime } from '../schedule'
import { useSaveDataset } from '../use-dataset'
import { EditButton, EditForm, type PartProps } from './EditForm'

const PART = 'schedule'

/** "Setiap Hari", also for an interval that is not among the choices. */
function useIntervalText() {
  const { t } = useTranslation()
  return (minutes: number | null): string =>
    minutes === null
      ? t('data.schedule.never')
      : isRefreshChoice(minutes)
        ? t(`data.schedule.every.${minutes}`)
        : t('data.schedule.everyMinutes', { count: minutes })
}

/** When new figures are fetched, and how large a drop in rows is suspicious. */
export function SchedulePart(props: PartProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const text = useIntervalText()
  const { dataset, editing, onEdit } = props
  const file = dataset.source_kind === 'FILE'
  return (
    <Section
      title={t('data.schedule.title')}
      action={
        <EditButton
          editing={editing}
          label={t('data.schedule.title')}
          onClick={() => onEdit(PART)}
        />
      }
    >
      {editing === PART ? (
        <ScheduleForm {...props} />
      ) : (
        <DescriptionList
          items={[
            {
              label: t('data.schedule.interval'),
              value: file ? t('data.schedule.byFile') : text(dataset.refresh_interval_minutes),
            },
            {
              label: t('data.schedule.next'),
              value: dataset.next_refresh_at
                ? formatWib(dataset.next_refresh_at, locale)
                : NO_VALUE,
            },
            {
              label: t('data.schedule.drop'),
              value: t('data.schedule.dropValue', { percent: dataset.drop_alert_percent }),
              wide: true,
            },
          ]}
        />
      )}
    </Section>
  )
}

const formOf = (dataset: DatasetDetail) => ({
  minutes: dataset.refresh_interval_minutes,
  time:
    hasTime(dataset.refresh_interval_minutes) && dataset.next_refresh_at
      ? wibTime(dataset.next_refresh_at)
      : FIRST_TIME,
  drop: String(dataset.drop_alert_percent),
})

function ScheduleForm({ code, dataset, onEdit }: PartProps) {
  const { t } = useTranslation()
  const text = useIntervalText()
  const [before] = useState(() => formOf(dataset))
  const [form, setForm] = useState(before)
  const [tried, setTried] = useState(false)
  const save = useSaveDataset(code, dataset.id, () => onEdit(null))
  const file = dataset.source_kind === 'FILE'
  const drop = Number(form.drop)
  const dropOk = Number.isInteger(drop) && drop >= 1 && drop <= 100
  const timeOk = !hasTime(form.minutes) || /^\d{2}:\d{2}$/.test(form.time)
  const changes = differences(before, form)
  const options: (number | null)[] = [null, ...REFRESH_CHOICES]
  // An interval set elsewhere stays visible instead of silently becoming another one.
  if (!options.includes(before.minutes)) options.push(before.minutes)
  return (
    <EditForm
      dirty={!isEmpty(changes)}
      valid={dropOk && timeOk}
      busy={save.isPending}
      error={save.error}
      onCancel={() => onEdit(null)}
      onSubmit={() => {
        setTried(true)
        if (!dropOk || !timeOk) return
        if (isEmpty(changes)) return onEdit(null)
        const replan = 'minutes' in changes || (hasTime(form.minutes) && 'time' in changes)
        save.mutate({
          ...(changes.drop !== undefined && { drop_alert_percent: drop }),
          ...(replan && {
            refresh_interval_minutes: form.minutes,
            ...(hasTime(form.minutes) && { refresh_time: form.time }),
          }),
        })
      }}
    >
      <div className="grid items-start gap-4 sm:grid-cols-2">
        {!file && (
          <SelectField
            label={t('data.schedule.interval')}
            hint={t('data.schedule.intervalHint')}
            required
            value={form.minutes === null ? '' : String(form.minutes)}
            onChange={(event) =>
              setForm({
                ...form,
                minutes: event.target.value ? Number(event.target.value) : null,
              })
            }
            options={options.map((minutes) => ({
              value: minutes === null ? '' : String(minutes),
              label: text(minutes),
            }))}
          />
        )}
        {!file && hasTime(form.minutes) && (
          <TextField
            label={t('data.schedule.time')}
            hint={t('data.schedule.timeHint')}
            required
            type="time"
            value={form.time}
            error={tried && !timeOk ? t('form.required') : undefined}
            onChange={(event) => setForm({ ...form, time: event.target.value })}
          />
        )}
        <TextField
          label={t('data.schedule.dropField')}
          hint={t('data.schedule.dropHint')}
          required
          type="number"
          inputMode="numeric"
          min={1}
          max={100}
          value={form.drop}
          error={tried && !dropOk ? t('data.schedule.dropInvalid') : undefined}
          onChange={(event) => setForm({ ...form, drop: event.target.value })}
        />
      </div>
    </EditForm>
  )
}
