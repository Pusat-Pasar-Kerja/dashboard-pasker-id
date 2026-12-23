import type { AdminUserDto, CurrentUser } from '@dashboard/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Ban,
  CircleCheck,
  Clock,
  EllipsisVertical,
  KeyRound,
  Link2,
  LockKeyhole,
  Pencil,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserPlus,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { AccountCreateDialog } from '../../components/admin/AccountCreateDialog'
import { AccountDeleteDialog } from '../../components/admin/AccountDeleteDialog'
import { AccountEditDialog } from '../../components/admin/AccountEditDialog'
import { ResetLinkDialog } from '../../components/recovery/ResetLinkDialog'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { ChipFilter } from '../../components/ui/ChipFilter'
import { ConfirmDialog } from '../../components/ui/Dialog'
import { FilterBar, SearchField } from '../../components/ui/Filters'
import { PageHeader } from '../../components/ui/PageHeader'
import { Pagination } from '../../components/ui/Pagination'
import { PASTEL_CHIP, pastelFor } from '../../components/ui/pastel'
import { ActionMenu, type MenuAction } from '../../components/ui/Popover'
import { Section } from '../../components/ui/Section'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { useToast } from '../../components/ui/toast-context'
import { useAdminUsers, useCurrentUser } from '../../hooks/queries'
import { useLocale } from '../../i18n/use-locale'
import { apiErrorText } from '../../lib/api-errors'
import { formatDateTime, formatShortDateTime } from '../../lib/format'
import { ADMIN_HOME, spacePath } from '../../lib/home'
import { useDataSource } from '../../services/use-data-source'

const PAGE_SIZE = 25
type Show = '' | 'admin' | 'inactive'

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => [...word][0])
    .join('')
    .toUpperCase()

