import type { WorkspaceRole } from '@dashboard/shared'
import type { RequestIdVariables } from 'hono/request-id'

/** The signed-in user for this request, resolved from the session cookie. */
export interface AuthContext {
  userId: string
  email: string
  displayName: string
  preferredLocale: 'id' | 'en'
  /** SUPER_ADMIN: also manages the other administrators. */
  isSuperAdmin: boolean
  /** ADMIN or SUPER_ADMIN: every workspace, public pages, accounts and settings. */
  isAdmin: boolean
  sessionId: string
  csrfTokenHash: string
  /**
   * An administrator without two-step verification: signed in, but only the set-up, the own
   * account and signing out answer until it is on.
   */
  twoFactorMissing: boolean
}

/** Workspace of a workspace-scoped route, with the caller's effective role. */
export interface WorkspaceAccess {
  id: string
  code: string
  name: string
  /** Administrators act as EDITOR in every workspace. */
  role: WorkspaceRole
}

/** Hono environment shared by all routes. */
export interface AppEnv {
  Variables: RequestIdVariables & {
    auth: AuthContext | null
    workspace: WorkspaceAccess
    /** Proxies that add an address to X-Forwarded-For (PROXY_HOPS). */
    proxyHops: number
  }
}
