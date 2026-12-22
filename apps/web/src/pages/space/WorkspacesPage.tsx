import type { WorkspaceDto } from '@dashboard/shared'
import { Archive, ArrowRight, Images, Settings2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate } from 'react-router'
import { Badge } from '../../components/ui/Badge'
import { ButtonLink } from '../../components/ui/Button'
import { PageHeader } from '../../components/ui/PageHeader'
import { PASTEL_CHIP, pastelFor } from '../../components/ui/pastel'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { RoleBadge } from '../../data/badges'
import { useCurrentUser, useWorkspaces } from '../../hooks/queries'
import { inLocale, useLocale } from '../../i18n/use-locale'
import { formatNumber } from '../../lib/format'
import { spacePath } from '../../lib/home'

/** The workspaces somebody may open. */
export function WorkspacesPage() {
  const { t } = useTranslation()
  const me = useCurrentUser()
  const spaces = useWorkspaces()
  const isAdmin = Boolean(me.data?.is_admin)
  const [only, second] = spaces.data ?? []
  // Nothing to choose between: straight to the only workspace there is.
  if (me.data && !isAdmin && only && !second) {
    return <Navigate to={spacePath(only.workspace_code)} replace />
  }
  const manage = isAdmin && (
    <ButtonLink to="/admin/ruang" variant="secondary" icon={Settings2}>
      {t('data.space.manage')}
    </ButtonLink>
  )
  return (
    <>
      <PageHeader
        title={t('nav.spaces')}
        subtitle={t('data.space.intro')}
        // The top of the workspaces, named as the links that lead here.
        crumbs={[{ label: t('nav.allSpaces') }]}
        actions={spaces.data && spaces.data.length > 0 ? manage : null}
      />
      {me.isPending || spaces.isPending ? (
        <LoadingState rows={5} />
      ) : spaces.isError ? (
        <ErrorState error={spaces.error} onRetry={() => void spaces.refetch()} />
      ) : spaces.data.length === 0 ? (
        <EmptyState
          title={t('data.space.noneTitle')}
          description={isAdmin ? t('data.space.noneAdmin') : t('data.space.none')}
          action={
            manage || (
              <ButtonLink to="/" variant="secondary" icon={Images}>
                {t('data.space.toGallery')}
              </ButtonLink>
            )
          }
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {spaces.data.map((space) => (
            <li key={space.id}>
              <SpaceCard space={space} showRole={!isAdmin} />
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

function SpaceCard({ space, showRole }: { space: WorkspaceDto; showRole: boolean }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const counts = [
    { label: t('nav.worksheets'), value: space.counts.worksheets },
    { label: t('nav.dashboards'), value: space.counts.dashboards },
    { label: t('nav.data'), value: space.counts.datasets },
    { label: t('nav.members'), value: space.counts.members },
  ]
  return (
    <Link
      to={spacePath(space.workspace_code)}
      className="group card-pasker flex h-full flex-col gap-3 rounded-2xl p-5 hover:-translate-y-0.5 hover:shadow-lg"
    >
      <span className="flex flex-wrap items-center gap-2">
        <span
          className={`rounded-md px-2 py-0.5 text-xs font-bold ${PASTEL_CHIP[pastelFor(space.workspace_code)]}`}
        >
          {space.workspace_code}
        </span>
        {space.is_archived ? (
          <Badge tone="muted" icon={Archive} label={t('data.space.archived')} />
        ) : (
          showRole && <RoleBadge value={space.role_code} />
        )}
      </span>
      <span className="text-lg leading-snug font-bold break-words text-brand-800 group-hover:underline">
        {inLocale(locale, space.name, space.name_en)}
      </span>
      {space.description && (
        <span className="line-clamp-3 text-sm text-ink-muted">{space.description}</span>
      )}
      <span className="mt-auto grid grid-cols-4 gap-2 border-t border-line pt-3 text-center">
        {counts.map(({ label, value }) => (
          <span key={label} className="flex min-w-0 flex-col-reverse">
            <span className="text-xs break-words text-ink-muted">{label}</span>
            <span className="text-lg font-bold tabular-nums">{formatNumber(value, locale)}</span>
          </span>
        ))}
      </span>
      <span className="flex items-center gap-1.5 text-sm font-semibold text-brand-700">
        {t('data.space.open')}
        <ArrowRight
          aria-hidden="true"
          className="size-4 transition-transform group-hover:translate-x-0.5"
        />
      </span>
    </Link>
  )
}
