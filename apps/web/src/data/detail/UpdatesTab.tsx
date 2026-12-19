import {
  formatDay,
  formatWib,
  NO_VALUE,
  type DatasetDetail,
  type SnapshotDto,
} from '@dashboard/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDownRight, ArrowUpRight, Check, Hand, RotateCcw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/Dialog'
import { Section } from '../../components/ui/Section'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { useToast } from '../../components/ui/toast-context'
import { useLocale } from '../../i18n/use-locale'
import { apiErrorText, serverText } from '../../lib/api-errors'
import { formatBytes, formatNumber, formatPercent } from '../../lib/format'
import { useDataSource } from '../../services/use-data-source'
import { SnapshotBadge } from '../badges'
import { useDataChanged } from '../use-data-changed'
import { RefreshBox, ReplaceFileBox } from './UpdateBox'

type Decision = { snapshot: SnapshotDto; how: 'use' | 'discard' }

/** New figures, and every copy that was made before. */
export function UpdatesTab({ code, dataset }: { code: string; dataset: DatasetDetail }) {
  const { t } = useTranslation()
  const ds = useDataSource()
  const toast = useToast()
  const client = useQueryClient()
  const changed = useDataChanged()
  // The newest copy is part of the key: the list follows while new figures are being read.
  const latest = `${dataset.latest?.id}-${dataset.latest?.status_code}`
  const snapshots = useQuery({
    queryKey: ['snapshots', code, dataset.id, latest],
    queryFn: () => ds.listSnapshots(code, dataset.id),
    placeholderData: (before) => before,
  })
  const [choice, setChoice] = useState<Decision | null>(null)
  const [asking, setAsking] = useState(false)
  const ask = (snapshot: SnapshotDto, how: Decision['how']) => {
    setChoice({ snapshot, how })
    setAsking(true)
  }
  const decide = useMutation({
    mutationFn: ({ snapshot, how }: Decision) =>
      ds.decideSnapshot(code, dataset.id, snapshot.id, how),
    onSuccess: (list, { how }) => {
      setAsking(false)
      client.setQueryData(['snapshots', code, dataset.id, latest], list)
      void changed()
      toast.show(how === 'use' ? t('data.update.used') : t('data.update.discarded'))
    },
    onError: (error) => {
      setAsking(false)
      toast.show(apiErrorText(t, error), 'error')
    },
  })
  const list = snapshots.data ?? []
  const at = list.findIndex((snapshot) => snapshot.is_current)
  const current = list[at] ?? null
  // Newest first: what was held before the current copy has been overtaken.
  const held = (at < 0 ? list : list.slice(0, at)).filter((s) => s.status_code === 'HELD')

  return (
    <div className="space-y-5">
      {held.map((snapshot) => (
        <HeldCard
          key={snapshot.id}
          snapshot={snapshot}
          current={current}
          onUse={() => ask(snapshot, 'use')}
          onDiscard={() => ask(snapshot, 'discard')}
        />
      ))}
      {dataset.source_kind === 'FILE' ? (
        <ReplaceFileBox code={code} dataset={dataset} />
      ) : (
        <RefreshBox code={code} dataset={dataset} />
      )}
      <Section title={t('data.update.history')} description={t('data.update.historyHint')}>
        {snapshots.isPending ? (
          <LoadingState rows={4} />
        ) : snapshots.isError ? (
          <ErrorState error={snapshots.error} onRetry={() => void snapshots.refetch()} />
        ) : list.length === 0 ? (
          <EmptyState description={t('data.update.none')} />
        ) : (
          <ul className="divide-y divide-line">
            {list.map((snapshot) => (
              <SnapshotRow
                key={snapshot.id}
                snapshot={snapshot}
                reusable={!snapshot.is_current && !held.includes(snapshot)}
                onUse={() => ask(snapshot, 'use')}
              />
            ))}
          </ul>
        )}
      </Section>
      <ConfirmDialog
        open={asking}
        title={
          choice?.how === 'discard' ? t('data.update.discardTitle') : t('data.update.useTitle')
        }
        body={choice?.how === 'discard' ? t('data.update.discardBody') : t('data.update.useBody')}
        confirmLabel={
          choice?.how === 'discard' ? t('actions.removeThis') : t('data.update.useThis')
        }
        tone={choice?.how === 'discard' ? 'danger' : 'primary'}
        busy={decide.isPending}
        onConfirm={() => choice && decide.mutate(choice)}
        onCancel={() => setAsking(false)}
      />
    </div>
  )
}