function AccountRow({ account, me }: { account: AdminUserDto; me: CurrentUser }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const ds = useDataSource()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [dialog, setDialog] = useState<'edit' | 'link' | 'off' | 'delete' | 'twoFactor' | null>(
    null,
  )
  const close = () => setDialog(null)

  const resetTwoFactor = useMutation({
    mutationFn: () => ds.resetUserTwoFactor(account.id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] })
      toast.show(t('twoFactor.admin.resetDone', { name: account.display_name }))
    },
    onError: (error) => toast.show(apiErrorText(t, error), 'error'),
    onSettled: close,
  })

  const setActive = useMutation({
    mutationFn: (is_active: boolean) => ds.updateUser(account.id, { is_active }),
    onSuccess: (saved) => {
      for (const key of ['admin-users', 'reset-links', 'recovery-requests']) {
        void queryClient.invalidateQueries({ queryKey: [key] })
      }
      toast.show(t('pages.adminUsers.updated', { name: saved.display_name }))
    },
    onError: (error) => toast.show(apiErrorText(t, error), 'error'),
    onSettled: close,
  })

  const own = account.id === me.id
  // Accounts of administrators are handled by the Admin Utama only.
  const allowed = me.is_super_admin || account.system_role === null
  const fixed = own || account.is_permanent
  const actions: MenuAction[] = [
    // The owner's verification is reset on the server only, one's own from the profile.
    ...(account.two_factor
      ? [
          {
            label: t('twoFactor.admin.reset'),
            icon: ShieldOff,
            onSelect: () => setDialog('twoFactor'),
            disabled: fixed,
            note: account.is_permanent
              ? t('twoFactor.admin.ownerNote')
              : own
                ? t('twoFactor.admin.ownNote')
                : undefined,
          },
        ]
      : []),
    ...(account.is_active && !fixed
      ? [
          {
            label: t('pages.adminUsers.resetLink'),
            icon: Link2,
            onSelect: () => setDialog('link'),
          },
        ]
      : []),
    ...(fixed
      ? []
      : [
          account.is_active
            ? {
                label: t('pages.adminUsers.deactivate'),
                icon: Ban,
                onSelect: () => setDialog('off'),
              }
            : {
                label: t('pages.adminUsers.activate'),
                icon: CircleCheck,
                onSelect: () => setActive.mutate(true),
              },
          {
            label: t('removal.account.delete'),
            icon: Trash2,
            onSelect: () => setDialog('delete'),
            danger: true,
            separated: true,
          },
        ]),
  ]

  return (
    <li className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-start">
      <span
        aria-hidden="true"
        className={`hidden size-11 shrink-0 items-center justify-center rounded-full text-sm font-bold sm:inline-flex ${PASTEL_CHIP[pastelFor(account.id)]}`}
      >
        {initials(account.display_name)}
      </span>
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h2 className="text-sm font-semibold break-words">{account.display_name}</h2>
          {account.system_role && (
            <Badge
              tone="brand"
              icon={ShieldCheck}
              label={t(`codes.systemRole.${account.system_role}`)}
            />
          )}
          {account.is_permanent && (
            <Badge tone="info" icon={LockKeyhole} label={t('pages.adminUsers.permanent')} />
          )}
          {!account.is_active && (
            <Badge tone="muted" icon={Ban} label={t('pages.adminUsers.inactive')} />
          )}
          {account.is_active && !account.has_password && (
            <Badge tone="warning" icon={Clock} label={t('pages.adminUsers.notActivated')} />
          )}
          {account.reset_link && (
            <Badge tone="info" icon={KeyRound} label={t('recovery.admin.activeLink')} />
          )}
        </div>
        <p className="text-sm break-all text-ink-muted">{account.email}</p>
        {account.workspaces.length > 0 ? (
          <ul
            aria-label={t('pages.adminUsers.spaces')}
            className="flex flex-wrap gap-x-3 gap-y-1 text-sm"
          >
            {account.workspaces.map((space) => (
              <li key={space.workspace_code}>
                <Link
                  to={spacePath(space.workspace_code, 'anggota')}
                  className="tap-area font-medium text-brand-700 hover:underline"
                >
                  {space.workspace_code}
                </Link>{' '}
                <span className="text-ink-muted">({t(`codes.role.${space.role_code}`)})</span>
              </li>
            ))}
          </ul>
        ) : (
          account.system_role === null && (
            <p className="text-sm text-ink-muted">{t('pages.adminUsers.noSpaces')}</p>
          )
        )}
        <p className="text-xs text-ink-muted">
          {account.last_seen_at ? (
            <>
              {t('pages.adminUsers.lastSeen')}:{' '}
              <time
                dateTime={account.last_seen_at}
                title={formatDateTime(account.last_seen_at, locale)}
              >
                {formatShortDateTime(account.last_seen_at, locale)}
              </time>
            </>
          ) : (
            t('pages.adminUsers.never')
          )}
          {' · '}
          {t('twoFactor.admin.status')}:{' '}
          {account.two_factor ? (
            <span
              title={t('twoFactor.sinceNote', {
                date: formatDateTime(account.two_factor.enabled_at, locale),
              })}
            >
              {t('twoFactor.admin.on')}
            </span>
          ) : (
            t('twoFactor.admin.off')
          )}
        </p>
      </div>
      {allowed ? (
        <div className="flex shrink-0 items-center gap-2">
          <Button
            variant="secondary"
            icon={Pencil}
            aria-label={t('removal.account.editTitle', { name: account.display_name })}
            onClick={() => setDialog('edit')}
          >
            {t('removal.account.edit')}
          </Button>
          {actions.length > 0 && (
            <ActionMenu
              label={t('admin.actionsFor', { name: account.display_name })}
              actions={actions}
              trigger={(props) => (
                <button
                  type="button"
                  {...props}
                  className="inline-flex size-11 items-center justify-center rounded-lg border border-line-strong bg-surface text-ink hover:bg-neutral-soft"
                >
                  <EllipsisVertical aria-hidden="true" className="size-4" />
                  <span className="sr-only">
                    {t('admin.actionsFor', { name: account.display_name })}
                  </span>
                </button>
              )}
            />
          )}
        </div>
      ) : (
        <p className="text-xs text-ink-muted sm:max-w-44 sm:text-right">
          {t('admin.accounts.leadOnly')}
        </p>
      )}

      {dialog === 'edit' && (
        <AccountEditDialog
          account={account}
          canGrant={me.is_super_admin && !fixed}
          onClose={close}
        />
      )}
      <ResetLinkDialog
        open={dialog === 'link'}
        user={account}
        activeLink={account.reset_link}
        onClose={close}
      />
      <ConfirmDialog
        open={dialog === 'off'}
        title={t('pages.adminUsers.deactivateTitle', { name: account.display_name })}
        body={t('pages.adminUsers.deactivateBody')}
        confirmLabel={t('pages.adminUsers.deactivate')}
        busy={setActive.isPending}
        onConfirm={() => setActive.mutate(false)}
        onCancel={close}
      />
      <AccountDeleteDialog account={account} open={dialog === 'delete'} onClose={close} />
      <ConfirmDialog
        open={dialog === 'twoFactor'}
        title={t('twoFactor.admin.resetTitle', { name: account.display_name })}
        body={t('twoFactor.admin.resetBody')}
        confirmLabel={t('twoFactor.admin.reset')}
        busy={resetTwoFactor.isPending}
        onConfirm={() => resetTwoFactor.mutate()}
        onCancel={close}
      />
    </li>
  )
}

