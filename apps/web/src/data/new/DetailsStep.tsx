import { MIN_PEOPLE_CELL } from '@dashboard/shared'
import { ArrowLeft, DatabaseZap, LoaderCircle } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/ui/Button'
import { FormAlert, TextField } from '../../components/ui/Form'
import { Section } from '../../components/ui/Section'
import { peopleColumns } from '../columns'
import type { Phase } from '../create'
import { ClassificationChoice, PeopleFields } from '../ProtectionFields'
import {
  detailProblems,
  keptColumns,
  type ColumnEdits,
  type DetailProblem,
  type Details,
  type Prepared,
} from './draft'

/** Step 3: the name people will see, where it comes from, and who may see it. */
export function DetailsStep({
  prepared,
  edits,
  details,
  isAdmin,
  phase,
  error,
  onChange,
  onBack,
  onCreate,
}: {
  prepared: Prepared
  edits: ColumnEdits
  details: Details
  isAdmin: boolean
  /** What is being done right now, or null while the form is open. */
  phase: Phase | null
  error: string | null
  onChange: (change: Partial<Details>) => void
  onBack: () => void
  onCreate: () => void
}) {
  const { t } = useTranslation()
  const [tried, setTried] = useState(false)
  const problems = detailProblems(details)
  const say = (problem: DetailProblem | undefined) =>
    tried && problem
      ? problem === 'REQUIRED'
        ? t('form.required')
        : t('data.protect.minCellInvalid', { min: MIN_PEOPLE_CELL })
      : undefined
  const { choices } = peopleColumns(keptColumns(prepared.columns, edits))

  return (
    <Section title={t('data.new.detailsTitle')} description={t('data.new.detailsIntro')}>
      <form
        noValidate
        className="space-y-6"
        onSubmit={(event) => {
          event.preventDefault()
          setTried(true)
          if (Object.keys(problems).length === 0) onCreate()
        }}
      >
        <fieldset disabled={phase !== null} className="min-w-0 space-y-6">
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <TextField
              className="sm:col-span-2"
              label={t('data.about.name')}
              hint={t('data.about.nameHint')}
              required
              maxLength={200}
              value={details.name}
              error={say(problems.name)}
              onChange={(event) => onChange({ name: event.target.value })}
            />
            <TextField
              label={t('data.about.source')}
              hint={t('data.about.sourceHint')}
              required
              maxLength={200}
              placeholder={t('data.about.sourcePlaceholder')}
              value={details.source_label}
              error={say(problems.source_label)}
              onChange={(event) => onChange({ source_label: event.target.value })}
            />
            <TextField
              label={t('data.about.producer')}
              hint={t('data.about.producerHint')}
              maxLength={200}
              value={details.data_producer}
              onChange={(event) => onChange({ data_producer: event.target.value })}
            />
            <TextField
              label={t('data.about.asOf')}
              hint={t('data.about.asOfHint')}
              type="date"
              value={details.as_of}
              onChange={(event) => onChange({ as_of: event.target.value })}
            />
          </div>
          <ClassificationChoice
            value={details.classification}
            isAdmin={isAdmin}
            onChange={(classification) => onChange({ classification })}
          />
          <PeopleFields
            people={details.people}
            peopleKey={details.people_key}
            minCell={details.min_cell}
            columns={choices.map((column) => ({
              key: column.key,
              label: edits[column.key]?.label?.trim() || column.label,
            }))}
            errors={{ people: say(problems.people), min_cell: say(problems.min_cell) }}
            onChange={onChange}
          />
        </fieldset>

        <FormAlert message={error} />
        {phase && (
          <p
            role="status"
            className="flex animate-fade-in items-start gap-3 rounded-xl bg-info-soft p-4 text-sm text-info"
          >
            <LoaderCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0 animate-spin" />
            <span>
              <span className="block font-semibold">{t(`data.new.phase.${phase}`)}</span>
              {t('data.new.phaseBody')}
            </span>
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:justify-between">
          <Button variant="secondary" icon={ArrowLeft} disabled={phase !== null} onClick={onBack}>
            {t('actions.back')}
          </Button>
          <Button type="submit" icon={DatabaseZap} loading={phase !== null}>
            {t('data.new.create')}
          </Button>
        </div>
      </form>
    </Section>
  )
}
