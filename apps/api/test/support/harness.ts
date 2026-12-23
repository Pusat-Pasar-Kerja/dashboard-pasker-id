import type { WorkspaceRole } from '@dashboard/shared'
import type { Pool } from 'mysql2/promise'
import { existsSync, mkdirSync, mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApp } from '../../src/app.js'
import { hashPassword } from '../../src/auth/passwords.js'
import { cookieNames } from '../../src/auth/sessions.js'
import { loadConfig, type AppConfig } from '../../src/config/env.js'
import { createPool } from '../../src/db/pool.js'
import { execute, insertedId } from '../../src/db/tx.js'
import { createServices } from '../../src/services.js'
import { createSettingsService } from '../../src/settings/service.js'
import { TEST_DATABASE } from './global-setup.js'

/** Shared integration-test harness: real app + real (local, throwaway) database. */
const envFile = new URL('../../.env', import.meta.url)
if (existsSync(envFile)) process.loadEnvFile(envFile)

export const ORIGIN = 'http://127.0.0.1:5183'

/** Files of the tests live on the repo drive (git-ignored), cleared by global-setup. */
export const TEST_STORAGE = fileURLToPath(
  new URL('../../../../.private-storage/test/', import.meta.url),
)

export function testConfig(): AppConfig {
  const config = loadConfig({
    ...process.env,
    NODE_ENV: 'test',
    DB_NAME: TEST_DATABASE,
    ALLOWED_ORIGINS: ORIGIN,
    LOG_REQUESTS: 'false',
    // The "source database" of the tests is the throwaway database itself.
    SOURCE_TEST_PASSWORD: process.env.DB_PASSWORD,
  })
  if (!config.db || !['127.0.0.1', 'localhost'].includes(config.db.host)) {
    throw new Error('Integration tests need the local database settings in apps/api/.env')
  }
  return config
}

/** Real app + pool, with a throwaway folder for files. */
export async function createHarness(
  options: {
    /**
     * Administrators must set up two-step verification before they work, as on every server.
     * Off by default, so tests about other things sign administrators in with a password.
     */
    adminTwoFactor?: boolean
    /** The server key for sealed values; the one in apps/api/.env when left out. */
    connectionKey?: Buffer | null
  } = {},
) {
  mkdirSync(TEST_STORAGE, { recursive: true })
  const key = options.connectionKey
  const config: AppConfig = {
    ...testConfig(),
    storageDir: mkdtempSync(join(TEST_STORAGE, 'run-')),
    requireAdminTwoFactor: options.adminTwoFactor ?? false,
  }
  if (key !== undefined) config.connectionKey = () => (key ? Buffer.from(key) : null)
  const pool: Pool = createPool(config.db!)
  const settings = createSettingsService(pool, config)
  const errors: unknown[] = []
  const services = createServices(config, pool, settings, (error) => errors.push(error))
  await services.storage.init()
  const app = createApp({ services, logError: (_id, error) => errors.push(error) })
  return { config, pool, settings, services, app, errors }
}

export type Harness = Awaited<ReturnType<typeof createHarness>>

let counter = 0
/** Unique suffix so tests never collide (codes and e-mails are unique in the schema). */
export function unique(prefix: string): string {
  counter += 1
  return `${prefix}${Date.now().toString(36)}${counter}`.toUpperCase()
}

export const PASSWORD = 'Correct-Horse-Battery-9'

export async function createUser(
  pool: Pool,
  options: {
    name?: string
    superAdmin?: boolean
    siteAdmin?: boolean
    active?: boolean
    password?: string
  } = {},
): Promise<{ id: string; email: string; password: string }> {
  const email = `${unique('u').toLowerCase()}@test.invalid`
  const password = options.password ?? PASSWORD
  const result = await execute(
    pool,
    `INSERT INTO users (display_name, email, password_hash, auth_provider, is_active)
     VALUES (?, ?, ?, 'LOCAL', ?)`,
    [
      options.name ?? 'Test User',
      email,
      await hashPassword(password),
      options.active === false ? 0 : 1,
    ],
  )
  const id = insertedId(result)
  if (options.superAdmin || options.siteAdmin) {
    await execute(pool, 'INSERT INTO user_system_roles (user_id, role_code) VALUES (?, ?)', [
      id,
      options.superAdmin ? 'SUPER_ADMIN' : 'ADMIN',
    ])
  }
  return { id, email, password }
}

