/*
 * The frame of every page, in one place: the ends of the header and the footer, and the
 * column of the public pages. The header no longer follows the width of the page below it,
 * so the logo, the menu and the account stand in the same place on every page.
 */

/** Before the logo of the public pages: the same as the gutter of their column. */
export const FRAME_START_SITE = 'pl-4 sm:pl-6'

/**
 * Before the menu button of the application. The button is round, so its icon lands on the
 * gutter; from lg the left panel is open and the logo stands at 24 px, as on public pages.
 */
export const FRAME_START_APP = 'pl-2 sm:pl-4 lg:pl-6'

/** After the account, on every page. */
export const FRAME_END = 'pr-4 sm:pr-6 lg:pr-8'

/** Beside the column of the public pages. */
export const PAGE_GUTTER = 'px-4 sm:px-6'

/** How wide the column of a public page may grow. */
export const PAGE_WIDTH = {
  /** Gallery, guide, sign-in and the account pages: one column, so their edges line up. */
  reading: 'max-w-7xl',
  /** A dashboard on its own page: wider, so its charts get room. */
  board: 'max-w-[100rem]',
} as const
