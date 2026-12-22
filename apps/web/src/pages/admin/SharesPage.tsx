import type { ShareLinkDto } from '@dashboard/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  CalendarClock,
  Download,
  Eye,
  GalleryVerticalEnd,
  Globe,
  Link2,
  PowerOff,
  SlidersHorizontal,
  TriangleAlert,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { Switch } from '../../components/a11y/Switch'
import { contentPath, KIND_ICON } from '../../components/admin/content-kind'
import { refreshLinks } from '../../components/admin/refresh'
import { stateOf, type ShareState } from '../../components/admin/share-form'
import { ShareDialog } from '../../components/admin/ShareDialog'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { ChipFilter } from '../../components/ui/ChipFilter'
import { ConfirmDialog } from '../../components/ui/Dialog'
import { FilterBar, SearchField } from '../../components/ui/Filters'
import { PageHeader } from '../../components/ui/PageHeader'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { useToast } from '../../components/ui/toast-context'
import { usePublicSettings, useShares, useWorkspaces } from '../../hooks/queries'
import { useLocale } from '../../i18n/use-locale'
import { apiErrorText } from '../../lib/api-errors'
import { formatDate, formatNumber } from '../../lib/format'
import { ADMIN_HOME } from '../../lib/home'
import { readableUrl, shortUrl, useShortBase } from '../../lib/short-link'
import { useDataSource } from '../../services/use-data-source'

const STATES: ShareState[] = ['ON', 'OFF', 'EXPIRED']
const STATE_LOOK = {
  ON: { tone: 'success', icon: Globe },
  OFF: { tone: 'muted', icon: PowerOff },
  EXPIRED: { tone: 'warning', icon: CalendarClock },
} as const

function ShareCard({ share, spaceName }: { share: ShareLinkDto; spaceName: string }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const ds = useDataSource()
  const toast = useToast()
  const queryClient = useQueryClient()
  const base = useShortBase()
  const [dialog, setDialog] = useState<'settings' | 'off' | null>(null)
  const { content } = share
  const Icon = KIND_ICON[content.kind]
  const state = stateOf(share)
  const look = STATE_LOOK[state]

  const turn = useMutation({
    mutationFn: (is_active: boolean) => ds.updateShare(share.id, { is_active }),
    onSuccess: (saved) => {
      queryClient.setQueryData<ShareLinkDto[]>(['shares'], (list) =>
        list?.map((item) => (item.id === saved.id ? saved : item)),
      )
      refreshLinks(queryClient)
      toast.show(
        t(saved.is_active ? 'admin.shares.turnedOn' : 'admin.shares.turnedOff', {
          title: content.title,
        }),
      )
    },
    onError: (error) => toast.show(apiErrorText(t, error), 'error'),
    onSettled: () => setDialog(null),
  })

  return (
    <li className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-4 shadow-xs sm:p-5">
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700"
        >
          <Icon className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold break-words">
            <Link
              to={contentPath(share.workspace_code, content.kind, content.id)}
              className="tap-area hover:text-brand-700 hover:underline"
            >
              {content.title}
            </Link>
          </h2>
          <p className="text-sm break-words text-ink-muted">
            {t(`board.kind.${content.kind}`)} · {spaceName}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Badge tone={look.tone} icon={look.icon} label={t(`admin.shares.state.${state}`)} />
        <Badge
          tone="neutral"
          icon={share.is_listed ? GalleryVerticalEnd : Link2}
          label={t(share.is_listed ? 'admin.shares.listed' : 'admin.shares.linkOnly')}
        />
        {share.expires_at && (
          <Badge
            tone="neutral"
            icon={CalendarClock}
            label={t(state === 'EXPIRED' ? 'admin.shares.ended' : 'admin.shares.until', {
              date: formatDate(share.expires_at, locale),
            })}
          />
        )}
      </div>
      <div className="space-y-1 text-sm text-ink-muted">
        {share.short_code && (
          <p className="break-all">{readableUrl(shortUrl(base, share.short_code))}</p>
        )}
        <p className="flex flex-wrap gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <Eye aria-hidden="true" className="size-4" />
            {t('admin.shares.views', {
              count: share.views_30_days,
              number: formatNumber(share.views_30_days, locale),
            })}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Download aria-hidden="true" className="size-4" />
            {t('admin.shares.downloads', {
              count: share.downloads_30_days,
              number: formatNumber(share.downloads_30_days, locale),
            })}
          </span>
        </p>
      </div>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
        <Switch
          compact
          checked={share.is_active}
          disabled={turn.isPending}
          label={
            <>
              {t('admin.share.active')}
              <span className="sr-only">: {content.title}</span>
            </>
          }
          onChange={(on) => (on ? turn.mutate(true) : setDialog('off'))}
        />
        <Button
          variant="secondary"
          icon={SlidersHorizontal}
          aria-label={t('admin.shares.settingsOf', { title: content.title })}
          onClick={() => setDialog('settings')}
        >
          {t('admin.shares.settings')}
        </Button>
      </div>
      <ShareDialog
        share={share}
        asAdmin
        workspaceCode={share.workspace_code}
        open={dialog === 'settings'}
        onClose={() => setDialog(null)}
      />
      <ConfirmDialog
        open={dialog === 'off'}
        title={t('admin.shares.offTitle', { title: content.title })}
        body={t('admin.shares.offBody')}
        confirmLabel={t('admin.shares.off')}
        busy={turn.isPending}
        onConfirm={() => turn.mutate(false)}
        onCancel={() => setDialog(null)}
      />
    </li>
  )
}

