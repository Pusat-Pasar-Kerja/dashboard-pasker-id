import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { FRAME_END, FRAME_START_SITE } from './frame'

/**
 * The one footer of the whole website: a slim bar that mirrors the header - who runs the
 * site on the left, a few links and the release number on the right. On public pages it
 * spans the window like the header, so its ends line up with the logo and the account.
 */
export function SiteFooter({
  frame = 'site',
}: {
  /** "app": inside the page column next to the left panel; "site": the whole window. */
  frame?: 'app' | 'site'
  /**
   * @deprecated The footer spans the window like the header, whatever the page column.
   * Kept so older callers still compile; it has no effect.
   */
  width?: string
}) {
  const { t } = useTranslation()
  const isApp = frame === 'app'
  const link =
    'inline-flex min-h-8 items-center rounded-md px-1.5 pointer-coarse:min-h-11 text-ink-muted hover:text-brand-700 hover:underline'
  return (
    <footer className="border-t border-line bg-surface">
      <div
        className={`flex flex-col items-center gap-1 py-3 text-center text-xs text-ink-muted sm:flex-row sm:justify-between sm:gap-4 sm:py-2 sm:text-left ${
          isApp ? 'px-4 sm:px-6 lg:px-8' : `${FRAME_START_SITE} ${FRAME_END}`
        }`}
      >
        <p>
          © {new Date().getFullYear()} {t('footer.org')}
        </p>
        <nav aria-label={t('footer.nav')}>
          <ul className="flex flex-wrap items-center justify-center gap-x-2 whitespace-nowrap sm:flex-nowrap">
            <li>
              <Link to="/" className={link}>
                {t('footer.publicHome')}
              </Link>
            </li>
            <li aria-hidden="true">·</li>
            <li>
              <Link to="/panduan" className={link}>
                {t('nav.guide')}
              </Link>
            </li>
            <li aria-hidden="true">·</li>
            <li className="px-1.5">{t('footer.version', { version: __APP_VERSION__ })}</li>
          </ul>
        </nav>
      </div>
    </footer>
  )
}
