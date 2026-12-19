/**
 * Run the clean-up once, from the server shell (the API also runs it every day).
 *
 *   npm run maintenance -w @dashboard/api -- --dry-run   show what would go
 *   npm run maintenance -w @dashboard/api                remove it
 *
 * Uses the same settings file as the API.
 */
import { loadConfig } from '../config/env.js'
import { loadEnvironment } from '../config/load-env.js'
import { createPool } from '../db/pool.js'
import { PrivateStorage } from '../files/storage.js'
import { createSettingsService } from '../settings/service.js'
import { runRetention } from './retention.js'

loadEnvironment()
const config = loadConfig(process.env)
if (!config.db) {
  console.error('[maintenance] database settings are missing')
  process.exit(1)
}
const pool = createPool(config.db)
try {
  const report = await runRetention(
    pool,
    new PrivateStorage(config.storageDir),
    await createSettingsService(pool, config).get(),
    { dryRun: process.argv.includes('--dry-run') },
  )
  console.log(JSON.stringify(report, null, 2))
} finally {
  await pool.end()
}
