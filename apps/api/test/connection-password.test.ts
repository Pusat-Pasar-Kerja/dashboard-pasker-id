import {
  connectionCreateSchema,
  connectionUpdateSchema,
  type MariadbConfig,
} from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import { loadConfig } from '../src/config/env.js'
import { openPassword, passwordBinding, sealPassword } from '../src/data/connection-password.js'
import { withoutPassword } from '../src/data/mariadb.js'
import { DataProblem } from '../src/data/raw.js'
import { sourceAccess } from '../src/data/refresh.js'
import type { Db } from '../src/db/tx.js'
import { redact } from '../src/lib/audit.js'

/** Made-up keys and passwords only. */
const KEY = Buffer.alloc(32, 11)
const OTHER_KEY = Buffer.alloc(32, 12)
const PASSWORD = 'Contoh Sandi #1 ü'
/** The name of a setting in api.env, not a password; named once so it is not taken for one. */
const ENV_NAME = 'SOURCE_CONTOH'
const TYPED_AT = '2026-12-22T03:00:00.000Z'
const SOURCE: MariadbConfig = {
  host: 'db.contoh.test',
  port: 3306,
  database: 'sumber',
  user: 'pembaca',
  tls: false,
  allow_sql: false,
  timeout_seconds: 60,
}
const HERE = passwordBinding(SOURCE)
/** The rule database/migrations/0004 puts on the column. */
const STORED_FORM = /^v[0-9]+[.][A-Za-z0-9_-]+[.][A-Za-z0-9_-]+[.][A-Za-z0-9_-]+$/

/** Changes the first character of one part (the last one may only hold padding bits). */
function tamper(stored: string, part: number): string {
  const parts = stored.split('.')
  const text = parts[part] as string
  parts[part] = `${text.startsWith('A') ? 'B' : 'A'}${text.slice(1)}`
  return parts.join('.')
}

describe('a stored connection password', () => {
  it('opens again with the same key, spaces and all', () => {
    const stored = sealPassword(PASSWORD, KEY, HERE)
    expect(openPassword(stored, KEY, HERE)).toBe(PASSWORD)
    expect(stored).toMatch(STORED_FORM)
    expect(stored).not.toContain(PASSWORD)
    expect(stored).not.toContain(Buffer.from(PASSWORD).toString('base64url'))
  })

  it('does not open with another key', () => {
    expect(openPassword(sealPassword(PASSWORD, KEY, HERE), OTHER_KEY, HERE)).toBeNull()
  })

  it('does not open once any part of it was changed', () => {
    const stored = sealPassword(PASSWORD, KEY, HERE)
    for (const part of [1, 2, 3]) expect(openPassword(tamper(stored, part), KEY, HERE)).toBeNull()
    expect(openPassword(stored.replace(/^v1/, 'v2'), KEY, HERE)).toBeNull()
    expect(openPassword(`${stored}.lagi`, KEY, HERE)).toBeNull()
    expect(openPassword(stored.split('.').slice(0, 3).join('.'), KEY, HERE)).toBeNull()
    expect(openPassword('rahasia-biasa', KEY, HERE)).toBeNull()
    expect(openPassword('', KEY, HERE)).toBeNull()
  })

  it('gets a new random start every time', () => {
    const first = sealPassword(PASSWORD, KEY, HERE)
    const second = sealPassword(PASSWORD, KEY, HERE)
    expect(first).not.toBe(second)
    expect(first.split('.')[1]).not.toBe(second.split('.')[1])
    expect(Buffer.from(first.split('.')[1] as string, 'base64url')).toHaveLength(12)
    expect(Buffer.from(first.split('.')[2] as string, 'base64url')).toHaveLength(16)
    expect(openPassword(first, KEY, HERE)).toBe(PASSWORD)
    expect(openPassword(second, KEY, HERE)).toBe(PASSWORD)
  })

  it('only opens for the server and account it was typed for', () => {
    const stored = sealPassword(PASSWORD, KEY, HERE)
    for (const elsewhere of [
      { host: 'penyadap.contoh.test' },
      { port: 3307 },
      { database: 'lain' },
      { user: 'admin' },
    ]) {
      expect(openPassword(stored, KEY, passwordBinding({ ...SOURCE, ...elsewhere }))).toBeNull()
    }
    // Capitals in a host name change nothing; the other settings do not count.
    const same = { ...SOURCE, host: 'DB.Contoh.Test', tls: true, allow_sql: true }
    expect(openPassword(stored, KEY, passwordBinding(same))).toBe(PASSWORD)
  })

  it('fits its column, also for the longest password', () => {
    const longest = 'ā'.repeat(200)
    const stored = sealPassword(longest, KEY, HERE)
    expect(stored.length).toBeLessThanOrEqual(1000)
    expect(openPassword(stored, KEY, HERE)).toBe(longest)
  })

  it('is never stored empty', () => {
    expect(() => sealPassword('', KEY, HERE)).toThrow()
  })
})

/** A database that answers the one question sourceAccess() asks. */
const oneRow = (row: Record<string, unknown>) =>
  ({ query: () => Promise.resolve([[row]]) }) as unknown as Db

const row = (parts: Record<string, unknown>) => ({
  config_json: JSON.stringify(SOURCE),
  secret_name: null,
  password_encrypted: null,
  is_active: 1,
  connection_kind: 'MARIADB',
  ...parts,
})

const problemOf = async (work: Promise<unknown>) => {
  try {
    await work
  } catch (error) {
    return error instanceof DataProblem ? error.code : 'OTHER'
  }
  return null
}

