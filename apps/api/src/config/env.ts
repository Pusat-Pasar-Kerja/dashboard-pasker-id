import { dirname, isAbsolute, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import { KEY_BYTES } from '../data/connection-password.js'
import type { DbConfig } from '../db/pool.js'

const booleanFromString = z
  .enum(['true', 'false', '1', '0'])
  .transform((value) => value === 'true' || value === '1')

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_HOST: z.string().min(1).default('127.0.0.1'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(8790),
  LOG_REQUESTS: booleanFromString.optional(),
  DB_HOST: z.string().min(1).optional(),
  DB_PORT: z.coerce.number().int().min(1).max(65535).default(3306),
  DB_NAME: z.string().min(1).optional(),
  DB_USER: z.string().min(1).optional(),
  DB_PASSWORD: z.string().optional(),
  DB_POOL_SIZE: z.coerce.number().int().min(1).max(50).default(10),
  /** Comma-separated browser origins allowed to call mutating endpoints (CSRF defence). */
  ALLOWED_ORIGINS: z.string().optional(),
  COOKIE_SECURE: booleanFromString.optional(),
  SESSION_HOURS: z.coerce.number().int().min(1).max(72).default(12),
  SESSION_IDLE_MINUTES: z.coerce.number().int().min(5).max(1440).default(120),
  /** "Selalu login di perangkat ini": days a remembered session lasts; 0 = option off. */
  SESSION_REMEMBER_DAYS: z.coerce.number().int().min(0).max(90).default(30),
  /** Uploads and data snapshots, outside any web root. */
  STORAGE_DIR: z.string().min(1).optional(),
  /** Where `ops/dashboard.sh backup` writes; the health page only reads it. Empty = not set. */
  BACKUP_DIR: z.string().trim().optional(),
  /** The settings file the server starts with (see load-env.ts); backups sit beside its folder. */
  DASHBOARD_ENV_FILE: z.string().trim().optional(),
  /** Public address of the website, base path included (link previews, short links). */
  SITE_URL: z
    .url()
    .default('http://127.0.0.1:5183/dashboard/')
    .transform((value) => (value.endsWith('/') ? value : `${value}/`)),
  /**
   * Proxies in front of the API that add an address to X-Forwarded-For. 1 = only Apache; 2 =
   * a firewall that passes the visitor's address on, and then Apache.
   */
  PROXY_HOPS: z.coerce.number().int().min(1).max(5).default(1),
  /** The built website; the API serves its page for shared dashboards. */
  WEB_DIST: z.string().min(1).optional(),
  /** Memory for data snapshots, in megabytes. */
  DATA_CACHE_MB: z.coerce.number().int().min(64).max(16_384).default(512),
  /** Scheduled refreshes and the daily clean-up. */
  JOBS_ENABLED: booleanFromString.optional(),
  /**
   * Key that locks the passwords of data connections: 32 random bytes in base64. Empty = none
   * yet; the website then refuses to store a typed password. Not a SOURCE_ name on purpose, so
   * a connection can never ask for it.
   */
  CONNECTION_PASSWORD_KEY: z
    .string()
    .trim()
    .refine((value) => value === '' || keyBytes(value) !== null)
    .optional(),
})

/** 32 bytes from base64 (or base64url), or null when the text is anything else. */
function keyBytes(text: string): Buffer | null {
  if (!/^[A-Za-z0-9+/_-]{43}=?$/.test(text)) return null
  const bytes = Buffer.from(text, 'base64')
  return bytes.length === KEY_BYTES ? bytes : null
}

export interface AppConfig {
  nodeEnv: 'development' | 'test' | 'production'
  host: string
  port: number
  logRequests: boolean
  /** null = database not configured (health check only). */
  db: DbConfig | null
  allowedOrigins: string[]
  /** Secure cookies (HTTPS only). Always true in production. */
  cookieSecure: boolean
  sessionHours: number
  sessionIdleMinutes: number
  /** Days a "remember this device" session lasts; 0 = the option is hidden. */
  rememberDays: number
  storageDir: string
  /** The folder of the server's backups, or null when this machine has none set. */
  backupDir: string | null
  siteUrl: string
  proxyHops: number
  webDist: string
  dataCacheBytes: number
  jobsEnabled: boolean
  /**
   * Administrators work only after they set up two-step verification. Always on; only tests
   * that are not about it switch it off.
   */
  requireAdminTwoFactor: boolean
  /** Passwords of source databases, by the name a connection refers to. Never sent out. */
  sourceSecret(name: string): string | null
  /** The key for typed connection passwords, or null when the server has none yet. */
  connectionKey(): Buffer | null
}

/** Project root (apps/api/{src,dist}/config -> repo). Private files must never live inside it. */
const REPO_ROOT = fileURLToPath(new URL('../../../../', import.meta.url))

/** True when a path is inside the application (repository) folder. */
export const isInsideApp = (path: string) => isInside(path, REPO_ROOT)

