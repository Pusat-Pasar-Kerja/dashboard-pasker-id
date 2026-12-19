import { DEFAULT_LOCALE } from '@dashboard/shared'

/** Public, non-secret settings of the web app. Everything here ships to the browser. */
export const webEnv = {
  /** Same address as the site itself, e.g. /dashboard/api/v1 (Apache hands it to the API). */
  apiBaseUrl: `${import.meta.env.BASE_URL}api/v1`,
  defaultLocale: DEFAULT_LOCALE,
}

/** Where the app lives for the router: "/dashboard" (no slash at the end), or "/". */
export const ROUTER_BASE = import.meta.env.BASE_URL.replace(/\/+$/, '') || '/'
