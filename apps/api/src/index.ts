import { serve } from '@hono/node-server'
import { createApp } from './app.js'
import { loadConfig } from './config/env.js'
import { loadEnvironment } from './config/load-env.js'
import { failInterrupted, startJobs } from './data/jobs.js'
import { createPool, pingDatabase } from './db/pool.js'
import { runRetention } from './maintenance/retention.js'
import { createServices } from './services.js'
import { createSettingsService } from './settings/service.js'

// DASHBOARD_ENV_FILE on the server (outside the web root); apps/api/.env in development.
loadEnvironment()

const config = loadConfig(process.env)
const pool = config.db ? createPool(config.db) : null
const settings = createSettingsService(pool, config)
const services = pool ? createServices(config, pool, settings) : null

let stopJobs = () => {}
if (services) {
  await services.storage.init()
  // A database that is still starting must not keep the API from answering /health.
  await failInterrupted(services).catch(services.logError)
  // Files of detail rows that were being made when the server stopped are made again.
  await services.exports.resume().catch(services.logError)
  if (config.jobsEnabled) {
    stopJobs = startJobs(services, async () =>
      runRetention(services.pool, services.storage, await settings.get()),
    )
  }
}

const app = createApp({
  services,
  logRequests: config.logRequests,
  checkDatabase: pool ? () => pingDatabase(pool) : undefined,
})

const server = serve({ fetch: app.fetch, hostname: config.host, port: config.port }, (info) => {
  console.log(
    `[dashboard-api] listening on http://${info.address}:${info.port} (${config.nodeEnv})`,
  )
})

function shutdown(signal: string) {
  console.log(`[dashboard-api] ${signal} received, shutting down`)
  stopJobs()
  server.close(() => {
    // Let a refresh that is being stored finish before the pool closes.
    void (
      services
        ? Promise.all([services.refresher.idle(), services.exports.idle()])
        : Promise.resolve()
    )
      .then(() => pool?.end())
      .finally(() => process.exit(0))
  })
}

// One forgotten promise must not take the website down with it; the log says which one it was.
process.on('unhandledRejection', (reason) => {
  console.error('[dashboard-api] unhandled rejection', reason)
})

process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))
