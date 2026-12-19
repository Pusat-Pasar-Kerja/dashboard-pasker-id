import type { DatasetDetail, RelationDto } from '@dashboard/shared'
import { useMutation, useQuery } from '@tanstack/react-query'
import { ArrowRight, Link2, Plus, Unlink } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/Dialog'
import { FormAlert, SelectField } from '../../components/ui/Form'
import { Section } from '../../components/ui/Section'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { useToast } from '../../components/ui/toast-context'
import { useDatasets } from '../../hooks/queries'
import { inLocale, useLocale } from '../../i18n/use-locale'
import { apiErrorText } from '../../lib/api-errors'
import { spacePath } from '../../lib/home'
import { ApiClientError } from '../../services/api-client'
import { useDataSource } from '../../services/use-data-source'
import { useDataChanged } from '../use-data-changed'

/**
 * Data that completes other data: a list of provinces adds the region to every row. Only
 * lookups are possible, so a relation can never count a row twice.
 */
export function RelationsTab({ code, dataset }: { code: string; dataset: DatasetDetail }) {
  const { t } = useTranslation()
  const ds = useDataSource()
  const toast = useToast()
  const changed = useDataChanged()
  const [target, setTarget] = useState<RelationDto | null>(null)
  const [asking, setAsking] = useState(false)
  const remove = useMutation({
    mutationFn: (relation: RelationDto) => ds.removeRelation(code, relation.id),
    onSuccess: async () => {
      setAsking(false)
      toast.show(t('data.relation.removed'))
      await changed()
    },
    onError: (error) => {
      setAsking(false)
      toast.show(apiErrorText(t, error), 'error')
    },
  })
  const uses = dataset.relations.filter((relation) => relation.left_dataset.id === dataset.id)
  const serves = dataset.relations.filter((relation) => relation.right_dataset.id === dataset.id)
  return (
    <div className="space-y-5">
      <Section title={t('data.relation.title')} description={t('data.relation.hint')}>
        {uses.length === 0 ? (
          <EmptyState title={t('data.relation.noneTitle')} description={t('data.relation.none')} />
        ) : (
          <ul className="divide-y divide-line">
            {uses.map((relation) => (
              <li
                key={relation.id}
                className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0 text-sm">
                  <Link
                    to={spacePath(code, `data/${relation.right_dataset.id}`)}
                    className="font-semibold break-words text-brand-700 hover:underline"
                  >
                    {relation.right_dataset.name}
                  </Link>
                  <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-ink-muted">
                    <code className="font-mono text-xs break-all">{relation.left_field}</code>
                    <ArrowRight aria-label={t('data.relation.equals')} className="size-3.5" />
                    <code className="font-mono text-xs break-all">{relation.right_field}</code>
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={t('data.relation.remove', { name: relation.right_dataset.name })}
                  onClick={() => {
                    setTarget(relation)
                    setAsking(true)
                  }}
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-danger-soft hover:text-danger"
                >
                  <Unlink aria-hidden="true" className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Section>
      {serves.length > 0 && (
        <Section title={t('data.relation.serves')} description={t('data.relation.servesHint')}>
          <ul className="space-y-2 text-sm">
            {serves.map((relation) => (
              <li key={relation.id} className="flex items-start gap-2">
                <Link2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand-700" />
                <Link
                  to={spacePath(code, `data/${relation.left_dataset.id}`)}
                  className="min-w-0 font-medium break-words text-brand-700 hover:underline"
                >
                  {relation.left_dataset.name}
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}
      <AddRelation code={code} dataset={dataset} related={uses.map((r) => r.right_dataset.id)} />
      <ConfirmDialog
        open={asking}
        title={t('data.relation.removeTitle', { name: target?.right_dataset.name })}
        body={t('data.relation.removeBody')}
        confirmLabel={t('data.relation.removeThis')}
        busy={remove.isPending}
        onConfirm={() => target && remove.mutate(target)}
        onCancel={() => setAsking(false)}
      />
    </div>
  )
}

function AddRelation({
  code,
  dataset,
  related,
}: {
  code: string
  dataset: DatasetDetail
  related: string[]
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const ds = useDataSource()
  const toast = useToast()
  const changed = useDataChanged()
  const datasets = useDatasets(code)
  const [other, setOther] = useState('')
  const [left, setLeft] = useState('')
  const [right, setRight] = useState('')
  const detail = useQuery({
    queryKey: ['dataset', code, other],
    queryFn: () => ds.getDataset(code, other),
    enabled: other !== '',
  })
  const mine = dataset.fields.filter((field) => !field.formula)
  const theirs = (detail.data?.fields ?? []).filter((field) => !field.formula)
  // Columns with the same name usually belong together.
  const twin = mine.find((field) => theirs.some((t2) => t2.field_key === field.field_key))
  const leftKey = left || twin?.field_key || ''
  const rightKey = right || (theirs.some((f) => f.field_key === leftKey) ? leftKey : '')
  const add = useMutation({
    mutationFn: () =>
      ds.addRelation(code, {
        left_dataset_id: dataset.id,
        right_dataset_id: other,
        left_field: leftKey,
        right_field: rightKey,
      }),
    onSuccess: async () => {
      setOther('')
      setLeft('')
      setRight('')
      toast.show(t('data.relation.added'))
      await changed()
    },
  })
  if (datasets.isPending) return <LoadingState rows={2} />
  if (datasets.isError) {
    return <ErrorState error={datasets.error} onRetry={() => void datasets.refetch()} />
  }
  const choices = datasets.data.filter(
    (item) =>
      item.id !== dataset.id &&
      !item.is_people &&
      item.row_count !== null &&
      !related.includes(item.id),
  )
  const problem = add.error
  // Two people may add the same relation at once; the server then only says "conflict".
  const twice =
    problem instanceof ApiClientError && problem.status === 409 && problem.details.length === 0
  const optionsOf = (fields: typeof mine) => [
    { value: '', label: t('data.relation.pick') },
    ...fields.map((field) => ({
      value: field.field_key,
      label: inLocale(locale, field.label, field.label_en),
    })),
  ]
  return (
    <Section title={t('data.relation.add')} description={t('data.relation.addHint')}>
      {choices.length === 0 ? (
        <p className="text-sm text-ink-muted">{t('data.relation.noChoices')}</p>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault()
            if (leftKey && rightKey) add.mutate()
          }}
        >
          <div className="grid items-start gap-4 sm:grid-cols-3">
            <SelectField
              label={t('data.relation.other')}
              required
              value={other}
              onChange={(event) => {
                add.reset()
                setOther(event.target.value)
                setLeft('')
                setRight('')
              }}
              options={[
                { value: '', label: t('data.relation.pick') },
                ...choices.map((item) => ({
                  value: item.id,
                  label: inLocale(locale, item.name, item.name_en),
                })),
              ]}
            />
            <SelectField
              label={t('data.relation.left')}
              required
              disabled={!detail.data}
              value={leftKey}
              onChange={(event) => setLeft(event.target.value)}
              options={optionsOf(mine)}
            />
            <SelectField
              label={t('data.relation.right')}
              hint={t('data.relation.rightHint')}
              required
              disabled={!detail.data}
              value={rightKey}
              onChange={(event) => setRight(event.target.value)}
              options={optionsOf(theirs)}
            />
          </div>
          <FormAlert
            message={
              detail.isError
                ? apiErrorText(t, detail.error)
                : add.isError
                  ? twice
                    ? t('data.relation.twice')
                    : apiErrorText(t, problem)
                  : null
            }
          />
          <Button
            type="submit"
            icon={Plus}
            loading={add.isPending}
            disabled={!leftKey || !rightKey}
          >
            {t('data.relation.add')}
          </Button>
        </form>
      )}
    </Section>
  )
}