/** "Tayangan Publik": every link people can open without signing in, with its switch. */
export function SharesPage() {
  const { t } = useTranslation()
  const locale = useLocale()
  const shares = useShares()
  const spaces = useWorkspaces()
  const siteOff = usePublicSettings().data?.['public.enabled'] === false
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const show = params.get('status') ?? ''
  const set = (key: string, value: string) =>
    setParams(
      (before) => {
        const next = new URLSearchParams(before)
        if (value) next.set(key, value)
        else next.delete(key)
        return next
      },
      { replace: true },
    )

  const nameOf = (code: string) =>
    spaces.data?.find((space) => space.workspace_code === code)?.name ?? code
  const all = shares.data ?? []
  const found = all.filter((share) =>
    [share.content.title, share.slug, share.short_code, nameOf(share.workspace_code)]
      .join(' ')
      .toLocaleLowerCase(locale)
      .includes(q.toLocaleLowerCase(locale)),
  )
  const rows = show ? found.filter((share) => stateOf(share) === show) : found

  return (
    <>
      <PageHeader
        title={t('nav.shares')}
        subtitle={t('admin.shares.subtitle')}
        crumbs={[{ label: t('nav.adminSection'), to: ADMIN_HOME }, { label: t('nav.shares') }]}
      />
      {siteOff && (
        <div className="mb-5 flex items-start gap-3 rounded-xl border border-warning/30 bg-warning-soft p-4 text-sm">
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-warning" />
          <p className="min-w-0">
            <span className="text-warning">{t('admin.share.siteOff')}</span>{' '}
            <Link to="/admin/settings#publik" className="font-semibold text-brand-700 underline">
              {t('admin.shares.openSettings')}
            </Link>
          </p>
        </div>
      )}
      {shares.isPending ? (
        <LoadingState rows={5} />
      ) : shares.isError ? (
        <ErrorState error={shares.error} onRetry={() => void shares.refetch()} />
      ) : all.length === 0 ? (
        <EmptyState
          title={t('admin.shares.emptyTitle')}
          description={t('admin.shares.empty')}
          action={
            <Link
              to="/admin/pengajuan"
              className="inline-flex min-h-11 items-center font-semibold text-brand-700 hover:underline"
            >
              {t('nav.requests')}
            </Link>
          }
        />
      ) : (
        <>
          <FilterBar onReset={q || show ? () => setParams({}, { replace: true }) : undefined}>
            <SearchField
              label={t('filters.keyword')}
              placeholder={t('admin.shares.searchPlaceholder')}
              value={q}
              onSearch={(value) => set('q', value)}
            />
          </FilterBar>
          <div className="mb-5">
            <ChipFilter
              label={t('filters.status')}
              value={show}
              onChange={(value) => set('status', value)}
              options={STATES.map((state) => ({
                value: state,
                label: t(`admin.shares.state.${state}`),
                count: found.filter((share) => stateOf(share) === state).length,
              }))}
            />
          </div>
          {rows.length === 0 ? (
            <EmptyState filtered description={t('admin.shares.none')} />
          ) : (
            <ul aria-label={t('nav.shares')} className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
              {rows.map((share) => (
                <ShareCard key={share.id} share={share} spaceName={nameOf(share.workspace_code)} />
              ))}
            </ul>
          )}
        </>
      )}
    </>
  )
}
