/**
 * Where "Buka Ruang Kerja" leads from the gallery and the guide: back to the very page this
 * tab was working on, not to the start page. Kept per tab; without it the start page is used.
 */
const KEY = 'dp.last-page'

export function rememberPage(path: string): void {
  try {
    sessionStorage.setItem(KEY, path)
  } catch {
    // Storage blocked (private window, foreign iframe): the start page is used instead.
  }
}

export function lastPage(fallback: string): string {
  try {
    const path = sessionStorage.getItem(KEY)
    // Only a page of this website: a path, never a full address.
    if (path && path.startsWith('/') && !path.startsWith('//')) return path
  } catch {
    // Same as above.
  }
  return fallback
}
