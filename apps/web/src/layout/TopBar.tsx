import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { BrandLogo } from '../components/brand/BrandLogo'
import { BrandMark } from '../components/brand/BrandMark'
import { FRAME_END, FRAME_START_APP, FRAME_START_SITE } from './frame'

/**
 * The one header of the whole website: a single row that never wraps, the same on the
 * public pages and in the application. It is mirrored: on the left the logo, a thin line,
 * then where you are (the workspace or the public menu); on the right the round icon
 * buttons, a thin line, then the account. The blue-to-teal line on top is the Pasker
 * signature.
 *
 * It always spans the whole window and never follows the width of the page below it, so the
 * logo and the account stand in the same place on every page (frame.ts holds the sizes).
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
  /** "app": the logo stands above the left panel; "site": the public pages. */
  frame?: 'app' | 'site'
  /** The left panel stands below the logo (application only), so a line carries on upwards. */
  panel?: boolean
  /**
   * @deprecated The header spans the window on every page, so the logo never moves. Kept
   * so older callers still compile; it has no effect.
   */
  width?: string
}) {
  const app = frame === 'app'
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface">
      <div aria-hidden="true" className="chip-gradient h-1" />
      <div className="flex h-16 items-stretch">
        <div
          className={`flex shrink-0 items-center gap-1 ${app ? FRAME_START_APP : FRAME_START_SITE} ${
            app && panel ? 'lg:w-[288px] lg:border-r lg:border-line xl:w-[304px]' : ''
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
          className={`flex min-w-0 flex-1 items-center gap-2 sm:gap-3 ${FRAME_END} ${
            app ? 'pl-2 sm:pl-3 lg:pl-8' : 'pl-2 sm:pl-3'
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
