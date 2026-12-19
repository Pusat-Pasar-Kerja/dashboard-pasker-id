import type { QueryClient } from '@tanstack/react-query'
import { siteBase } from '../../lib/download'

/**
 * The link to hand out. The code stands after "#", which browsers never send, so it does not
 * reach any server log. It uses this website's own address, not the short-link domain: a
 * secret should not pass through another website.
 */
export function resetLinkUrl(token: string): string {
  return `${siteBase()}reset-password#${token}`
}

/** Everything that shows requests, links or their counts. */
export async function invalidateRecovery(queryClient: QueryClient) {
  await Promise.all(
    ['recovery-requests', 'recovery-summary', 'reset-links', 'admin-users', 'admin-summary'].map(
      (key) => queryClient.invalidateQueries({ queryKey: [key] }),
    ),
  )
}