export async function createWorkspace(pool: Pool, code = unique('W')) {
  const result = await execute(
    pool,
    'INSERT INTO workspaces (workspace_code, name) VALUES (?, ?)',
    [code, `Ruang ${code}`],
  )
  return { id: insertedId(result), code }
}

export async function addMember(
  pool: Pool,
  workspaceId: string,
  userId: string,
  role: WorkspaceRole,
) {
  await execute(
    pool,
    'INSERT INTO workspace_members (workspace_id, user_id, role_code) VALUES (?, ?, ?)',
    [workspaceId, userId, role],
  )
}

/** Minimal browser-like client: keeps cookies and sends the CSRF header + Origin. */
export class Client {
  readonly cookies = new Map<string, string>()

  constructor(private readonly harness: Harness) {}

  private headers(extra: Record<string, string> = {}): Record<string, string> {
    const headers: Record<string, string> = { Origin: ORIGIN, ...extra }
    if (this.cookies.size > 0) {
      headers.Cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ')
    }
    const csrf = this.cookies.get(cookieNames(this.harness.config.cookieSecure).csrf)
    if (csrf && !('X-CSRF-Token' in extra)) headers['X-CSRF-Token'] = csrf
    return headers
  }

  async request(
    method: string,
    path: string,
    body?: unknown,
    extraHeaders: Record<string, string> = {},
  ) {
    const headers = this.headers(extraHeaders)
    if (body !== undefined) headers['Content-Type'] = 'application/json'
    const res = await this.harness.app.request(`/api/v1${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    for (const cookie of res.headers.getSetCookie()) {
      const [pair] = cookie.split(';')
      const [name, ...rest] = (pair ?? '').split('=')
      const value = rest.join('=')
      if (!name) continue
      if (value === '' || /max-age=0/i.test(cookie)) this.cookies.delete(name.trim())
      else this.cookies.set(name.trim(), value)
    }
    const text = await res.text()
    const json = text ? (JSON.parse(text) as unknown) : null
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- loose JSON in tests
    return { status: res.status, json: json as any, headers: res.headers }
  }

  get(path: string) {
    return this.request('GET', path)
  }
  post(path: string, body: unknown = {}) {
    return this.request('POST', path, body)
  }
  put(path: string, body: unknown) {
    return this.request('PUT', path, body)
  }
  patch(path: string, body: unknown) {
    return this.request('PATCH', path, body)
  }
  delete(path: string) {
    return this.request('DELETE', path)
  }

  /** One file as a multipart upload (field name "file"). */
  async upload(
    path: string,
    file: { name: string; data: Uint8Array | string },
    fields: Record<string, string> = {},
  ) {
    const form = new FormData()
    for (const [key, value] of Object.entries(fields)) form.append(key, value)
    form.append('file', new Blob([file.data as string]), file.name)
    const res = await this.harness.app.request(`/api/v1${path}`, {
      method: 'POST',
      headers: this.headers(),
      body: form,
    })
    const text = await res.text()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- loose JSON in tests
    return { status: res.status, json: (text ? JSON.parse(text) : null) as any }
  }

  /** Raw answer for files and pages: status, headers and bytes. */
  async raw(
    path: string,
    init: { method?: string; body?: unknown; headers?: Record<string, string> } = {},
  ) {
    const headers = this.headers(init.headers)
    if (init.body !== undefined) headers['Content-Type'] = 'application/json'
    const res = await this.harness.app.request(path, {
      method: init.method ?? 'GET',
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    })
    const bytes = Buffer.from(await res.arrayBuffer())
    return { status: res.status, headers: res.headers, bytes, text: bytes.toString('utf8') }
  }

  async login(email: string, password = PASSWORD) {
    const res = await this.post('/auth/login', { email, password })
    if (res.status !== 200) throw new Error(`login failed: ${res.status}`)
    return res
  }
}

/** A signed-in client with a fresh account. */
export async function signedIn(harness: Harness, options: Parameters<typeof createUser>[1] = {}) {
  const user = await createUser(harness.pool, options)
  const client = new Client(harness)
  await client.login(user.email)
  return { client, user }
}
