import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { BrandLogo } from '../components/brand/BrandLogo'
import { BrandMark } from '../components/brand/BrandMark'

/**
 * The one header of the whole website: a single row that never wraps, the same on the
 * public pages and in the application. It is mirrored: on the left the logo, a thin line,
 * then where you are (the workspace or the public menu); on the right the round icon
 * buttons, a thin line, then the account. The blue-to-teal line on top is the Pasker
 * signature.
 *
 * In the application (frame="app") the logo sits in a column exactly as wide as the left
 * panel, like Google Drive, and the rest lines up with the page below it.
 *
 * Not blurred and not transformed on purpose: either would trap the fixed panels it opens.
 */
export function TopBar({
  home,
  homeLabel,
  menuButton,
  context,
  actions,
  account,
  frame = 'site',
  panel = true,
  width = 'max-w-6xl',
}: {
  /** Where the logo leads. */
  home: string
  homeLabel: string
  /** Opens the left panel on small screens (application only). */
  menuButton?: ReactNode
  /** Where you are: the workspace, or the public menu. */
  context?: ReactNode
  /** Round icon buttons: accessibility (with language), help, administration. */
  actions?: ReactNode
  /** The right end: the account menu, or one pill (sign in, back, leave). */
  account?: ReactNode
  /** "app": full width with the logo above the left panel; "site": a centred column. */
  frame?: 'app' | 'site'
  /** The left panel stands below the logo (application only), so a line carries on upwards. */
  panel?: boolean
  /** Width of the centred column (site frame). */
  width?: string
}) {
  const app = frame === 'app'
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface">
      <div aria-hidden="true" className="chip-gradient h-1" />
      <div className={`mx-auto flex h-16 items-stretch ${app ? '' : `${width} px-4 sm:px-6`}`}>
        <div
          className={`flex shrink-0 items-center gap-1 ${
            app
              ? `pl-2 sm:pl-4 ${panel ? 'lg:w-[288px] lg:border-r lg:border-line lg:pl-6 xl:w-[304px]' : ''}`
              : ''
          }`}
        >
          {menuButton}
          <Link
            to={home}
            aria-label={homeLabel}
            className="brand-link inline-flex min-h-11 shrink-0 items-center rounded-lg"
          >
            {/* The name stands beside the mark on every phone but the narrowest. */}
            <BrandMark className="size-9 text-brand-mark min-[360px]:hidden" />
            <BrandLogo size="sm" className="max-[359px]:hidden sm:hidden" />
            <BrandLogo size="md" className="max-sm:hidden" />
          </Link>
        </div>

        <div
          className={`flex min-w-0 flex-1 items-center gap-2 sm:gap-3 ${
            app ? 'pr-2 pl-2 sm:pr-4 sm:pl-3 lg:px-8' : 'pl-2 sm:pl-3'
          }`}
        >
          {context ? (
            <>
              <span
                aria-hidden="true"
                className={`hidden h-7 w-px shrink-0 bg-line ${app ? 'md:block lg:hidden' : 'sm:block'}`}
              />
              <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">{context}</div>
            </>
          ) : (
            <div className="flex-1" />
          )}
          {actions && <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">{actions}</div>}
          {account && (
            <>
              <span aria-hidden="true" className="hidden h-7 w-px shrink-0 bg-line sm:block" />
              {account}
            </>
          )}
        </div>
      </div>
    </header>
  )
}
