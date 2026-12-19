import { useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'

/** Questions a change of the data cannot alter. */
const UNRELATED = new Set([
  'me',
  'public-settings',
  'site-settings',
  'admin-users',
  'members',
  'connections',
  'source-tables',
  'saved-queries',
])

/**
 * Figures, lists and charts may all depend on a dataset, so after a change everything on the
 * screen is asked again; what is not on the screen only counts as old.
 */
export function useDataChanged() {
  const client = useQueryClient()
  return useCallback(
    () =>
      client.invalidateQueries({
        predicate: ({ queryKey }) => !UNRELATED.has(String(queryKey[0])),
      }),
    [client],
  )
}
