import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { isInsideApp } from './env.js'

/**
 * Load private settings before the config is parsed.
 *
 * - `DASHBOARD_ENV_FILE=/path/api.env` (the server setup, see docs/deploy): explicit file.
 * - otherwise `./.env` in the working directory (local development convenience).
 *
 * In production the file holding database credentials must live OUTSIDE the application
 * folder: on the server that folder sits under the Apache web root.
 */
export function loadEnvironment(env: NodeJS.ProcessEnv = process.env): string | null {
  const explicit = env.DASHBOARD_ENV_FILE
  const file = explicit ? resolve(explicit) : existsSync('.env') ? resolve('.env') : null
  if (!file) return null
  if (!existsSync(file)) throw new Error(`Environment file not found: ${file}`)
  process.loadEnvFile(file)
  if (process.env.NODE_ENV === 'production' && isInsideApp(file)) {
    throw new Error(
      'In production the environment file must be outside the application folder ' +
        '(it is under the public web root). Set DASHBOARD_ENV_FILE to its new location.',
    )
  }
  return file
}
