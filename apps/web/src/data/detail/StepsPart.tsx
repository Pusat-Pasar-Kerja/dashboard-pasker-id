import type { PrepStep } from '@dashboard/shared'
import { ArrowDown, ArrowUp, Combine, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/ui/Button'
import { CheckboxField, SelectField, TextArea, TextField } from '../../components/ui/Form'
import { Section } from '../../components/ui/Section'
import { inLocale, useLocale } from '../../i18n/use-locale'
import { useSaveDataset } from '../use-dataset'
import { EditButton, EditForm, type PartProps } from './EditForm'
import {
  CASES,
  draftOf,
  KEEP_LIMITS,
  KEEPS,
  MERGE_LIMITS,
  moved,
  newStep,
  STEP_KINDS,
  stepOf,
  valuesFit,
  type StepDraft,
} from './steps'

const PART = 'steps'
const LAST = 60
/** Values named in the sentence of a merge; the rest is counted. */
const NAMED = 10

/**
 * Corrections that run on their own every time the data is read. `onMerge` opens
 * "Gabungkan Nilai", where values are picked from the data instead of typed.
 */
export function StepsPart({ onMerge, ...props }: PartProps & { onMerge?: () => void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { dataset, editing, onEdit } = props
  const steps = dataset.prep_steps
  const labels = new Map(
    dataset.fields.map((field) => [field.field_key, inLocale(locale, field.label, field.label_en)]),
  )
  const listed = (values: string[]) =>
    values.length > NAMED + 1
      ? `${values.slice(0, NAMED).join(', ')}, ${t('data.merge.more', { count: values.length - NAMED })}`
      : values.join(', ')
  const sentence = (step: PrepStep): string => {
    const field = labels.get(step.field) ?? step.field
    switch (step.step) {
      case 'TRIM':
        return t('data.steps.text.TRIM', { field })
      case 'CASE':
        return t('data.steps.text.CASE', { field, to: t(`data.steps.case.${step.to}`) })
      case 'REPLACE':
        return step.whole
          ? t('data.steps.text.REPLACE', { field, find: step.find, with: step.with })
          : t('data.steps.text.REPLACE_PART', { field, find: step.find, with: step.with })
      case 'FILL':
        return t('data.steps.text.FILL', { field, with: step.with })
      case 'MERGE':
        return t('data.steps.text.MERGE', { field, values: listed(step.values), into: step.into })
      case 'KEEP':
        return t(`data.steps.text.${step.op}`, { field, values: step.values.join(', ') })
    }
  }
  return (
    <Section
      title={t('data.steps.title')}
      description={t('data.steps.hint')}
      action={
        editing === null && (
          <div className="flex flex-wrap gap-2">
            {onMerge && (
              <Button variant="secondary" icon={Combine} onClick={onMerge}>
                {t('data.merge.open')}
              </Button>
            )}
            <EditButton
              editing={editing}
              label={t('data.steps.title')}
              onClick={() => onEdit(PART)}
            />
          </div>
        )
      }
    >
      {editing === PART ? (
        <StepsForm {...props} />
      ) : steps.length === 0 ? (
        <p className="text-sm text-ink-muted">{t('data.steps.none')}</p>
      ) : (
        <ol className="list-decimal space-y-1.5 pl-5 text-sm marker:text-ink-muted">
          {steps.map((step, i) => (
            <li key={i} className="pl-1 break-words">
              {sentence(step)}
            </li>
          ))}
        </ol>
      )}
    </Section>
  )
}

function StepsForm({ code, dataset, onEdit }: PartProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const own = dataset.fields.filter((field) => !field.formula)
  const choices = own.map((field) => ({
    value: field.field_key,
    label: inLocale(locale, field.label, field.label_en),
  }))
  const [steps, setSteps] = useState(() => dataset.prep_steps.map(draftOf))
  const [next, setNext] = useState(steps.length)
  const [tried, setTried] = useState(false)
  const save = useSaveDataset(code, dataset.id, () => onEdit(null))
  const ready = steps.map(stepOf)
  const valid = ready.every((step) => step !== null)
  const dirty =
    steps.length !== dataset.prep_steps.length ||
    JSON.stringify(ready) !== JSON.stringify(dataset.prep_steps)
  const change = (id: number, part: Partial<StepDraft>) =>
    setSteps((now) => now.map((step) => (step.id === id ? { ...step, ...part } : step)))
  const ICON =
    'inline-flex size-11 items-center justify-center rounded-lg text-ink-muted hover:bg-neutral-soft disabled:opacity-40'
  return (
    <EditForm
      dirty={dirty}
      valid={valid}
      busy={save.isPending}
      error={save.error}
      onCancel={() => onEdit(null)}
      onSubmit={() => {
        setTried(true)
        if (!valid) return
        if (!dirty) return onEdit(null)
        save.mutate({ prep_steps: ready.filter((step) => step !== null) })
      }}
    >
      {steps.length === 0 && <p className="text-sm text-ink-muted">{t('data.steps.none')}</p>}
      <ol className="space-y-3">
        {steps.map((step, i) => (
          <li key={step.id} className="rounded-xl border border-line p-3 sm:p-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-sm font-semibold">{t('data.steps.number', { n: i + 1 })}</span>
              <span className="flex">
                <button
                  type="button"
                  aria-label={t('data.steps.up', { n: i + 1 })}
                  disabled={i === 0}
                  onClick={() => setSteps((now) => moved(now, i, -1))}
                  className={ICON}
                >
                  <ArrowUp aria-hidden="true" className="size-4" />
                </button>
                <button
                  type="button"
                  aria-label={t('data.steps.down', { n: i + 1 })}
                  disabled={i === steps.length - 1}
                  onClick={() => setSteps((now) => moved(now, i, 1))}
                  className={ICON}
                >
                  <ArrowDown aria-hidden="true" className="size-4" />
                </button>
                <button
                  type="button"
                  aria-label={t('data.steps.remove', { n: i + 1 })}
                  onClick={() => setSteps((now) => now.filter((item) => item.id !== step.id))}
                  className={`${ICON} hover:text-danger`}
                >
                  <Trash2 aria-hidden="true" className="size-4" />
                </button>
              </span>
            </div>
            <StepFields
              step={step}
              choices={choices}
              tried={tried && ready[i] === null}
              onChange={(part) => change(step.id, part)}
            />
          </li>
        ))}
      </ol>
      <Button
        variant="secondary"
        icon={Plus}
        disabled={steps.length >= LAST}
        onClick={() => {
          setSteps([...steps, newStep(next, choices[0]?.value ?? '')])
          setNext(next + 1)
        }}
      >
        {t('data.steps.add')}
      </Button>
    </EditForm>
  )
}

function StepFields({
  step,
  choices,
  tried,
  onChange,
}: {
  step: StepDraft
  choices: { value: string; label: string }[]
  /** Saving was refused because something in this step is missing. */
  tried: boolean
  onChange: (part: Partial<StepDraft>) => void
}) {
  const { t } = useTranslation()
  const required = tried ? t('form.required') : undefined
  return (
    <div className="grid items-start gap-4 sm:grid-cols-2">
      <SelectField
        label={t('data.steps.kind')}
        required
        value={step.step}
        onChange={(event) => onChange({ step: event.target.value as StepDraft['step'] })}
        options={STEP_KINDS.map((kind) => ({ value: kind, label: t(`data.steps.kinds.${kind}`) }))}
      />
      <SelectField
        label={t('data.steps.column')}
        required
        value={step.field}
        onChange={(event) => onChange({ field: event.target.value })}
        options={
          // A column that has gone stays readable until another one is picked.
          choices.some((choice) => choice.value === step.field)
            ? choices
            : [{ value: step.field, label: step.field }, ...choices]
        }
      />
      {step.step === 'CASE' && (
        <SelectField
          label={t('data.steps.to')}
          required
          value={step.to}
          onChange={(event) => onChange({ to: event.target.value as StepDraft['to'] })}
          options={CASES.map((to) => ({ value: to, label: t(`data.steps.case.${to}`) }))}
        />
      )}
      {step.step === 'REPLACE' && (
        <>
          <TextField
            label={t('data.steps.find')}
            required
            maxLength={300}
            value={step.find}
            error={step.find ? undefined : required}
            onChange={(event) => onChange({ find: event.target.value })}
          />
          <TextField
            label={t('data.steps.with')}
            hint={t('data.steps.withHint')}
            maxLength={300}
            value={step.with}
            onChange={(event) => onChange({ with: event.target.value })}
          />
          <CheckboxField
            className="sm:col-span-2"
            label={t('data.steps.whole')}
            hint={t('data.steps.wholeHint')}
            checked={step.whole}
            onChange={(event) => onChange({ whole: event.target.checked })}
          />
        </>
      )}
      {step.step === 'MERGE' && (
        <>
          <TextArea
            className="sm:col-span-2"
            label={t('data.steps.mergeValues')}
            hint={t('data.steps.valuesHint')}
            required
            rows={4}
            value={step.values}
            error={
              !valuesFit(step.values, MERGE_LIMITS)
                ? t('data.steps.tooMany', MERGE_LIMITS)
                : step.values.trim()
                  ? undefined
                  : required
            }
            onChange={(event) => onChange({ values: event.target.value })}
          />
          <TextField
            label={t('data.steps.mergeInto')}
            hint={t('data.steps.mergeIntoHint')}
            required
            maxLength={300}
            value={step.with}
            error={step.with.trim() ? undefined : required}
            onChange={(event) => onChange({ with: event.target.value })}
          />
        </>
      )}
      {step.step === 'FILL' && (
        <TextField
          label={t('data.steps.fill')}
          required
          maxLength={300}
          value={step.with}
          error={step.with.trim() ? undefined : required}
          onChange={(event) => onChange({ with: event.target.value })}
        />
      )}
      {step.step === 'KEEP' && (
        <>
          <SelectField
            label={t('data.steps.rows')}
            required
            value={step.op}
            onChange={(event) => onChange({ op: event.target.value as StepDraft['op'] })}
            options={KEEPS.map((op) => ({ value: op, label: t(`data.steps.keep.${op}`) }))}
          />
          {step.op !== 'NOT_EMPTY' && (
            <TextArea
              className="sm:col-span-2"
              label={t('data.steps.values')}
              hint={t('data.steps.valuesHint')}
              required
              rows={3}
              value={step.values}
              error={
                !valuesFit(step.values)
                  ? t('data.steps.tooMany', KEEP_LIMITS)
                  : step.values.trim()
                    ? undefined
                    : required
              }
              onChange={(event) => onChange({ values: event.target.value })}
            />
          )}
        </>
      )}
    </div>
  )
}
