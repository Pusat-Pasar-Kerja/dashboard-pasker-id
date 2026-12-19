import type { QueryClient } from '@tanstack/react-query'

const again = (client: QueryClient, keys: string[]) => {
  for (const key of keys) void client.invalidateQueries({ queryKey: [key] })
}

/** Pages that show public links or what the public sees. */
export const refreshLinks = (client: QueryClient) =>
  again(client, ['shares', 'content', 'content-item', 'public'])

/** After an answer to a request: what is public changes and one request less is waiting. */
export const refreshRequests = (client: QueryClient) => {
  again(client, ['requests', 'admin-summary', 'workspace', 'workspaces'])
  refreshLinks(client)
}

/**
 * Workspaces stand in the menu, the profile and behind every public link, so a change is
 * looked up again in all those places.
 */
export const refreshSpaces = (client: QueryClient) => {
  again(client, ['workspaces', 'workspace', 'me', 'admin-users'])
  refreshLinks(client)
}

export const refreshConnections = (client: QueryClient) =>
  again(client, ['admin-connections', 'connections'])
