import {
  API_BASE_PATH,
  CONTENT_FILE_LIMITS,
  PUBLIC_SITE_SETTING_KEYS,
  REQUEST_ID_HEADER,
  type PublicSiteSettings,
  type SiteSettings,
} from '@dashboard/shared'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { logger } from 'hono/logger'
import { requestId } from 'hono/request-id'
import { secureHeaders } from 'hono/secure-headers'
import { csrfMiddleware, requireAuth, sessionMiddleware } from './auth/middleware.js'
import { PublicShares } from './content/shares.js'
import type { DatabaseHealth } from './db/pool.js'
import {
  AppError,
  consoleErrorLogger,
  createErrorHandler,
  errorBody,
  type ErrorLogger,
} from './lib/errors.js'
import { readAppVersion } from './lib/version.js'
import { adminRoutes } from './routes/admin.js'
import { authRoutes } from './routes/auth.js'
import { contentRoutes } from './routes/content.js'
import { datasetRoutes } from './routes/datasets.js'
import { fileRoutes } from './routes/files.js'
import { healthRoutes } from './routes/health.js'
import { pageRoutes } from './routes/pages.js'
import { publicRoutes } from './routes/public.js'
import { rowRequestRoutes } from './routes/row-requests.js'
import { recoveryAdminRoutes, recoveryPublicRoutes } from './routes/recovery.js'
import { sqlLabRoutes } from './routes/sql-lab.js'
import { systemHealthRoutes } from './routes/system-health.js'
import { trashRoutes } from './routes/trash.js'
import { twoFactorAdminRoutes, twoFactorRoutes } from './routes/two-factor.js'
import { listWorkspaces, memberRoutes, workspaceAdminRoutes } from './routes/workspaces.js'
import type { Services } from './services.js'
import type { AppEnv } from './types.js'
import { workspaceMiddleware } from './workspaces/access.js'

export interface AppDeps {
  /** null = no database: only /health is served, everything else answers 503. */
  services: Services | null
  logRequests?: boolean
  version?: string
  logError?: ErrorLogger
  checkDatabase?: () => Promise<DatabaseHealth>
}

function publicSettings(all: SiteSettings): PublicSiteSettings {
  return Object.fromEntries(
    PUBLIC_SITE_SETTING_KEYS.map((key) => [key, all[key]]),
  ) as PublicSiteSettings
}

/** Files stream to disk with a limit of their own (files/receive.ts). */
const UPLOAD_PATH = /\/workspaces\/[^/]+\/(uploads|files)\/?$/
/** A content file arrives as text inside JSON, pictures included (content/transfer.ts). */
const IMPORT_PATH = /\/workspaces\/[^/]+\/imports(\/preview)?\/?$/

export function createApp({
  services,
  logRequests = false,
  version = readAppVersion(),
  logError = consoleErrorLogger,
  checkDatabase = async () => 'not_configured',
}: AppDeps) {
  const app = new Hono<AppEnv>()

  // Correlation id: reuses a safe incoming X-Request-Id or makes one; echoed in the response.
  app.use('*', requestId({ headerName: REQUEST_ID_HEADER }))
  if (logRequests) app.use('*', logger())

  const api = new Hono<AppEnv>()
  // https ends at the firewall in front of the server, which decides about HSTS for the whole
  // domain; one application must not switch it on for every subdomain by itself.
  api.use('*', secureHeaders({ strictTransportSecurity: false }))
  api.route('/health', healthRoutes(version, checkDatabase))

  if (services) {
    const { pool, config, settings } = services
    const shares = new PublicShares(services)

    api.use('*', async (c, next) => {
      c.set('proxyHops', config.proxyHops)
      await next()
    })
    const jsonLimit = bodyLimit({ maxSize: 1024 * 1024 })
    // Inside JSON a quote or a line end of the file takes two characters; the size of the file
    // itself is checked exactly once it has arrived.
    const importLimit = bodyLimit({ maxSize: CONTENT_FILE_LIMITS.bytes * 2 + 64 * 1024 })
    api.use('*', (c, next) => {
      if (c.req.method !== 'POST') return jsonLimit(c, next)
      if (UPLOAD_PATH.test(c.req.path)) return next()
      return (IMPORT_PATH.test(c.req.path) ? importLimit : jsonLimit)(c, next)
    })
    // A visitor only sends a handful of choices.
    api.use('/public/*', bodyLimit({ maxSize: 64 * 1024 }))
    api.use('*', sessionMiddleware(pool, config, settings))
    api.use('*', csrfMiddleware(config))
    api.use('*', async (c, next) => {
      await next()
      // Answers are private and current; only pictures say otherwise themselves.
      if (!c.res.headers.has('Cache-Control')) c.header('Cache-Control', 'no-store')
    })

    api.get('/settings/public', async (c) => c.json(publicSettings(await settings.get())))
    api.route('/', authRoutes(pool, config, settings))
    api.route('/', twoFactorRoutes(pool, config, settings))
    api.route('/', recoveryPublicRoutes(pool))
    api.route('/public', publicRoutes(services, shares))

    api.get('/workspaces', async (c) => c.json(await listWorkspaces(pool, requireAuth(c))))
    api.use('/workspaces/:code/*', workspaceMiddleware(pool))
    for (const routes of [
      memberRoutes(services),
      datasetRoutes(services),
      fileRoutes(services),
      sqlLabRoutes(services),
      trashRoutes(services),
      contentRoutes(services, shares),
    ]) {
      api.route('/workspaces/:code', routes)
    }

    api.route('/', rowRequestRoutes(services))
    api.route('/admin', adminRoutes(services, shares))
    api.route('/admin', recoveryAdminRoutes(pool, settings))
    api.route('/admin', twoFactorAdminRoutes(pool))
    api.route('/admin/workspaces', workspaceAdminRoutes(services, shares))
    api.route('/admin/system-health', systemHealthRoutes(services, version))

    app.route('/page', pageRoutes(services, shares))
  } else {
    api.all('*', () => {
      throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Database is not configured.')
    })
  }

  app.route(API_BASE_PATH, api)

  app.notFound((c) => c.json(errorBody(c, 'NOT_FOUND'), 404))
  app.onError(createErrorHandler(logError))

  return app
}

export type App = ReturnType<typeof createApp>
