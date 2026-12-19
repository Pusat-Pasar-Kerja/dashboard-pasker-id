import type { DatasetDetail, RuleDto } from '@dashboard/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, ShieldCheck, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/Dialog'
import { FormAlert, SelectField } from '../../components/ui/Form'
import { Section } from '../../components/ui/Section'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { useToast } from '../../components/ui/toast-context'
import { inLocale, useLocale } from '../../i18n/use-locale'
import { apiErrorText } from '../../lib/api-errors'
import { useDataSource } from '../../services/use-data-source'
import { isDate, isTotal } from '../fields'
import { LeaveGuard } from '../guard'
import { QuickSearch } from '../sql/TableTree'
import { useDataChanged } from '../use-data-changed'
import { usePeople } from '../use-people'

type Value = string | null
interface RuleForm {
  user_id: string
  field_id: string
  operator_code: RuleDto['operator_code']
  values: Value[]
}
const EMPTY: RuleForm = { user_id: '', field_id: '', operator_code: 'IN', values: [] }
/** Values named in one line; a longer list says how many more there are. */
const NAMED = 8
/** As many as the server keeps in one rule. */
const MOST = 500

/** Which rows one person sees in every chart made from this data. */
export function RulesTab({ code, dataset }: { code: string; dataset: DatasetDetail }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const ds = useDataSource()
  const toast = useToast()
  const client = useQueryClient()
  const changed = useDataChanged()
  const key = ['rules', code, dataset.id]
  const rules = useQuery({ queryKey: key, queryFn: () => ds.listRules(code, dataset.id) })
  const [form, setForm] = useState<RuleForm>(EMPTY)
  const [target, setTarget] = useState<RuleDto | null>(null)
  const [asking, setAsking] = useState(false)
  const heading = useRef<HTMLDivElement>(null)
  const label = useValueLabel(dataset)
  const keep = (list: RuleDto[]) => {
    client.setQueryData(key, list)
    void changed()
  }
  const remove = useMutation({
    mutationFn: (rule: RuleDto) => ds.removeRule(code, dataset.id, rule.id),
    onSuccess: (list) => {
      setAsking(false)
      keep(list)
      toast.show(t('data.rule.removed'))
    },
    onError: (error) => {
      setAsking(false)
      toast.show(apiErrorText(t, error), 'error')
    },
  })
  const fieldName = (rule: RuleDto) => {
    const field = dataset.fields.find((f) => f.id === rule.field.id)
    return field ? inLocale(locale, field.label, field.label_en) : rule.field.label
  }
  return (
    <div className="space-y-5">
      <Section title={t('data.rule.title')} description={t('data.rule.hint')}>
        {rules.isPending ? (
          <LoadingState rows={2} />
        ) : rules.isError ? (
          <ErrorState error={rules.error} onRetry={() => void rules.refetch()} />
        ) : rules.data.length === 0 ? (
          <EmptyState title={t('data.rule.noneTitle')} description={t('data.rule.none')} />
        ) : (
          <ul className="divide-y divide-line">
            {rules.data.map((rule) => (
              <li
                key={rule.id}
                className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0 text-sm">
                  <p className="font-semibold break-words">{rule.user.display_name}</p>
                  <p className="mt-0.5 break-words text-ink-muted">
                    {t(`data.rule.sentence.${rule.operator_code}`, {
                      field: fieldName(rule),
                      values: rule.values
                        .slice(0, NAMED)
                        .map((value) => label(value, rule.field.id))
                        .join(', '),
                    })}
                    {rule.values.length > NAMED &&
                      ` ${t('data.rule.more', { count: rule.values.length - NAMED })}`}
                  </p>
                </div>
                <div className="flex shrink-0">
                  <button
                    type="button"
                    aria-label={t('data.rule.edit', { name: rule.user.display_name })}
                    onClick={() => {
                      setForm({
                        user_id: rule.user.id,
                        field_id: rule.field.id,
                        operator_code: rule.operator_code,
                        values: rule.values,
                      })
                      heading.current?.focus()
                    }}
                    className="inline-flex size-11 items-center justify-center rounded-lg text-ink-muted hover:bg-neutral-soft"
                  >
                    <Pencil aria-hidden="true" className="size-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={t('data.rule.remove', { name: rule.user.display_name })}
                    onClick={() => {
                      setTarget(rule)
                      setAsking(true)
                    }}
                    className="inline-flex size-11 items-center justify-center rounded-lg text-ink-muted hover:bg-danger-soft hover:text-danger"
                  >
                    <Trash2 aria-hidden="true" className="size-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <div ref={heading} tabIndex={-1} className="scroll-mt-24 outline-none">
        <RuleEditor
          code={code}
          dataset={dataset}
          rules={rules.data ?? []}
          form={form}
          onChange={setForm}
          onSaved={keep}
        />
      </div>
      <ConfirmDialog
        open={asking}
        title={t('data.rule.removeTitle', { name: target?.user.display_name })}
        body={t('data.rule.removeBody')}
        confirmLabel={t('data.rule.removeThis')}
        busy={remove.isPending}
        onConfirm={() => target && remove.mutate(target)}
        onCancel={() => setAsking(false)}
      />
    </div>
  )
}

/** A member of a column as people read it. */
function useValueLabel(dataset: DatasetDetail) {
  const { t } = useTranslation()
  return (value: Value, field: string): string => {
    if (value === null) return t('chart.words.none')
    const type = dataset.fields.find((f) => f.id === field)?.data_type
    if (type !== 'BOOLEAN') return value
    return value === 'true' ? t('chart.words.yes') : t('chart.words.no')
  }
}

function RuleEditor({
  code,
  dataset,
  rules,
  form,
  onChange,
  onSaved,
}: {
  code: string
  dataset: DatasetDetail
  rules: RuleDto[]
  form: RuleForm
  onChange: (form: RuleForm) => void
  onSaved: (rules: RuleDto[]) => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const ds = useDataSource()
  const toast = useToast()
  const { people, isPending, error } = usePeople(code)
  const [tried, setTried] = useState(false)
  const fields = dataset.fields.filter(
    (field) =>
      field.field_role === 'DIMENSION' &&
      !isDate(field.data_type) &&
      !isTotal(field, dataset.fields),
  )
  const save = useMutation({
    mutationFn: () => ds.saveRule(code, dataset.id, form),
    onSuccess: (list) => {
      onChange(EMPTY)
      setTried(false)
      onSaved(list)
      toast.show(t('data.rule.saved'))
    },
  })
  const kept = rules.find(
    (rule) => rule.user.id === form.user_id && rule.field.id === form.field_id,
  )
  const unchanged =
    kept?.operator_code === form.operator_code &&
    kept.values.length === form.values.length &&
    kept.values.every((value) => form.values.includes(value))
  const full = form.user_id !== '' && form.field_id !== '' && form.values.length > 0
  return (
    <Section title={t('data.rule.add')} description={t('data.rule.addHint')}>
      <LeaveGuard dirty={form.values.length > 0 && !unchanged && !save.isPending} />
      <form
        noValidate
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault()
          setTried(true)
          if (full) save.mutate()
        }}
      >
        <div className="grid items-start gap-4 sm:grid-cols-3">
          <SelectField
            label={t('data.grant.person')}
            required
            disabled={isPending}
            value={form.user_id}
            error={tried && !form.user_id ? t('form.required') : undefined}
            onChange={(event) => onChange({ ...form, user_id: event.target.value })}
            options={[
              { value: '', label: isPending ? t('states.loading') : t('data.relation.pick') },
              ...people.map((person) => ({
                value: person.id,
                label: `${person.name} (${person.email})`,
              })),
            ]}
          />
          <SelectField
            label={t('data.rowFilter.column')}
            required
            value={form.field_id}
            error={tried && !form.field_id ? t('form.required') : undefined}
            onChange={(event) => onChange({ ...form, field_id: event.target.value, values: [] })}
            options={[
              { value: '', label: t('data.relation.pick') },
              ...fields.map((field) => ({
                value: field.id,
                label: inLocale(locale, field.label, field.label_en),
              })),
            ]}
          />
          <SelectField
            label={t('data.rule.operator')}
            required
            value={form.operator_code}
            onChange={(event) =>
              onChange({
                ...form,
                operator_code: event.target.value as RuleDto['operator_code'],
              })
            }
            options={(['IN', 'NOT_IN'] as const).map((operator) => ({
              value: operator,
              label: t(`data.rule.operators.${operator}`),
            }))}
          />
        </div>
        {form.field_id !== '' && (
          <ValuePicker
            key={form.field_id}
            code={code}
            dataset={dataset}
            field={form.field_id}
            picked={form.values}
            onChange={(values) => onChange({ ...form, values })}
          />
        )}
        {tried && form.field_id !== '' && form.values.length === 0 && (
          <FormAlert message={t('data.rule.pickValues')} />
        )}
        {kept && <p className="text-sm text-ink-muted">{t('data.rule.replaces')}</p>}
        <FormAlert
          message={
            save.isError ? apiErrorText(t, save.error) : error ? apiErrorText(t, error) : null
          }
        />
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button type="submit" icon={ShieldCheck} loading={save.isPending}>
            {t('data.rule.save')}
          </Button>
          {(form.user_id || form.field_id) && (
            <Button
              variant="secondary"
              disabled={save.isPending}
              onClick={() => {
                onChange(EMPTY)
                setTried(false)
                save.reset()
              }}
            >
              {t('actions.cancel')}
            </Button>
          )}
        </div>
      </form>
    </Section>
  )
}

/** The members of a column as they are in the data, so nobody has to type them exactly. */
function ValuePicker({
  code,
  dataset,
  field,
  picked,
  onChange,
}: {
  code: string
  dataset: DatasetDetail
  field: string
  picked: Value[]
  onChange: (values: Value[]) => void
}) {
  const { t } = useTranslation()
  const ds = useDataSource()
  const label = useValueLabel(dataset)
  const [words, setWords] = useState('')
  const members = useQuery({
    queryKey: ['members-of', code, dataset.id, field],
    queryFn: async () => {
      const result = await ds.ask(code, dataset.id, {
        dims: [{ field }],
        measures: [{ field: null, agg: 'COUNT' }],
        filters: [],
        limit: { count: MOST, from: 'TOP', other: false },
      })
      return result?.rows.map((row) => row.d[0] ?? null) ?? []
    },
  })
  if (members.isPending) return <LoadingState rows={3} />
  if (members.isError) {
    return <ErrorState error={members.error} onRetry={() => void members.refetch()} />
  }
  // What was chosen before stays visible, also when the data no longer contains it.
  const all = [...new Set([...picked, ...members.data])]
    .map((value) => ({ value, text: label(value, field) }))
    .sort((a, b) => a.text.localeCompare(b.text, 'id', { numeric: true }))
  const shown = all.filter((item) => item.text.toLowerCase().includes(words.trim().toLowerCase()))
  return (
    <fieldset className="min-w-0 animate-fade-in">
      <legend className="mb-2 text-sm font-medium">
        {t('data.rule.values')}{' '}
        <span className="font-normal text-ink-muted">
          ({t('data.rule.picked', { count: picked.length })})
        </span>
      </legend>
      <div className="mb-2 max-w-md">
        <QuickSearch label={t('data.rule.searchValues')} value={words} onChange={setWords} />
      </div>
      {shown.length === 0 ? (
        <p className="py-3 text-sm text-ink-muted">{t('states.noSearchResult')}</p>
      ) : (
        <div className="grid max-h-64 gap-x-4 overflow-y-auto rounded-xl border border-line p-2 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map(({ value, text }) => (
            <label
              key={value ?? ' '}
              className="flex min-h-9 cursor-pointer items-center gap-2 rounded px-1 text-sm hover:bg-brand-50 pointer-coarse:min-h-11"
            >
              <input
                type="checkbox"
                checked={picked.includes(value)}
                onChange={(event) =>
                  onChange(
                    event.target.checked
                      ? [...picked, value]
                      : picked.filter((other) => other !== value),
                  )
                }
                className="size-4 shrink-0 accent-brand-700"
              />
              <span className="min-w-0 break-words">{text}</span>
            </label>
          ))}
        </div>
      )}
    </fieldset>
  )
}