function isInside(child: string, parent: string) {
  const rel = relative(resolve(parent), resolve(child))
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))
}

const LOOPBACK_HOSTS = new Set(['127.0.0.1', '::1', 'localhost'])

/**
 * BACKUP_DIR, or else `backups` in the data folder that holds the settings file
 * (<data folder>/config/api.env). The script of an older release starts the API without
 * BACKUP_DIR during the first update, and the page still finds the backups then.
 */
function backupDirOf(backupDir?: string, envFile?: string): string | null {
  if (backupDir) return resolve(backupDir)
  if (envFile) return resolve(dirname(resolve(envFile)), '..', 'backups')
  return null
}

/**
 * Parse and validate process environment. Fails fast with a readable message
 * (never echoing secret values) so misconfiguration is caught at boot.
 */
export function loadConfig(env: NodeJS.ProcessEnv): AppConfig {
  const parsed = EnvSchema.safeParse(env)
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => issue.path.join('.')).join(', ')
    throw new Error(`Invalid API environment configuration: ${fields}`)
  }
  const values = parsed.data

  // Production API must only listen on loopback; Apache reverse-proxies /api to it.
  if (values.NODE_ENV === 'production' && !LOOPBACK_HOSTS.has(values.API_HOST)) {
    throw new Error('In production API_HOST must be a loopback address (e.g. 127.0.0.1).')
  }

  let db: DbConfig | null = null
  if (values.DB_HOST) {
    const missing = (['DB_NAME', 'DB_USER', 'DB_PASSWORD'] as const).filter(
      (key) => values[key] === undefined || values[key] === '',
    )
    if (missing.length > 0) {
      throw new Error(`Invalid API environment configuration: ${missing.join(', ')}`)
    }
    db = {
      host: values.DB_HOST,
      port: values.DB_PORT,
      database: values.DB_NAME as string,
      user: values.DB_USER as string,
      password: values.DB_PASSWORD as string,
      connectionLimit: values.DB_POOL_SIZE,
    }
  }
  const allowedOrigins = (values.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/$/, ''))
    .filter(Boolean)
  if (values.NODE_ENV === 'production' && allowedOrigins.length === 0) {
    throw new Error('In production ALLOWED_ORIGINS must list the public site origin(s).')
  }
  if (values.NODE_ENV === 'production' && !db) {
    throw new Error(
      'In production the database settings (DB_HOST, DB_NAME, DB_USER, DB_PASSWORD) are required.',
    )
  }

  // On the server the repository sits under the Apache web root, so files stored inside it
  // could become downloadable without any permission check.
  const storageDir = resolve(values.STORAGE_DIR ?? resolve(REPO_ROOT, '.private-storage'))
  if (values.NODE_ENV === 'production') {
    if (!values.STORAGE_DIR || !isAbsolute(values.STORAGE_DIR)) {
      throw new Error('In production STORAGE_DIR must be an absolute path outside the web root.')
    }
    if (isInside(storageDir, REPO_ROOT)) {
      throw new Error('STORAGE_DIR must not be inside the application directory.')
    }
  }
  // Missing is allowed everywhere: connections that name a SOURCE_ setting keep working.
  const connectionKey = values.CONNECTION_PASSWORD_KEY
    ? keyBytes(values.CONNECTION_PASSWORD_KEY)
    : null

  return {
    nodeEnv: values.NODE_ENV,
    host: values.API_HOST,
    port: values.API_PORT,
    logRequests: values.LOG_REQUESTS ?? values.NODE_ENV === 'development',
    db,
    allowedOrigins:
      allowedOrigins.length > 0
        ? allowedOrigins
        : ['http://127.0.0.1:5183', 'http://localhost:5183'],
    cookieSecure: values.NODE_ENV === 'production' ? true : (values.COOKIE_SECURE ?? false),
    sessionHours: values.SESSION_HOURS,
    sessionIdleMinutes: values.SESSION_IDLE_MINUTES,
    rememberDays: values.SESSION_REMEMBER_DAYS,
    storageDir,
    backupDir: backupDirOf(values.BACKUP_DIR, values.DASHBOARD_ENV_FILE),
    siteUrl: values.SITE_URL,
    proxyHops: values.PROXY_HOPS,
    webDist: resolve(values.WEB_DIST ?? resolve(REPO_ROOT, 'apps/web/dist')),
    dataCacheBytes: values.DATA_CACHE_MB * 1024 * 1024,
    jobsEnabled: values.JOBS_ENABLED ?? values.NODE_ENV !== 'test',
    // Not a setting: no server can let its administrators work without it.
    requireAdminTwoFactor: true,
    // Only names that start with SOURCE_: a connection can never point at DB_PASSWORD.
    sourceSecret: (name) =>
      /^SOURCE_[A-Z0-9_]{2,50}$/.test(name) && env[name] ? (env[name] as string) : null,
    // A function, so the key never shows up when the settings are printed or serialised.
    connectionKey: () => (connectionKey ? Buffer.from(connectionKey) : null),
  }
}
