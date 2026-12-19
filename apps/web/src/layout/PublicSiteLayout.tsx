import { ArrowRight, BookOpen, GalleryVerticalEnd, LogIn } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, NavLink } from 'react-router'
import { AccessibilityMenu } from '../components/a11y/AccessibilityMenu'
import { AnnouncementBanner } from '../components/AnnouncementBanner'
import { useCurrentUser, usePublicSettings } from '../hooks/queries'
import { homeOf } from '../lib/home'
import { HEADER_PILL } from './header-styles'
import { lastPage } from './return-path'
import { ScrollToTop } from './ScrollToTop'
import { SiteFooter } from './SiteFooter'
import { TopBar } from './TopBar'

/** The account slot of the public header: sign in, or back to the work of this tab. */
function HeaderAction() {
  const { t } = useTranslation()
  const me = useCurrentUser()
  // Until we know who this is, keep the place empty: never flash "Masuk" to a signed-in user.
  if (me.isPending)
    return <span aria-hidden="true" className="inline-block h-11 w-[44px] sm:w-28" />
  const target = me.data
    ? { to: lastPage(homeOf(me.data)), label: t('nav.openApp'), icon: ArrowRight }
    : { to: '/login', label: t('nav.signIn'), icon: LogIn }
  const Icon = target.icon
  return (
    <Link
      to={target.to}
      aria-label={target.label}
      className={`inline-flex max-sm:size-[44px] max-sm:justify-center max-sm:px-0 ${HEADER_PILL}`}
    >
      <Icon aria-hidden="true" className="size-4" />
      <span className="hidden sm:inline">{target.label}</span>
    </Link>
  )
}

/**
 * The frame of every page anyone may open without signing in: the same one-row header and
 * the same footer as the application, so the whole website feels like one place.
 */
export function PublicSiteLayout({
  children,
  width = 'max-w-6xl',
  bare = false,
}: {
  children: ReactNode
  /** Width of the column: header, page and footer line up. */
  width?: string
  /** The page brings its own spacing (a full-width opening). */
  bare?: boolean
}) {
  const { t } = useTranslation()
  const siteName = usePublicSettings().data?.['site.name'] ?? 'Dashboard Pasker ID'
  // On phones the menu shows its icons only; the words stay for screen readers.
  const navClass = ({ isActive }: { isActive: boolean }) =>
    `inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full text-sm font-semibold max-sm:size-[44px] sm:px-4 ${
      isActive ? 'bg-brand-50 text-brand-800 ring-1 ring-brand-100' : 'text-ink hover:bg-brand-50'
    }`

  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <a
        href="#isi"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2"
      >
        {t('shell.skipToContent')}
      </a>
      <TopBar
        home="/"
        homeLabel={siteName}
        width={width}
        context={
          <nav aria-label={t('nav.publicMenu')} className="flex items-center gap-1">
            <NavLink to="/" end className={navClass}>
              <GalleryVerticalEnd aria-hidden="true" className="size-4 shrink-0" />
              <span className="sr-only sm:not-sr-only">{t('nav.gallery')}</span>
            </NavLink>
            <NavLink to="/panduan" className={navClass}>
              <BookOpen aria-hidden="true" className="size-4 shrink-0" />
              <span className="sr-only sm:not-sr-only">{t('nav.guide')}</span>
            </NavLink>
          </nav>
        }
        actions={<AccessibilityMenu />}
        account={<HeaderAction />}
      />
      <AnnouncementBanner />
      <main
        id="isi"
        tabIndex={-1}
        className={`w-full flex-1 outline-none ${
          bare ? '' : `mx-auto px-4 py-8 sm:px-6 sm:py-10 ${width}`
        }`}
      >
        {children}
      </main>
      <SiteFooter width={width} />
      <ScrollToTop />
    </div>
  )
}
