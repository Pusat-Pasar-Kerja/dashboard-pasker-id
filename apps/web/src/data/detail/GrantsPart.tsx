import {
  formatWib,
  MIN_PEOPLE_CELL,
  ROW_LEVELS,
  wibDay,
  type DatasetDetail,
  type GrantDto,
  type RowLevel,
} from '@dashboard/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Clock, IdCard, ShieldCheck, Trash2, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/Dialog'
import { FormAlert, SelectField, TextArea, TextField } from '../../components/ui/Form'
import { Section } from '../../components/ui/Section'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { useToast } from '../../components/ui/toast-context'
import { useLocale } from '../../i18n/use-locale'
import { apiErrorText } from '../../lib/api-errors'
import { useDataSource } from '../../services/use-data-source'
import { ChoiceCards } from '../ChoiceCards'
import { LeaveGuard } from '../guard'
import { useDataChanged } from '../use-data-changed'
import { usePeople } from '../use-people'

const DAY_MS = 86_400_000
/** The server's rules: a purpose that says something, and a year at most. */
const PURPOSE = { min: 10, max: 300 }
const LONGEST_DAYS = 365
/** Level 1 sees masked rows, level 2 every row; only data about people tells them apart. */
const LEVEL_ICON = { MASKED: ShieldCheck, FULL: IdCard }

