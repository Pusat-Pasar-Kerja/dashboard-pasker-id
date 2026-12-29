import { useEffect } from 'react'
import { useLocation } from 'react-router'

/**
 * Goes to the part named in the address (#part). A browser does this by itself only when the
 * page is already complete, not for a page that draws its parts a moment later; `ready` says
 * when the last of them is there (a part that shows only after signing in).
 */
export function useHashScroll(ready = true) {
  const { hash } = useLocation()
  useEffect(() => {
    if (hash && ready) document.getElementById(hash.slice(1))?.scrollIntoView()
  }, [hash, ready])
}
