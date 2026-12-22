import { useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router'

/**
 * A new page starts at the top, like a normal website. Tabs and filters on the same page
 * (only the search part of the address changes) keep the reader's place, "Back" leaves the
 * browser's own position alone, and an address with #part jumps to that part instead.
 *
 * At once and before the first paint: a smooth scroll (html has scroll-behavior: smooth)
 * would slide the new page up while it fades in.
 */
export function ScrollToTop() {
  const { pathname, hash } = useLocation()
  const navigationType = useNavigationType()
  const shown = useRef<string | null>(null)
  useLayoutEffect(() => {
    const samePage = shown.current === pathname
    shown.current = pathname
    if (samePage || navigationType === 'POP' || hash) return
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [pathname, hash, navigationType])
  return null
}