describe('the password a connection opens its source with', () => {
  const withKey = loadConfig({
    CONNECTION_PASSWORD_KEY: KEY.toString('base64'),
    SOURCE_CONTOH: 'sandi-lama-contoh',
  })
  const withoutKey = loadConfig({ SOURCE_CONTOH: 'sandi-lama-contoh' })

  it('is the typed one when there are two', async () => {
    const both = row({
      secret_name: ENV_NAME,
      password_encrypted: sealPassword(PASSWORD, KEY, HERE),
    })
    expect((await sourceAccess(oneRow(both), withKey, '1')).password).toBe(PASSWORD)
  })

  it('still comes from the server settings for connections made the old way', async () => {
    const old = row({ secret_name: ENV_NAME })
    expect((await sourceAccess(oneRow(old), withoutKey, '1')).password).toBe('sandi-lama-contoh')
    expect(
      await problemOf(sourceAccess(oneRow(row({ secret_name: 'SOURCE_X1' })), withKey, '1')),
    ).toBe('SOURCE_SECRET_MISSING')
    expect(await problemOf(sourceAccess(oneRow(row({})), withKey, '1'))).toBe(
      'SOURCE_SECRET_MISSING',
    )
  })

  it('says why a typed one cannot be used, without falling back to an old one', async () => {
    const stored = sealPassword(PASSWORD, KEY, HERE)
    const typed = row({ secret_name: ENV_NAME, password_encrypted: stored })
    expect(await problemOf(sourceAccess(oneRow(typed), withoutKey, '1'))).toBe(
      'SOURCE_PASSWORD_KEY_MISSING',
    )
    const moved = { ...typed, config_json: JSON.stringify({ ...SOURCE, host: 'lain.test' }) }
    expect(await problemOf(sourceAccess(oneRow(moved), withKey, '1'))).toBe(
      'SOURCE_PASSWORD_UNREADABLE',
    )
    const otherKey = loadConfig({ CONNECTION_PASSWORD_KEY: OTHER_KEY.toString('base64') })
    expect(await problemOf(sourceAccess(oneRow(typed), otherKey, '1'))).toBe(
      'SOURCE_PASSWORD_UNREADABLE',
    )
  })

  it('can never be the key itself', () => {
    expect(withKey.sourceSecret('CONNECTION_PASSWORD_KEY')).toBeNull()
  })
})

describe('what the connection form may send', () => {
  const base = { name: 'Sumber Contoh', config: SOURCE }

  it('needs a typed password, or the name of a setting on the server', () => {
    expect(connectionCreateSchema.safeParse({ ...base, password: PASSWORD }).success).toBe(true)
    expect(connectionCreateSchema.safeParse({ ...base, secret_name: ENV_NAME }).success).toBe(true)
    const none = connectionCreateSchema.safeParse(base)
    expect(none.error?.issues).toEqual([
      expect.objectContaining({ path: ['password'], message: 'REQUIRED' }),
    ])
  })

  it('keeps spaces, and refuses a password longer than 200 characters', () => {
    const spaced = connectionCreateSchema.parse({ ...base, password: ` ${PASSWORD} ` })
    expect(spaced.password).toBe(` ${PASSWORD} `)
    expect(connectionCreateSchema.safeParse({ ...base, password: 'a'.repeat(201) }).success).toBe(
      false,
    )
  })

  it('either replaces or removes a stored password, never both at once', () => {
    expect(connectionUpdateSchema.safeParse({ password: PASSWORD }).success).toBe(true)
    expect(connectionUpdateSchema.safeParse({ clear_password: true }).success).toBe(true)
    expect(connectionUpdateSchema.safeParse({ name: 'Baru', password: '' }).success).toBe(true)
    expect(
      connectionUpdateSchema.safeParse({ password: PASSWORD, clear_password: true }).success,
    ).toBe(false)
    // A connection can never be pointed at the settings of the website itself.
    expect(connectionUpdateSchema.safeParse({ secret_name: 'DB_PASSWORD' }).success).toBe(false)
  })
})

describe('what is written down about a connection', () => {
  it('never repeats the password in a message from the source', () => {
    const said = new DataProblem('SOURCE_SQL', `Access denied for '${PASSWORD}' and '${PASSWORD}'`)
    const told = withoutPassword(said, PASSWORD)
    expect(told.code).toBe('SOURCE_SQL')
    expect(told.message).not.toContain(PASSWORD)
    expect(told.detail).toBe("Access denied for '••••' and '••••'")
    const plain = new DataProblem('SOURCE_DENIED')
    expect(withoutPassword(plain, PASSWORD)).toBe(plain)
  })

  it('leaves every password field out of the activity log, but says that it changed', () => {
    const kept = redact({
      name: 'Sumber Contoh',
      password: PASSWORD,
      clear_password: true,
      has_password: true,
      password_set_at: TYPED_AT,
      password_encrypted: 'v1.a.b.c',
      nested: [{ password: PASSWORD }],
      secret_name: ENV_NAME,
      credential: 'REPLACED',
    })
    expect(kept).toEqual({
      name: 'Sumber Contoh',
      password: '[REDACTED]',
      clear_password: '[REDACTED]',
      has_password: '[REDACTED]',
      password_set_at: '[REDACTED]',
      password_encrypted: '[REDACTED]',
      nested: [{ password: '[REDACTED]' }],
      secret_name: ENV_NAME,
      credential: 'REPLACED',
    })
    expect(JSON.stringify(kept)).not.toContain(PASSWORD)
  })
})
