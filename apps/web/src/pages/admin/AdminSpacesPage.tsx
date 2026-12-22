import type { WorkspaceDto } from '@dashboard/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Archive,
  ArchiveRestore,
  ArrowRight,
  EllipsisVertical,
  FolderKanban,
  Pencil,
  Plus,
  Trash2,
  Users,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { refreshSpaces } from '../../components/admin/refresh'
import { stateOf } from '../../components/admin/share-form'
import { SpaceDialog } from '../../components/admin/SpaceDialog'
import { Badge } from '../../components/ui/Badge'
import { Button, ButtonLink } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/Dialog'
import { FormAlert } from '../../components/ui/Form'
import { PageHeader } from '../../components/ui/PageHeader'
import { PASTEL_CHIP, pastelFor } from '../../components/ui/pastel'
import { ActionMenu } from '../../components/ui/Popover'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { useToast } from '../../components/ui/toast-context'
import { useShares, useWorkspaces } from '../../hooks/queries'
import { inLocale, useLocale } from '../../i18n/use-locale'
import { apiErrorText } from '../../lib/api-errors'
import { formatNumber } from '../../lib/format'
import { ADMIN_HOME, spacePath } from '../../lib/home'
import { useDataSource } from '../../services/use-data-source'

const COUNTS = [
  ['worksheets', 'nav.worksheets'],
  ['dashboards', 'nav.dashboards'],
  ['stories', 'nav.stories'],
  ['datasets', 'nav.data'],
  ['members', 'nav.members'],
] as const

function SpaceCard({ space, live }: { space: WorkspaceDto; live: number }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const ds = useDataSource()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [dialog, setDialog] = useState<'edit' | 'archive' | 'delete' | null>(null)
  const name = inLocale(locale, space.name, space.name_en)

  const archive = useMutation({
    mutationFn: (is_archived: boolean) => ds.updateWorkspace(space.id, { is_archived }),
    onSuccess: (saved) => {
      refreshSpaces(queryClient)
      toast.show(t(saved.is_archived ? 'admin.spaces.archived' : 'admin.spaces.restored', { name }))
    },
    onError: (error) => toast.show(apiErrorText(t, error), 'error'),
    onSettled: () => setDialog(null),
  })
  const remove = useMutation({
    mutationFn: () => ds.deleteWorkspace(space.id),
    onSuccess: () => {
      refreshSpaces(queryClient)
      toast.show(t('admin.spaces.deleted', { name }))
      setDialog(null)
    },
  })
  const { dashboards, worksheets, stories, datasets } = space.counts
  const filled = dashboards + worksheets + stories + datasets > 0

  return (
    <li className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-4 shadow-xs sm:p-5">
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className={`inline-flex size-11 shrink-0 items-center justify-center rounded-xl ${PASTEL_CHIP[pastelFor(space.workspace_code)]}`}
        >
          <FolderKanban className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold break-words">{name}</h2>
          <p className="text-sm break-all text-ink-muted">{space.workspace_code}</p>
        </div>
        <ActionMenu
          label={t('admin.actionsFor', { name })}
          trigger={(props) => (
            <button
              type="button"
              {...props}
              className="-mt-1 -mr-1 inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-neutral-soft"
            >
              <EllipsisVertical aria-hidden="true" className="size-5" />
              <span className="sr-only">{t('admin.actionsFor', { name })}</span>
            </button>
          )}
          actions={[
            { label: t('actions.edit'), icon: Pencil, onSelect: () => setDialog('edit') },
            space.is_archived
              ? {
                  label: t('admin.spaces.unarchive'),
                  icon: ArchiveRestore,
                  onSelect: () => archive.mutate(false),
                }
              : {
                  label: t('actions.archive'),
                  icon: Archive,
                  onSelect: () => setDialog('archive'),
                },
            {
              label: t('actions.delete'),
              icon: Trash2,
              onSelect: () => setDialog('delete'),
              danger: true,
              separated: true,
            },
          ]}
        />
      </div>
      {space.is_archived && (
        <div>
          <Badge tone="warning" icon={Archive} label={t('admin.spaces.isArchived')} />
        </div>
      )}
      {space.description && (
        <p className="text-sm break-words whitespace-pre-line text-ink-muted">
          {space.description}
        </p>
      )}
      <dl className="grid grid-cols-5 gap-x-1 text-center">
        {COUNTS.map(([key, label]) => (
          <div key={key} className="flex flex-col-reverse">
            <dt className="text-[0.6875rem] text-ink-muted sm:text-xs">{t(label)}</dt>
            <dd className="text-lg font-bold text-brand-800 tabular-nums">
              {formatNumber(space.counts[key], locale)}
            </dd>
          </div>
        ))}
      </dl>
      <div className="mt-auto flex flex-wrap gap-2 border-t border-line pt-4">
        <ButtonLink to={spacePath(space.workspace_code)} variant="secondary" icon={ArrowRight}>
          {t('actions.open')}
        </ButtonLink>
        <ButtonLink to={spacePath(space.workspace_code, 'anggota')} variant="ghost" icon={Users}>
          {t('nav.members')}
        </ButtonLink>
      </div>

      {dialog === 'edit' && <SpaceDialog space={space} onClose={() => setDialog(null)} />}
      <ConfirmDialog
        open={dialog === 'archive'}
        title={t('admin.spaces.archiveTitle', { name })}
        body={
          <>
            {t('admin.spaces.archiveBody')}
            {live > 0 && (
              <span className="mt-2 block font-semibold text-ink">
                {t('admin.spaces.archiveLive', { count: live })}
              </span>
            )}
          </>
        }
        confirmLabel={t('actions.archive')}
        busy={archive.isPending}
        onConfirm={() => archive.mutate(true)}
        onCancel={() => setDialog(null)}
      />
      <ConfirmDialog
        open={dialog === 'delete'}
        title={t('admin.spaces.deleteTitle', { name })}
        body={
          filled ? (
            t('admin.spaces.notEmpty', {
              dashboards: formatNumber(dashboards, locale),
              worksheets: formatNumber(worksheets, locale),
              stories: formatNumber(stories, locale),
              datasets: formatNumber(datasets, locale),
            })
          ) : (
            <>
              {t('admin.spaces.deleteBody')}{' '}
              <span className="font-semibold text-ink">{t('removal.irreversible')}</span>
            </>
          )
        }
        confirmLabel={t('actions.delete')}
        confirmDisabled={filled}
        busy={remove.isPending}
        onConfirm={() => remove.mutate()}
        onCancel={() => {
          remove.reset()
          setDialog(null)
        }}
      >
        <div className="mt-3">
          <FormAlert message={remove.isError ? apiErrorText(t, remove.error) : null} />
        </div>
      </ConfirmDialog>
    </li>
  )
}

