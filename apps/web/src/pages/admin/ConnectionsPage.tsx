import type { ConnectionDto } from '@dashboard/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  CircleCheck,
  CircleDashed,
  CircleX,
  Database,
  EllipsisVertical,
  KeyRound,
  Pencil,
  Plus,
  PlugZap,
  PowerOff,
  Trash2,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Switch } from '../../components/a11y/Switch'
import { Rich } from '../../components/Rich'
import { ConnectionDialog } from '../../components/admin/ConnectionDialog'
import { refreshConnections } from '../../components/admin/refresh'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/Dialog'
import { FormAlert } from '../../components/ui/Form'
import { PageHeader } from '../../components/ui/PageHeader'
import { ActionMenu } from '../../components/ui/Popover'
import { Section } from '../../components/ui/Section'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { useToast } from '../../components/ui/toast-context'
import { useAdminConnections, useWorkspaces } from '../../hooks/queries'
import { useLocale } from '../../i18n/use-locale'
import { apiErrorText, serverText } from '../../lib/api-errors'
import { formatDateTime, formatShortDateTime } from '../../lib/format'
import { ADMIN_HOME } from '../../lib/home'
import { useDataSource } from '../../services/use-data-source'

function ConnectionCard({
  connection,
  spaceName,
}: {
  connection: ConnectionDto
  spaceName: string
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const ds = useDataSource()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [dialog, setDialog] = useState<'edit' | 'off' | 'delete' | null>(null)
  const { name, config, dataset_count: used } = connection
  // A password typed on the website, or the older way: a setting on the server that exists.
  const usable =
    connection.has_password || (connection.secret_name !== null && connection.secret_ready)
  const refresh = () => refreshConnections(queryClient)

  const check = useMutation({
    mutationFn: () => ds.checkConnection(connection.id),
    onSuccess: (result) => {
      if (result.last_check_status === 'OK') toast.show(t('admin.connections.works', { name }))
    },
    onError: (error) => toast.show(apiErrorText(t, error), 'error'),
    onSettled: refresh,
  })
  const turn = useMutation({
    mutationFn: (is_active: boolean) => ds.updateConnection(connection.id, { is_active }),
    onSuccess: (saved) =>
      toast.show(
        t(saved.is_active ? 'admin.connections.turnedOn' : 'admin.connections.turnedOff', { name }),
      ),
    onError: (error) => toast.show(apiErrorText(t, error), 'error'),
    onSettled: () => {
      setDialog(null)
      refresh()
    },
  })
  const remove = useMutation({
    mutationFn: () => ds.deleteConnection(connection.id),
    onSuccess: () => {
      toast.show(t('admin.connections.deleted', { name }))
      setDialog(null)
      refresh()
    },
  })

  const status = !connection.is_active
    ? { tone: 'muted' as const, icon: PowerOff, label: t('admin.connections.state.OFF') }
    : connection.last_check_status === 'OK'
      ? { tone: 'success' as const, icon: CircleCheck, label: t('admin.connections.state.OK') }
      : connection.last_check_status === 'FAILED'
        ? { tone: 'danger' as const, icon: CircleX, label: t('admin.connections.state.FAILED') }
        : { tone: 'neutral' as const, icon: CircleDashed, label: t('admin.connections.state.NEW') }

  return (
    <li className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-4 shadow-xs sm:p-5">
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700"
        >
          <Database className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold break-words">{name}</h2>
          <p className="text-sm break-words text-ink-muted">{spaceName}</p>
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
      <div className="flex flex-wrap gap-2">
        <Badge tone={status.tone} icon={status.icon} label={status.label} />
        {!usable && (
          <Badge tone="warning" icon={KeyRound} label={t('admin.connections.passwordMissing')} />
        )}
        {config?.allow_sql && <Badge tone="info" label={t('nav.sql')} />}
      </div>
      <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
        {config && (
          <>
            <div className="min-w-0">
              <dt className="text-xs text-ink-muted">{t('admin.connections.host')}</dt>
              <dd className="break-all">
                {config.host}:{config.port}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs text-ink-muted">{t('admin.connections.database')}</dt>
              <dd className="break-all">{config.database}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs text-ink-muted">{t('admin.connections.user')}</dt>
              <dd className="break-all">{config.user}</dd>
            </div>
          </>
        )}
        <div className="min-w-0">
          <dt className="text-xs text-ink-muted">{t('admin.connections.password')}</dt>
          <dd className="break-words">
            {connection.has_password ? (
              <>
                {t('admin.connections.passwordState.STORED')}
                {connection.password_set_at && (
                  <>
                    {' · '}
                    <time
                      dateTime={connection.password_set_at}
                      title={formatDateTime(connection.password_set_at, locale)}
                    >
                      {formatShortDateTime(connection.password_set_at, locale)}
                    </time>
                  </>
                )}
              </>
            ) : connection.secret_name ? (
              <>
                {t('admin.connections.passwordState.SERVER')}
                <span className="break-all text-ink-muted"> · {connection.secret_name}</span>
              </>
            ) : (
              t('admin.connections.passwordState.NONE')
            )}
          </dd>
        </div>
      </dl>
      <div className="space-y-1 text-sm text-ink-muted">
        <p>{t('admin.connections.usedBy', { count: used })}</p>
        {connection.is_active && connection.last_checked_at && connection.last_check_status && (
          <p>
            {t('admin.connections.checkedAt')}{' '}
            <time
              dateTime={connection.last_checked_at}
              title={formatDateTime(connection.last_checked_at, locale)}
            >
              {formatShortDateTime(connection.last_checked_at, locale)}
            </time>
          </p>
        )}
        {connection.is_active && connection.last_check_status === 'FAILED' && (
          <p className="font-medium break-words text-danger">
            {serverText(t, connection.last_check_message) ?? t('admin.connections.unknownReason')}
          </p>
        )}
        {!usable && <p className="text-ink">{t('admin.connections.passwordMissingHint')}</p>}
      </div>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
        <Switch
          compact
          checked={connection.is_active}
          disabled={turn.isPending}
          label={
            <>
              {t('admin.connections.active')}
              <span className="sr-only">: {name}</span>
            </>
          }
          onChange={(on) => (on ? turn.mutate(true) : setDialog('off'))}
        />
        <Button
          variant="secondary"
          icon={PlugZap}
          loading={check.isPending}
          disabled={!connection.is_active}
          onClick={() => check.mutate()}
        >
          {check.isPending ? t('admin.connections.checking') : t('admin.connections.check')}
        </Button>
      </div>

      {dialog === 'edit' && (
        <ConnectionDialog connection={connection} onClose={() => setDialog(null)} />
      )}
      <ConfirmDialog
        open={dialog === 'off'}
        title={t('admin.connections.offTitle', { name })}
        body={t('admin.connections.offBody', { count: used })}
        confirmLabel={t('admin.connections.off')}
        busy={turn.isPending}
        onConfirm={() => turn.mutate(false)}
        onCancel={() => setDialog(null)}
      />
      <ConfirmDialog
        open={dialog === 'delete'}
        title={t('admin.connections.deleteTitle', { name })}
        body={
          used > 0
            ? t('admin.connections.stillUsed', { count: used })
            : t('admin.connections.deleteBody')
        }
        confirmLabel={t('actions.delete')}
        confirmDisabled={used > 0}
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

/** How a database is connected, in order: an account first, then the form. */
function Steps() {
  const { t } = useTranslation()
  const steps = t('admin.connections.steps', { returnObjects: true })
  return (
    <Section title={t('admin.connections.stepsTitle')}>
      <ol className="space-y-3 text-sm">
        {steps.map((step, index) => (
          <li key={step} className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-700"
            >
              {index + 1}
            </span>
            <span className="min-w-0 pt-1">
              <Rich text={step} />
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-4 text-sm text-ink-muted">{t('admin.connections.kindsNote')}</p>
    </Section>
  )
}

/** "Koneksi Data": the databases from which datasets are refreshed. */
export function ConnectionsPage() {
  const { t } = useTranslation()
  const connections = useAdminConnections()
  const spaces = useWorkspaces()
  const [creating, setCreating] = useState(false)
  const rows = connections.data ?? []
  const nameOf = (id: string | null) =>
    id === null
      ? t('nav.allSpaces')
      : (spaces.data?.find((space) => space.id === id)?.name ?? t('nav.space'))
  const create = (
    <Button icon={Plus} onClick={() => setCreating(true)}>
      {t('admin.connections.create')}
    </Button>
  )
  return (
    <>
      <PageHeader
        title={t('nav.connections')}
        subtitle={t('admin.connections.subtitle')}
        crumbs={[{ label: t('nav.adminSection'), to: ADMIN_HOME }, { label: t('nav.connections') }]}
        actions={rows.length > 0 ? create : undefined}
      />
      <div className="space-y-6">
        {connections.isPending ? (
          <LoadingState rows={4} />
        ) : connections.isError ? (
          <ErrorState error={connections.error} onRetry={() => void connections.refetch()} />
        ) : rows.length === 0 ? (
          <EmptyState
            title={t('admin.connections.emptyTitle')}
            description={t('admin.connections.empty')}
            action={create}
          />
        ) : (
          <ul aria-label={t('nav.connections')} className="grid gap-4 lg:grid-cols-2">
            {rows.map((connection) => (
              <ConnectionCard
                key={connection.id}
                connection={connection}
                spaceName={nameOf(connection.workspace_id)}
              />
            ))}
          </ul>
        )}
        <Steps />
      </div>
      {creating && <ConnectionDialog connection={null} onClose={() => setCreating(false)} />}
    </>
  )
}
