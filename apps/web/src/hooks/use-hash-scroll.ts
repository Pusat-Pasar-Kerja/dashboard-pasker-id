import { useEffect } from 'react'
import { useLocation } from 'react-router'

/**
 * Goes to the part named in the address (#part). A browser does this by itself only when the
 * page is already complete, not for a page that draws its parts a moment later.
 */
export function useHashScroll() {
  const { hash } = useLocation()
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView()
  }, [hash])
}
