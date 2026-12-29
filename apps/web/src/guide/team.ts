import type { CurrentUser } from '@dashboard/shared'

/** Who sees the data team part: anyone who may edit in a workspace (administrators may edit in all). */
export function teamOf(user: CurrentUser | null | undefined) {
  const workspaces = (user?.workspaces ?? [])
    .filter((space) => space.role_code === 'EDITOR')
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name, 'id'))
  return { show: workspaces.length > 0, admin: Boolean(user?.is_admin), workspaces }
}