/** Every account: who it is, where it works, and everything an administrator can do with it. */
export function AdminUsersPage() {
  const { t } = useTranslation()
  const me = useCurrentUser()
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const show = (params.get('tampil') ?? '') as Show
  const users = useAdminUsers(q)
  const [page, setPage] = useState(1)
  const [creating, setCreating] = useState(false)

  const set = (key: string, value: string) => {
    setPage(1)
    setParams(
      (before) => {
        const next = new URLSearchParams(before)
        if (value) next.set(key, value)
        else next.delete(key)
        return next
      },
      { replace: true },
    )
  }
  const all = users.data ?? []
  const admins = all.filter((account) => account.system_role !== null)
  const inactive = all.filter((account) => !account.is_active)
  const rows = show === 'admin' ? admins : show === 'inactive' ? inactive : all
  // The last page may be gone after an account was deleted.
  const at = Math.min(page, Math.max(1, Math.ceil(rows.length / PAGE_SIZE)))
  const shown = rows.slice((at - 1) * PAGE_SIZE, at * PAGE_SIZE)
  const filtered = Boolean(q || show)

  return (
    <>
      <PageHeader
        title={t('pages.adminUsers.title')}
        subtitle={t('pages.adminUsers.subtitle')}
        crumbs={[
          { label: t('nav.adminSection'), to: ADMIN_HOME },
          { label: t('pages.adminUsers.title') },
        ]}
        actions={
          <Button icon={UserPlus} onClick={() => setCreating(true)}>
            {t('pages.adminUsers.create')}
          </Button>
        }
      />
      <FilterBar onReset={filtered ? () => setParams({}, { replace: true }) : undefined}>
        <SearchField
          label={t('filters.keyword')}
          placeholder={t('pages.adminUsers.search')}
          value={q}
          onSearch={(value) => set('q', value)}
        />
      </FilterBar>
      <div className="mb-4">
        <ChipFilter
          label={t('filters.status')}
          value={show}
          onChange={(value) => set('tampil', value)}
          options={[
            { value: 'admin', label: t('codes.systemRole.ADMIN'), count: admins.length },
            { value: 'inactive', label: t('pages.adminUsers.inactive'), count: inactive.length },
          ]}
        />
      </div>
      <Section>
        {users.isPending || !me.data ? (
          <LoadingState rows={6} />
        ) : users.isError ? (
          <ErrorState error={users.error} onRetry={() => void users.refetch()} />
        ) : rows.length === 0 ? (
          <EmptyState filtered description={t('pages.adminUsers.empty')} />
        ) : (
          <>
            <ul aria-label={t('pages.adminUsers.title')} className="divide-y divide-line">
              {shown.map((account) => (
                <AccountRow key={account.id} account={account} me={me.data as CurrentUser} />
              ))}
            </ul>
            <Pagination page={at} pageSize={PAGE_SIZE} total={rows.length} onPageChange={setPage} />
          </>
        )}
      </Section>
      {creating && (
        <AccountCreateDialog
          canGrant={Boolean(me.data?.is_super_admin)}
          onClose={() => setCreating(false)}
        />
      )}
    </>
  )
}
