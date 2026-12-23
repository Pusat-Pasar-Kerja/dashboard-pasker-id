import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { loadConfig } from '../src/config/env.js'
import { loadEnvironment } from '../src/config/load-env.js'

const REPO = fileURLToPath(new URL('../../../', import.meta.url))

const DB_ENV = {
  DB_HOST: '127.0.0.1',
  DB_PORT: '3307',
  DB_NAME: 'dashboard',
  DB_USER: 'dashboard_dev',
  DB_PASSWORD: 'local-only',
}

const PROD = {
  NODE_ENV: 'production',
  ALLOWED_ORIGINS: 'https://dashboard.example',
  STORAGE_DIR: '/var/lib/dashboard/storage',
  ...DB_ENV,
}

describe('loadConfig', () => {
  it('applies safe local defaults without a database', () => {
    expect(loadConfig({})).toEqual({
      nodeEnv: 'development',
      host: '127.0.0.1',
      port: 8790,
      logRequests: true,
      db: null,
      allowedOrigins: ['http://127.0.0.1:5183', 'http://localhost:5183'],
      cookieSecure: false,
      sessionHours: 12,
      sessionIdleMinutes: 120,
      rememberDays: 30,
      storageDir: expect.stringMatching(/\.private-storage$/),
      backupDir: null,
      siteUrl: 'http://127.0.0.1:5183/dashboard/',
      proxyHops: 1,
      webDist: expect.stringMatching(/apps[\\/]web[\\/]dist$/),
      dataCacheBytes: 512 * 1024 * 1024,
      jobsEnabled: true,
      requireAdminTwoFactor: true,
      sourceSecret: expect.any(Function),
      connectionKey: expect.any(Function),
    })
  })

  it('rejects an invalid port without echoing values', () => {
    expect(() => loadConfig({ API_PORT: 'abc' })).toThrow(/API_PORT/)
  })

  it('refuses to bind the production API to a public interface', () => {
    expect(() => loadConfig({ ...PROD, API_HOST: '0.0.0.0' })).toThrow(/loopback/)
    expect(loadConfig({ ...PROD, API_HOST: '127.0.0.1' }).host).toBe('127.0.0.1')
  })

  it('parses database settings and requires all of them once DB_HOST is set', () => {
    expect(loadConfig(DB_ENV).db).toEqual({
      host: '127.0.0.1',
      port: 3307,
      database: 'dashboard',
      user: 'dashboard_dev',
      password: 'local-only',
      connectionLimit: 10,
    })
    const error = (() => {
      try {
        loadConfig({ DB_HOST: '127.0.0.1', DB_USER: 'x', DB_PASSWORD: 'secret-value' })
      } catch (e) {
        return e as Error
      }
    })()
    expect(error?.message).toMatch(/DB_NAME/)
    expect(error?.message).not.toContain('secret-value')
  })

  it('requires a database and explicit allowed origins in production, with secure cookies', () => {
    expect(() =>
      loadConfig({ NODE_ENV: 'production', ALLOWED_ORIGINS: 'https://x.example' }),
    ).toThrow(/DB_HOST/)
    expect(() => loadConfig({ NODE_ENV: 'production', ...DB_ENV })).toThrow(/ALLOWED_ORIGINS/)
    const prod = loadConfig({ ...PROD, COOKIE_SECURE: 'false' })
    expect(prod.cookieSecure).toBe(true)
    expect(prod.allowedOrigins).toEqual(['https://dashboard.example'])
  })

  it('keeps production files outside the application (web root) directory', () => {
    const { STORAGE_DIR: _omit, ...withoutStorage } = PROD
    expect(() => loadConfig(withoutStorage)).toThrow(/STORAGE_DIR/)
    expect(() => loadConfig({ ...PROD, STORAGE_DIR: 'storage' })).toThrow(/absolute/)
    expect(() => loadConfig({ ...PROD, STORAGE_DIR: join(REPO, 'files') })).toThrow(
      /application directory/,
    )
    expect(loadConfig(PROD).storageDir).toMatch(/dashboard[\\/]storage$/)
  })

  it('hands out source passwords only for names that start with SOURCE_', () => {
    const config = loadConfig({ SOURCE_INDUK_PASSWORD: 'contoh', DB_PASSWORD: 'rahasia' })
    expect(config.sourceSecret('SOURCE_INDUK_PASSWORD')).toBe('contoh')
    expect(config.sourceSecret('SOURCE_TIDAK_ADA')).toBeNull()
    expect(config.sourceSecret('DB_PASSWORD')).toBeNull()
  })

  it('reads the key for connection passwords, and starts without one', () => {
    const made = Buffer.alloc(32, 7)
    expect(
      loadConfig({ CONNECTION_PASSWORD_KEY: made.toString('base64') }).connectionKey(),
    ).toEqual(made)
    expect(
      loadConfig({ CONNECTION_PASSWORD_KEY: ` ${made.toString('base64url')}\n` }).connectionKey(),
    ).toEqual(made)
    expect(loadConfig({}).connectionKey()).toBeNull()
    expect(loadConfig({ ...PROD, CONNECTION_PASSWORD_KEY: '' }).connectionKey()).toBeNull()
    // A key never travels along when the settings are written out.
    const config = loadConfig({ CONNECTION_PASSWORD_KEY: made.toString('base64') })
    expect(JSON.stringify(config)).not.toContain(made.toString('base64'))
  })

  it('refuses a key that is not 32 bytes, without echoing it', () => {
    for (const bad of [
      Buffer.alloc(16, 1).toString('base64'),
      Buffer.alloc(48, 1).toString('base64'),
      'kunci-contoh-yang-bukan-base64-dan-terlalu-panjang!',
    ]) {
      const error = (() => {
        try {
          loadConfig({ CONNECTION_PASSWORD_KEY: bad })
        } catch (e) {
          return e as Error
        }
      })()
      expect(error?.message, bad).toMatch(/CONNECTION_PASSWORD_KEY/)
      expect(error?.message).not.toContain(bad)
    }
  })

  it('runs its scheduled work everywhere except in tests', () => {
    expect(loadConfig({ NODE_ENV: 'development' }).jobsEnabled).toBe(true)
    expect(loadConfig({ NODE_ENV: 'test' }).jobsEnabled).toBe(false)
    expect(loadConfig({ JOBS_ENABLED: 'false' }).jobsEnabled).toBe(false)
  })

  it('counts the proxies in front of it, and refuses nonsense', () => {
    expect(loadConfig({ PROXY_HOPS: '2' }).proxyHops).toBe(2)
    for (const bad of ['0', '-1', 'satu', '1.5']) {
      expect(() => loadConfig({ PROXY_HOPS: bad }), bad).toThrow(/PROXY_HOPS/)
    }
  })

  it('always knows the address of the website with its final slash', () => {
    expect(loadConfig({ SITE_URL: 'https://contoh.id/dashboard' }).siteUrl).toBe(
      'https://contoh.id/dashboard/',
    )
    expect(() => loadConfig({ SITE_URL: 'bukan alamat' })).toThrow(/SITE_URL/)
  })

  it('finds the backups by BACKUP_DIR, or beside the folder of the settings file', () => {
    expect(loadConfig({ BACKUP_DIR: join('contoh', 'cadangan') }).backupDir).toBe(
      resolve('contoh', 'cadangan'),
    )
    // The script of an older release passes only the settings file.
    const envFile = join('contoh-data', 'config', 'api.env')
    expect(loadConfig({ DASHBOARD_ENV_FILE: envFile }).backupDir).toBe(
      resolve('contoh-data', 'backups'),
    )
    expect(
      loadConfig({ BACKUP_DIR: join('lain', 'backups'), DASHBOARD_ENV_FILE: envFile }).backupDir,
    ).toBe(resolve('lain', 'backups'))
    // An empty line in the settings file counts as not set, and never stops the start.
    expect(loadConfig({ BACKUP_DIR: '', DASHBOARD_ENV_FILE: ' ' }).backupDir).toBeNull()
    expect(loadConfig({ ...PROD }).backupDir).toBeNull()
  })
})

describe('environment file location', () => {
  it('refuses a production env file inside the application folder', () => {
    const dir = join(REPO, '.private-storage', 'test')
    mkdirSync(dir, { recursive: true })
    const file = join(dir, 'inside-repo.env')
    writeFileSync(file, 'NODE_ENV=production\n')
    const before = process.env.NODE_ENV
    // Variables already set win over the file (as on the server), so start without one.
    delete process.env.NODE_ENV
    try {
      expect(() => loadEnvironment({ DASHBOARD_ENV_FILE: file })).toThrow(
        /outside the application folder/,
      )
    } finally {
      process.env.NODE_ENV = before
      rmSync(file, { force: true })
    }
    expect(() => loadEnvironment({ DASHBOARD_ENV_FILE: join(dir, 'missing.env') })).toThrow(
      /not found/,
    )
  })
})
