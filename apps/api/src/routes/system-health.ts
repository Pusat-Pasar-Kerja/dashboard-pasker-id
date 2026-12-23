import { Hono } from 'hono'
import { requireAdmin } from '../auth/middleware.js'
import type { Services } from '../services.js'
import { systemHealth } from '../system/health.js'
import type { AppEnv } from '../types.js'

/** GET /admin/system-health: for administrators only, and it never changes anything. */
export function systemHealthRoutes(services: Services, version: string) {
  const routes = new Hono<AppEnv>()
  routes.get('/', async (c) => {
    requireAdmin(c)
    return c.json(await systemHealth(services, version))
  })
  return routes
}
