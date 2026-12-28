import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, UserRoundX } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Navigate, useParams } from 'react-router'
import { ButtonLink } from '../components/ui/Button'
import { ErrorState, LoadingState } from '../components/ui/States'
import { usePageTitle } from '../hooks/use-page-title'
import { PublicSiteLayout } from '../layout/PublicSiteLayout'
import { RequireAuth } from '../layout/RequireAuth'
import { ApiClientError } from '../services/api-client'
import { useDataSource } from '../services/use-data-source'

/**
 * /lihat/:slug/semua, from "Masuk untuk Melihat Semua" under a public table: after signing in,
 * a member goes on to the same page in its workspace, where every row is shown.
 */
export function ShareInsidePage() {
  return (
    <RequireAuth>
      <Inside />
    </RequireAuth>
  )
}

function Inside() {
  const { t } = useTranslation()
  const { slug = '' } = useParams()
  const ds = useDataSource()
  const inside = useQuery({
    queryKey: ['public', 'inside', slug],
    queryFn: () => ds.shareInside(slug),
    retry: false,
  })
  const outside = inside.error instanceof ApiClientError && inside.error.status === 403
  const title = t('public.inside.title')
  usePageTitle(outside ? title : t('board.rows.signIn'))

  if (inside.data) return <Navigate to={inside.data.path} replace />
  return (
    <PublicSiteLayout>
      {inside.isPending ? (
        <LoadingState />
      ) : outside ? (
        <div className="flex flex-col items-center gap-4 px-4 py-16 text-center">
          <UserRoundX aria-hidden="true" className="size-12 text-line-strong" />
          <h1 className="text-2xl font-bold text-brand-800">{title}</h1>
          <p className="max-w-md text-ink-muted">{t('public.inside.body')}</p>
          <ButtonLink to={`/lihat/${encodeURIComponent(slug)}`} variant="primary" icon={ArrowLeft}>
            {t('public.inside.back')}
          </ButtonLink>
        </div>
      ) : (
        <ErrorState error={inside.error} onRetry={() => void inside.refetch()} />
      )}
    </PublicSiteLayout>
  )
}
