import { useParams } from 'react-router'
import { useCurrentUser, useWorkspace } from './queries'

/** The workspace in the address and what the signed-in person may do there. */
export function useSpace() {
  const code = (useParams().code ?? '').toUpperCase()
  const me = useCurrentUser()
  const workspace = useWorkspace(code)
  return {
    code,
    workspace,
    isAdmin: Boolean(me.data?.is_admin),
    /** Administrators act as editors everywhere; an archived workspace is read-only. */
    canEdit: workspace.data?.role_code === 'EDITOR' && !workspace.data.is_archived,
  }
}