/** Figures that were put aside because far fewer rows arrived than before. */
function HeldCard({
  snapshot,
  current,
  onUse,
  onDiscard,
}: {
  snapshot: SnapshotDto
  current: SnapshotDto | null
  onUse: () => void
  onDiscard: () => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const rows = (value: number | null | undefined) =>
    value === null || value === undefined ? NO_VALUE : formatNumber(value, locale)
  return (
    <section className="rounded-xl border border-warning/40 bg-warning-soft p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <Hand aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-warning" />
        <div className="min-w-0 flex-1 space-y-2 text-sm text-ink">
          <h2 className="text-base font-semibold">{t('data.update.heldTitle')}</h2>
          <p>
            {t('data.update.heldBody', {
              percent: formatPercent(Math.abs(snapshot.row_change_percent ?? 0), locale),
              before: rows(current?.row_count),
              after: rows(snapshot.row_count),
            })}
          </p>
          <p className="text-ink-muted">{t('data.update.heldMeanwhile')}</p>
          <div className="flex flex-col gap-2 pt-2 sm:flex-row">
            <Button icon={Check} onClick={onUse}>
              {t('data.update.useThis')}
            </Button>
            <Button variant="secondary" icon={Trash2} onClick={onDiscard}>
              {t('actions.removeThis')}
            </Button>
          </div>
        </div>
      </div>
    </section>
  )
}

function SnapshotRow({
  snapshot,
  reusable,
  onUse,
}: {
  snapshot: SnapshotDto
  reusable: boolean
  onUse: () => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const change = snapshot.row_change_percent
  const Arrow = (change ?? 0) < 0 ? ArrowDownRight : ArrowUpRight
  const facts = [
    snapshot.row_count !== null &&
      t('data.rows', {
        count: snapshot.row_count,
        rows: formatNumber(snapshot.row_count, locale),
      }),
    snapshot.data_as_of && t('data.asOf', { date: formatDay(snapshot.data_as_of, locale) }),
    snapshot.file_bytes && formatBytes(snapshot.file_bytes, locale),
  ].filter(Boolean)
  return (
    <li className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 space-y-1.5">
        <p className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold tabular-nums">
            {formatWib(snapshot.started_at, locale)}
          </span>
          <SnapshotBadge value={snapshot.status_code} />
          {snapshot.is_current && (
            <Badge tone="brand" icon={Check} label={t('data.update.inUse')} />
          )}
        </p>
        <p className="text-xs text-ink-muted">
          {snapshot.started_by
            ? t(`data.trigger.${snapshot.trigger_code}By`, {
                name: snapshot.started_by.display_name,
              })
            : t(`data.trigger.${snapshot.trigger_code}`)}
          {snapshot.approved_by &&
            ` · ${t('data.update.approvedBy', { name: snapshot.approved_by.display_name })}`}
        </p>
        {facts.length > 0 && (
          <p className="flex flex-wrap items-center gap-x-2 text-sm tabular-nums">
            {facts.join(' · ')}
            {change !== null && change !== 0 && (
              <span className="inline-flex items-center gap-0.5 text-ink-muted">
                <Arrow aria-hidden="true" className="size-4" />
                {change < 0
                  ? t('data.update.fewer', { percent: formatPercent(-change, locale) })
                  : t('data.update.moreRows', { percent: formatPercent(change, locale) })}
              </span>
            )}
          </p>
        )}
        {snapshot.error_message && (
          <p className="text-sm break-words text-danger">
            {serverText(t, snapshot.error_message) ?? t('errors.INTERNAL_ERROR')}
          </p>
        )}
      </div>
      {reusable && ['READY', 'HELD'].includes(snapshot.status_code) && (
        <Button variant="secondary" icon={RotateCcw} onClick={onUse} className="self-start">
          {t('data.update.useAgain')}
        </Button>
      )}
    </li>
  )
}
