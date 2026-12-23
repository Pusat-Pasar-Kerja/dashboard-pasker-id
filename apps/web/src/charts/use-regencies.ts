import { useEffect, useState } from 'react'
import { loadRegencyShapes, regencyShapesNow, type RegencyShapes } from './geo'

/**
 * The regency and city borders, with their list of names, once loaded. Loads them when
 * `needed`; a page without a regency map never does.
 */
export function useRegencyShapes(needed: boolean): RegencyShapes | null {
  const [loaded, setLoaded] = useState<RegencyShapes | null>(null)
  const shapes = regencyShapesNow() ?? loaded
  useEffect(() => {
    if (!needed || shapes) return
    let live = true
    loadRegencyShapes().then(
      (ready) => {
        if (live) setLoaded(ready)
      },
      // The map itself says when its borders cannot be loaded, and offers to try again.
      () => undefined,
    )
    return () => {
      live = false
    }
  }, [needed, shapes])
  return needed ? shapes : null
}
