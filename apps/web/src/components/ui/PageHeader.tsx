import { ChevronRight } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { usePublicSettings } from '../../hooks/queries'

export interface Crumb {
  label: string
  to?: string
}

export function PageHeader({
  title,
  subtitle,
  crumbs,
  badges,
  actions,
}: {
  title: ReactNode
  subtitle?: ReactNode
  /** Required: with the trail on every page, the title stands at the same height everywhere. */
  crumbs: [Crumb, ...Crumb[]]
  badges?: ReactNode
  actions?: ReactNode
}) {
  // Each page names the browser tab: "Masalah · DashBoard oleh Pasker ID".
  const siteName = usePublicSettings().data?.['site.name'] ?? 'DashBoard oleh Pasker ID'
  useEffect(() => {
    if (typeof title === 'string') document.title = `${title} · ${siteName}`
  }, [title, siteName])
  const { t } = useTranslation()
  return (
    <header className="mb-6 space-y-3">
      <nav aria-label={t('shell.breadcrumb')}>
        <ol className="flex flex-wrap items-center gap-1 text-sm text-ink-muted">
          {crumbs.map((crumb, index) => (
            <li key={`${crumb.label}-${index}`} className="flex items-center gap-1">
              {index > 0 && <ChevronRight aria-hidden="true" className="size-3.5" />}
              {crumb.to ? (
                // A step that leads somewhere looks like a link before it is touched.
                <Link
                  to={crumb.to}
                  className="tap-area rounded text-brand-700 underline-offset-2 hover:underline"
                >
                  {crumb.label}
                </Link>
              ) : index === crumbs.length - 1 ? (
                <span aria-current="page" className="font-medium text-ink">
                  {crumb.label}
                </span>
              ) : (
                // An earlier step without a link is a section whose link would only lead back
                // here, so it reads as plain text.
                <span>{crumb.label}</span>
              )}
            </li>
          ))}
        </ol>
      </nav>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h1 className="text-2xl font-bold tracking-tight break-words text-brand-800">{title}</h1>
          {badges && <div className="flex flex-wrap items-center gap-2">{badges}</div>}
          {subtitle && <p className="max-w-3xl text-sm text-ink-muted">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  )
}

/** The shape of a page header while its page loads, so the title does not jump into place. */
export function PageHeaderSkeleton() {
  return (
    <div aria-hidden="true" data-testid="header-skeleton" className="mb-6 space-y-3">
      <div className="h-5 w-48 max-w-full animate-soft-pulse rounded bg-neutral-soft" />
      <div className="space-y-1">
        <div className="h-8 w-72 max-w-full animate-soft-pulse rounded-lg bg-neutral-soft" />
        <div className="h-5 w-96 max-w-full animate-soft-pulse rounded bg-neutral-soft" />
      </div>
    </div>
  )
}
