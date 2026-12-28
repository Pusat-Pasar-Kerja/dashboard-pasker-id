/*
 * One look for everything in the top bar, kept to a single calm row. Every control is 44 px
 * tall, icons are calm grey and turn blue on hover,
 * and each icon names itself on hover or focus (header-tip, from data-tip).
 * On a phone the controls keep their size with larger text, or the row would not hold them.
 * The classes carry no display value, so a caller can add `hidden sm:inline-flex`.
 */

/** A round icon button or link: Aksesibilitas, Panduan, Administrasi. */
export const HEADER_ICON =
  'header-tip size-11 max-sm:size-[44px] shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-brand-50 hover:text-brand-700 aria-expanded:bg-brand-50 aria-expanded:text-brand-700'

/** A named link among the icons of the top bar, as light as they are: Galeri. */
export const HEADER_LINK =
  'h-11 shrink-0 items-center gap-2 rounded-full px-3.5 text-sm font-semibold whitespace-nowrap text-ink-muted hover:bg-brand-50 hover:text-brand-700'

/** The account slot on the right end, filled: Masuk, Buka Ruang Kerja. */
export const HEADER_PILL =
  'h-11 shrink-0 items-center gap-2 rounded-full bg-brand-700 px-4 text-sm font-semibold whitespace-nowrap text-white shadow-xs hover:bg-brand-800 sm:px-5'
