import { useLayoutEffect, useRef, useState } from 'react'

/** Boxes narrower than this are a phone's, or half a tablet's. */
export const CARDS_BELOW = 600

/**
 * Whether a table is too wide for its box on a narrow screen, so that its rows read better
 * as one card each. It is measured while the table shows; the width it needed is kept while
 * the cards show, so they turn back into a table only once there is that room (a phone
 * turned on its side), and never flip back and forth.
 */
export function useTooWide<T extends HTMLElement>() {
  const area = useRef<T>(null)
  const table = useRef<HTMLTableElement>(null)
  // The width the table needed when it did not fit, or 0 while it fits.
  const [need, setNeed] = useState(0)
  const cards = need > 0
  useLayoutEffect(() => {
    const box = area.current
    if (!box) return
    const measure = () => {
      const room = box.clientWidth
      const grid = table.current
      if (grid) {
        const wide = room > 0 && room < CARDS_BELOW && grid.offsetWidth > room + 1
        setNeed(wide ? grid.offsetWidth : 0)
      } else {
        setNeed((now) => (now > 0 && room >= Math.min(now, CARDS_BELOW) ? 0 : now))
      }
    }
    measure()
    // Some test pages draw no boxes at all.
    if (typeof ResizeObserver === 'undefined') return
    // The box for a turned phone, the table for longer figures after a filter.
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    if (table.current) observer.observe(table.current)
    return () => observer.disconnect()
  }, [cards])
  return { area, table, cards }
}