/** Who may open the rows, why, and until when. Every permission ends by itself. */
export function GrantsPart({
  code,
  dataset,
  guarded,
}: {
  code: string
  dataset: DatasetDetail
  /** Ask before something typed here is lost; off while another form asks. */
  guarded: boolean
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const ds = useDataSource()
  const toast = useToast()
  const client = useQueryClient()
  const changed = useDataChanged()
  const key = ['grants', code, dataset.id]
  const grants = useQuery({ queryKey: key, queryFn: () => ds.listGrants(code, dataset.id) })
  const [target, setTarget] = useState<GrantDto | null>(null)
  const [asking, setAsking] = useState(false)
  const remove = useMutation({
    mutationFn: (grant: GrantDto) => ds.removeGrant(code, dataset.id, grant.id),
    onSuccess: (list) => {
      setAsking(false)
      client.setQueryData(key, list)
      void changed()
      toast.show(t('data.grant.removed'))
    },
    onError: (error) => {
      setAsking(false)
      toast.show(apiErrorText(t, error), 'error')
    },
  })
  return (
    <Section title={t('data.grant.title')} description={t('data.grant.hint')}>
      <div className="space-y-5">
        {grants.isPending ? (
          <LoadingState rows={2} />
        ) : grants.isError ? (
          <ErrorState error={grants.error} onRetry={() => void grants.refetch()} />
        ) : grants.data.length === 0 ? (
          <EmptyState title={t('data.grant.noneTitle')} description={t('data.grant.none')} />
        ) : (
          <ul className="divide-y divide-line">
            {grants.data.map((grant) => (
              <li
                key={grant.id}
                className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0 space-y-1 text-sm">
                  <p className="flex flex-wrap items-center gap-2 font-semibold">
                    <span className="break-words">{grant.user.display_name}</span>
                    {dataset.is_people && (
                      <Badge
                        tone={grant.level === 'FULL' ? 'brand' : 'info'}
                        icon={LEVEL_ICON[grant.level]}
                        label={t(`data.row.level.${grant.level}`)}
                      />
                    )}
                    {grant.expired && (
                      <Badge tone="muted" icon={Clock} label={t('data.grant.expired')} />
                    )}
                  </p>
                  <p className="text-xs break-all text-ink-muted">{grant.user.email}</p>
                  <p className="break-words">{grant.purpose}</p>
                  <p className="text-xs text-ink-muted">
                    {t('data.grant.until', { date: formatWib(grant.expires_at, locale, false) })}
                    {grant.granted_by &&
                      ` · ${t('data.grant.by', { name: grant.granted_by.display_name })}`}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={t('data.grant.remove', { name: grant.user.display_name })}
                  onClick={() => {
                    setTarget(grant)
                    setAsking(true)
                  }}
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-danger-soft hover:text-danger"
                >
                  <Trash2 aria-hidden="true" className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <GrantForm
          code={code}
          dataset={dataset}
          guarded={guarded}
          onSaved={(list) => {
            client.setQueryData(key, list)
            void changed()
          }}
        />
      </div>
      <ConfirmDialog
        open={asking}
        title={t('data.grant.removeTitle', { name: target?.user.display_name })}
        body={t('data.grant.removeBody')}
        confirmLabel={t('data.grant.removeThis')}
        busy={remove.isPending}
        onConfirm={() => target && remove.mutate(target)}
        onCancel={() => setAsking(false)}
      />
    </Section>
  )
}

function GrantForm({
  code,
  dataset,
  guarded,
  onSaved,
}: {
  code: string
  dataset: DatasetDetail
  guarded: boolean
  onSaved: (grants: GrantDto[]) => void
}) {
  const { t } = useTranslation()
  const ds = useDataSource()
  const toast = useToast()
  const { people, isPending, error } = usePeople(code)
  const [now] = useState(() => Date.now())
  const [first, last] = [wibDay(now), wibDay(now + LONGEST_DAYS * DAY_MS)]
  const empty = {
    user_id: '',
    purpose: '',
    expires_at: wibDay(now + 30 * DAY_MS),
    level: 'MASKED' as RowLevel,
  }
  const [form, setForm] = useState(empty)
  const [tried, setTried] = useState(false)
  const purpose = form.purpose.trim()
  const ok = {
    user: form.user_id !== '',
    purpose: purpose.length >= PURPOSE.min,
    day: form.expires_at >= first && form.expires_at <= last,
  }
  const add = useMutation({
    mutationFn: () => ds.addGrant(code, dataset.id, { ...form, purpose }),
    onSuccess: (list) => {
      setForm(empty)
      setTried(false)
      onSaved(list)
      toast.show(t('data.grant.added'))
    },
  })
  return (
    <form
      noValidate
      className="space-y-4 rounded-xl border border-line bg-canvas/50 p-4"
      onSubmit={(event) => {
        event.preventDefault()
        setTried(true)
        if (ok.user && ok.purpose && ok.day) add.mutate()
      }}
    >
      {guarded && <LeaveGuard dirty={purpose !== '' && !add.isPending} />}
      <h3 className="text-sm font-semibold">{t('data.grant.add')}</h3>
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <SelectField
          label={t('data.grant.person')}
          hint={t('data.grant.personHint')}
          required
          disabled={isPending}
          value={form.user_id}
          error={tried && !ok.user ? t('form.required') : undefined}
          onChange={(event) => setForm({ ...form, user_id: event.target.value })}
          options={[
            { value: '', label: isPending ? t('states.loading') : t('data.relation.pick') },
            ...people.map((person) => ({
              value: person.id,
              label: `${person.name} (${person.email})`,
            })),
          ]}
        />
        <TextField
          label={t('data.grant.expires')}
          hint={t('data.grant.expiresHint')}
          required
          type="date"
          min={first}
          max={last}
          value={form.expires_at}
          error={tried && !ok.day ? t('data.grant.dayInvalid') : undefined}
          onChange={(event) => setForm({ ...form, expires_at: event.target.value })}
        />
        <TextArea
          className="sm:col-span-2"
          label={t('data.grant.purpose')}
          hint={t('data.grant.purposeHint')}
          required
          rows={2}
          maxLength={PURPOSE.max}
          value={form.purpose}
          error={tried && !ok.purpose ? t('form.tooShort', { min: PURPOSE.min }) : undefined}
          onChange={(event) => setForm({ ...form, purpose: event.target.value })}
        />
      </div>
      {dataset.is_people && (
        <ChoiceCards
          legend={t('data.grant.level')}
          value={form.level}
          onChange={(level) => setForm({ ...form, level })}
          choices={ROW_LEVELS.map((level) => ({
            value: level,
            label: t(`data.grant.levelChoice.${level}`),
            hint: t(`data.grant.levelHint.${level}`, {
              min: Math.max(MIN_PEOPLE_CELL, dataset.min_cell_size),
            }),
            icon: LEVEL_ICON[level],
          }))}
        />
      )}
      <FormAlert
        message={add.isError ? apiErrorText(t, add.error) : error ? apiErrorText(t, error) : null}
      />
      <Button type="submit" icon={UserPlus} loading={add.isPending}>
        {t('data.grant.give')}
      </Button>
    </form>
  )
}
