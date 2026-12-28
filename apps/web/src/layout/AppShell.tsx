import { BookOpen, GalleryVerticalEnd, Menu, Settings } from 'lucide-react'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Outlet, useLocation, useMatches, useParams } from 'react-router'
import { AccessibilityMenu } from '../components/a11y/AccessibilityMenu'
import { AnnouncementBanner } from '../components/AnnouncementBanner'
import { TwoFactorReminder } from '../components/two-factor/TwoFactorReminder'
import { useExitRef } from '../components/ui/exit'
import { useAdminSummary, useCurrentUser, usePublicSettings } from '../hooks/queries'
import { homeOf } from '../lib/home'
import { HEADER_ICON, HEADER_LINK } from './header-styles'
import { MobileDrawer } from './MobileDrawer'
import { rememberPage } from './return-path'
import { ScrollToTop } from './ScrollToTop'
import { SidebarNav } from './SidebarNav'
import { SiteFooter } from './SiteFooter'
import { TopBar } from './TopBar'
import { UserMenu } from './UserMenu'

/** Administration, with the number of things that wait for a decision. */
function AdminLink() {
  const { t } = useTranslation()
  const isAdmin = Boolean(useCurrentUser().data?.is_admin)
  const summary = useAdminSummary(isAdmin).data
  if (!isAdmin) return null
  const open =
    (summary?.pending_requests ?? 0) +
    (summary?.open_recovery ?? 0) +
    (summary?.waiting_row_requests ?? 0)
  const label = t('nav.adminSection')
  return (
    <Link
      to="/admin/pengajuan"
      aria-label={open > 0 ? `${label} (${open} ${t('nav.waiting')})` : label}
      data-tip={label}
      className={`hidden sm:inline-flex ${HEADER_ICON}`}
    >
      <Settings aria-hidden="true" className="size-5" />
      {open > 0 && (
        <span
          aria-hidden="true"
          className="absolute top-0.5 right-0.5 min-w-5 rounded-full bg-danger px-1 text-center text-[0.6875rem] leading-5 font-bold text-white tabular-nums"
        >
          {open}
        </span>
      )}
    </Link>
  )
}

/**
 * Application frame: one top bar, and below it the left panel with only the current context.
 * Pages that need the whole width (editors, marked `handle: { wide: true }` in the router)
 * get it: the left panel then waits behind the menu button.
 */
export function AppShell({ children }: { children?: ReactNode }) {
  const { t } = useTranslation()
  const { code } = useParams()
  const { pathname, search } = useLocation()
  const wide = useMatches().some((match) => (match.handle as { wide?: boolean } | undefined)?.wide)
  // The page that is left fades out where it was, over the new one.
  const pageRef = useExitRef<HTMLDivElement>({ overlay: 'fixed' })
  useEffect(() => rememberPage(pathname + search), [pathname, search])
  const me = useCurrentUser()
  const siteName = usePublicSettings().data?.['site.name'] ?? 'DashBoard oleh Pasker ID'
  const [menuOpen, setMenuOpen] = useState(false)
  // Every drawer link calls closeMenu, so navigation from the drawer always closes it.
  const closeMenu = useCallback(() => setMenuOpen(false), [])
  const spaceCode = code?.toUpperCase()

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-brand-700 focus:px-4 focus:py-2 focus:text-white"
      >
        {t('shell.skipToContent')}
      </a>

      <TopBar
        frame="app"
        panel={!wide}
        home={homeOf(me.data)}
        homeLabel={siteName}
        menuButton={
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-expanded={menuOpen}
            // Pages with the whole width keep it after the logo from lg, so the logo stands
            // where it does on every other page.
            className={`inline-flex size-11 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-brand-50 hover:text-brand-700 ${
              wide ? 'lg:order-last lg:ml-2' : 'lg:hidden'
            }`}
          >
            <Menu aria-hidden="true" className="size-5" />
            <span className="sr-only">{t('nav.openMenu')}</span>
          </button>
        }
        actions={
          <>
            <AccessibilityMenu />
            {/* The public gallery, one step away from the work (owner, 28 December 2026). On a
                phone it waits in the menu, with the guide. */}
            <Link to="/" className={`hidden sm:inline-flex ${HEADER_LINK}`}>
              <GalleryVerticalEnd aria-hidden="true" className="size-5" />
              {t('nav.gallery')}
            </Link>
            <Link
              to="/panduan"
              aria-label={t('nav.guide')}
              data-tip={t('nav.guide')}
              className={`hidden sm:inline-flex ${HEADER_ICON}`}
            >
              <BookOpen aria-hidden="true" className="size-5" />
            </Link>
            <AdminLink />
          </>
        }
        account={<UserMenu />}
      />
      <AnnouncementBanner />
      <TwoFactorReminder />

      <div
        className={`flex flex-1 flex-col ${
          wide
            ? ''
            : 'lg:grid lg:grid-cols-[288px_minmax(0,1fr)] xl:grid-cols-[304px_minmax(0,1fr)]'
        }`}
      >
        {!wide && (
          <aside className="sticky top-[calc(4.25rem+1px)] hidden h-[calc(100dvh-4.25rem-1px)] border-r border-line bg-surface lg:block">
            <SidebarNav code={spaceCode} />
          </aside>
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          <main
            id="main"
            tabIndex={-1}
            className={`mx-auto w-full flex-1 outline-none ${
              wide ? 'p-4 lg:px-5' : 'max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8'
            }`}
          >
            <div key={pathname} ref={pageRef} className="animate-page-in">
              {children ?? <Outlet />}
            </div>
          </main>
          <SiteFooter frame="app" />
          <ScrollToTop />
        </div>
      </div>

      <MobileDrawer open={menuOpen} onClose={closeMenu} always={wide}>
        <SidebarNav code={spaceCode} onNavigate={closeMenu} />
      </MobileDrawer>
    </div>
  )
}
