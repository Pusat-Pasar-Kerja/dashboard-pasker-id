import { ArrowRight, BookOpen, GalleryVerticalEnd, LogIn } from 'lucide-react'
import { createContext, use, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { AccessibilityMenu } from '../components/a11y/AccessibilityMenu'
import { AnnouncementBanner } from '../components/AnnouncementBanner'
import { useExitRef } from '../components/ui/exit'
import { useCurrentUser, usePublicSettings } from '../hooks/queries'
import { homeOf } from '../lib/home'
import { PAGE_GUTTER, PAGE_WIDTH } from './frame'
import { HEADER_PILL } from './header-styles'
import { lastPage } from './return-path'
import { ScrollToTop } from './ScrollToTop'
import { SiteFooter } from './SiteFooter'
import { TopBar } from './TopBar'

/** True below PublicFrame: the header and footer are drawn there already. */
const InFrame = createContext(false)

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

/** Header, notice and footer of the public pages, around the page between them. */
function PublicChrome({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const siteName = usePublicSettings().data?.['site.name'] ?? 'DashBoard oleh Pasker ID'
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
      {children}
      <SiteFooter />
      <ScrollToTop />
    </div>
  )
}

/**
 * One frame around all public pages (a layout route): the header and the footer stay on
 * screen while only the page between them changes. The new page fades in, the old one fades
 * out where it was, as in the application.
 */
export function PublicFrame() {
  const { pathname } = useLocation()
  const pageRef = useExitRef<HTMLDivElement>({ overlay: 'fixed' })
  return (
    <InFrame value>
      <PublicChrome>
        <div key={pathname} ref={pageRef} className="flex flex-1 animate-page-in flex-col">
          <Outlet />
        </div>
      </PublicChrome>
    </InFrame>
  )
}

/**
 * The page part of a public page: the same one-row header and the same footer as the
 * application, so the whole website feels like one place. Below PublicFrame only the page
 * itself is drawn; on its own (an unknown address, a short link) it brings the frame along.
 */
export function PublicSiteLayout({
  children,
  width = PAGE_WIDTH.reading,
  bare = false,
}: {
  children: ReactNode
  /** How wide the page column may grow (frame.ts); header and footer always span the window. */
  width?: string
  /** The page brings its own spacing (a full-width opening). */
  bare?: boolean
}) {
  const framed = use(InFrame)
  const page = (
    <main
      id="isi"
      tabIndex={-1}
      className={`w-full flex-1 outline-none ${
        bare ? '' : `mx-auto ${PAGE_GUTTER} py-8 sm:py-10 ${width}`
      }`}
    >
      {children}
    </main>
  )
  return framed ? page : <PublicChrome>{page}</PublicChrome>
}
