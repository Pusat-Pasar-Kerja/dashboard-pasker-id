import type { CurrentUser } from '@dashboard/shared'

/** The first page after signing in: the only workspace someone has, or the list of them. */
export function homeOf(user: CurrentUser | null | undefined): string {
  if (!user) return '/'
  const [only, second] = user.workspaces
  return only && !second ? `/ruang/${only.workspace_code}` : '/ruang'
}

/** Where the administration opens, as the header and the account menu lead there too. */
export const ADMIN_HOME = '/admin/pengajuan'

/** Address of a page inside a workspace. */
export const spacePath = (code: string, page = '') =>
  `/ruang/${encodeURIComponent(code)}${page ? `/${page}` : ''}`