/** "Ruang Kerja" for administrators: make, rename, archive and delete workspaces. */
export function AdminSpacesPage() {
  const { t } = useTranslation()
  const spaces = useWorkspaces()
  const shares = useShares()
  const [creating, setCreating] = useState(false)
  const liveIn = (code: string) =>
    (shares.data ?? []).filter((share) => share.workspace_code === code && stateOf(share) === 'ON')
      .length
  // Archived ones last: they are kept, not worked in.
  const rows = [...(spaces.data ?? [])].sort(
    (a, b) => Number(a.is_archived) - Number(b.is_archived),
  )
  const create = (
    <Button icon={Plus} onClick={() => setCreating(true)}>
      {t('admin.spaces.create')}
    </Button>
  )
  return (
    <>
      <PageHeader
        title={t('nav.spaces')}
        subtitle={t('admin.spaces.subtitle')}
        crumbs={[{ label: t('nav.adminSection'), to: ADMIN_HOME }, { label: t('nav.spaces') }]}
        actions={rows.length > 0 ? create : undefined}
      />
      {spaces.isPending ? (
        <LoadingState rows={5} />
      ) : spaces.isError ? (
        <ErrorState error={spaces.error} onRetry={() => void spaces.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState
          title={t('admin.spaces.emptyTitle')}
          description={t('admin.spaces.empty')}
          action={create}
        />
      ) : (
        <ul aria-label={t('nav.spaces')} className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
          {rows.map((space) => (
            <SpaceCard key={space.id} space={space} live={liveIn(space.workspace_code)} />
          ))}
        </ul>
      )}
      <p className="mt-6 text-sm text-ink-muted">
        {t('admin.spaces.membersNote')}{' '}
        <Link to="/admin/users" className="font-semibold text-brand-700 hover:underline">
          {t('nav.users')}
        </Link>
      </p>
      {creating && <SpaceDialog space={null} onClose={() => setCreating(false)} />}
    </>
  )
}
