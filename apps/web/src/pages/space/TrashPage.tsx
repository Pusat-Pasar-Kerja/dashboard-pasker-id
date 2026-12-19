import { formatWib, type TrashItem } from '@dashboard/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  BookOpenText,
  ChartColumn,
  LayoutDashboard,
  RotateCcw,
  Table2,
  Trash2,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/Dialog'
import { PageHeader } from '../../components/ui/PageHeader'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { useToast } from '../../components/ui/toast-context'
import { SpacePage, type Space } from '../../data/SpacePage'
import { daysLeft } from '../../data/space/days'
import { useDataChanged } from '../../data/use-data-changed'
import { useLocale } from '../../i18n/use-locale'
import { apiErrorText } from '../../lib/api-errors'
import { spacePath } from '../../lib/home'
import { useDataSource } from '../../services/use-data-source'

const ICON: Record<TrashItem['kind'], LucideIcon> = {
  DASHBOARD: LayoutDashboard,
  WORKSHEET: ChartColumn,
  STORY: BookOpenText,
  DATASET: Table2,
}
/** From here on the days left are worth a warning. */
const SOON = 7

export function TrashPage() {
  const { t } = useTranslation()
  return (
    <SpacePage editor>
      {(space) => (
        <>
          <PageHeader
            title={t('nav.trash')}
            subtitle={t('data.trash.intro')}
            crumbs={[{ label: space.name, to: spacePath(space.code) }, { label: t('nav.trash') }]}
          />
          <Trash space={space} />
        </>
      )}
    </SpacePage>
  )
}

function Trash({ space }: { space: Space }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { code, isAdmin } = space
  const ds = useDataSource()
  const toast = useToast()
  const client = useQueryClient()
  const changed = useDataChanged()
  const [now] = useState(() => Date.now())
  const [target, setTarget] = useState<TrashItem | null>(null)
  const [asking, setAsking] = useState(false)
  const key = ['trash', code]
  const trash = useQuery({ queryKey: key, queryFn: () => ds.listTrash(code) })
  const restore = useMutation({
    mutationFn: (item: TrashItem) => ds.restoreTrash(code, item.kind, item.id),
    onSuccess: (list, item) => {
      client.setQueryData(key, list)
      void changed()
      toast.show(t('data.trash.restored', { name: item.title }))
    },
    onError: (error) => toast.show(apiErrorText(t, error), 'error'),
  })
  const purge = useMutation({
    mutationFn: (item: TrashItem) => ds.purgeTrash(code, item.kind, item.id),
    onSuccess: (list, item) => {
      setAsking(false)
      client.setQueryData(key, list)
      void changed()
      toast.show(t('data.trash.purged', { name: item.title }))
    },
    onError: (error) => {
      setAsking(false)
      toast.show(apiErrorText(t, error), 'error')
    },
  })
  const kindName = (kind: TrashItem['kind']) =>
    kind === 'DATASET' ? t('nav.data') : t(`board.kind.${kind}`)

  if (trash.isPending) return <LoadingState rows={5} />
  if (trash.isError) return <ErrorState error={trash.error} onRetry={() => void trash.refetch()} />
  if (trash.data.length === 0) {
    return (
      <div className="rounded-xl border border-line bg-surface">
        <EmptyState title={t('data.trash.noneTitle')} description={t('data.trash.none')} />
      </div>
    )
  }
  return (
    <>
      <ul className="space-y-3">
        {trash.data.map((item) => {
          const Icon = ICON[item.kind]
          const days = daysLeft(item.purge_at, now)
          return (
            <li
              key={`${item.kind}-${item.id}`}
              className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 shadow-xs md:flex-row md:items-center md:justify-between"
            >
              <div className="flex min-w-0 items-start gap-3">
                <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg bg-neutral-soft text-neutral">
                  <Icon aria-hidden="true" className="size-5" />
                </span>
                <div className="min-w-0">
                  <p className="font-semibold break-words">{item.title}</p>
                  <p className="mt-0.5 text-sm text-ink-muted">
                    {kindName(item.kind)} ·{' '}
                    {t('data.trash.deletedAt', { time: formatWib(item.deleted_at, locale) })}
                  </p>
                  <div className="mt-1.5">
                    <Badge
                      tone={days <= SOON ? 'warning' : 'muted'}
                      label={
                        days > 0 ? t('data.trash.days', { count: days }) : t('data.trash.today')
                      }
                    />
                  </div>
                </div>
              </div>
              <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
                <Button
                  variant="secondary"
                  icon={RotateCcw}
                  aria-label={t('data.trash.restore', { name: item.title })}
                  loading={restore.isPending && restore.variables === item}
                  disabled={restore.isPending}
                  onClick={() => restore.mutate(item)}
                >
                  {t('actions.restore')}
                </Button>
                {isAdmin && (
                  <Button
                    variant="ghost"
                    icon={Trash2}
                    className="text-danger"
                    aria-label={t('data.trash.purge', { name: item.title })}
                    onClick={() => {
                      setTarget(item)
                      setAsking(true)
                    }}
                  >
                    {t('data.trash.purgeThis')}
                  </Button>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      <ConfirmDialog
        open={asking}
        title={t('data.trash.purgeTitle', { name: target?.title })}
        body={target?.kind === 'DATASET' ? t('data.trash.purgeDataset') : t('data.trash.purgeBody')}
        confirmLabel={t('data.trash.purgeThis')}
        busy={purge.isPending}
        onConfirm={() => target && purge.mutate(target)}
        onCancel={() => setAsking(false)}
      />
    </>
  )
}
