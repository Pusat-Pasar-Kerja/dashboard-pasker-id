import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { execute, insertedId, parseJson, select, selectOne } from '../src/db/tx.js'
import { TEST_SOURCE } from './support/global-setup.js'
import {
  Client,
  createHarness,
  createUser,
  createWorkspace,
  type Harness,
} from './support/harness.js'

/**
 * A password typed in the connection form is stored encrypted and never shown again: not in an
 * answer, the activity log or a message. Made-up keys; the source is the throwaway test database.
 */
const KEY = Buffer.alloc(32, 21).toString('base64')
const OTHER_KEY = Buffer.alloc(32, 22).toString('base64')

/** A second app on the same database, with another key (or none) in its settings. */
async function harnessWith(key: string | undefined): Promise<Harness> {
  const before = process.env.CONNECTION_PASSWORD_KEY
  if (key === undefined) delete process.env.CONNECTION_PASSWORD_KEY
  else process.env.CONNECTION_PASSWORD_KEY = key
  try {
    return await createHarness()
  } finally {
    if (before === undefined) delete process.env.CONNECTION_PASSWORD_KEY
    else process.env.CONNECTION_PASSWORD_KEY = before
  }
}

const h = await harnessWith(KEY)
const keyless = await harnessWith(undefined)
const otherKey = await harnessWith(OTHER_KEY)
const made: string[] = []

/** The password of the test source: the developer's own, so it is never written in a file. */
const SOURCE_PASSWORD = h.config.db!.password
/** The name under which the harness hands over the password of the test accounts. */
const SOURCE_KEY = 'SOURCE_TEST_PASSWORD'
let admin: Client
let adminWithoutKey: Client
let adminOtherKey: Client
let workspaceId = ''

beforeAll(async () => {
  if (SOURCE_PASSWORD.length < 8) throw new Error('These tests need the local DB_PASSWORD.')
  // Connections of this file belong to its own workspace, so no other test ever lists them.
  workspaceId = (await createWorkspace(h.pool)).id
  const user = await createUser(h.pool, { siteAdmin: true })
  admin = new Client(h)
  adminWithoutKey = new Client(keyless)
  adminOtherKey = new Client(otherKey)
  for (const client of [admin, adminWithoutKey, adminOtherKey]) await client.login(user.email)
})

afterAll(async () => {
  for (const id of made) await admin.delete(`/admin/connections/${id}`)
  for (const one of [h, keyless, otherKey]) {
    await one.services.refresher.idle()
    await one.pool.end()
  }
})

const address = (extra: Record<string, unknown> = {}) => ({
  host: h.config.db!.host,
  port: h.config.db!.port,
  database: TEST_SOURCE,
  user: h.config.db!.user,
  ...extra,
})

async function create(client: Client, body: Record<string, unknown>) {
  const answer = await client.post('/admin/connections', {
    name: `Sumber Sandi ${made.length + 1}`,
    workspace_id: workspaceId,
    config: address(),
    ...body,
  })
  if (answer.status === 201) made.push(answer.json.id)
  return answer
}

const stored = (id: string) =>
  selectOne<{
    password_encrypted: string | null
    password_set_at: Date | null
    secret_name: string | null
  }>(
    h.pool,
    'SELECT password_encrypted, password_set_at, secret_name FROM data_connections WHERE id = ?',
    [id],
  )

const auditOf = (id: string) =>
  select<{ old_values_json: unknown; new_values_json: unknown }>(
    h.pool,
    `SELECT old_values_json, new_values_json FROM audit_logs
      WHERE entity_type = 'connection' AND entity_id = ? ORDER BY id`,
    [id],
  )

const lastCredential = async (id: string) => {
  const rows = await auditOf(id)
  const last = rows.at(-1)
  return parseJson<{ credential?: string }>(last?.new_values_json)?.credential ?? null
}

describe('a typed connection password', () => {
  let id = ''
  let sealed = ''

  it('is stored encrypted, opens the source, and is never sent back', async () => {
    const answer = await create(admin, { password: SOURCE_PASSWORD })
    expect(answer.status, JSON.stringify(answer.json)).toBe(201)
    id = answer.json.id
    expect(answer.json).toMatchObject({ has_password: true, secret_name: null })
    expect(answer.json.password_set_at).toMatch(/Z$/)
    expect(
      Object.keys(answer.json)
        .filter((key) => key.includes('password'))
        .sort(),
    ).toEqual(['has_password', 'password_set_at'])
    const row = await stored(id)
    sealed = row?.password_encrypted ?? ''
    expect(sealed).toMatch(/^v1\.[\w-]+\.[\w-]+\.[\w-]+$/)
    expect(sealed).not.toContain(SOURCE_PASSWORD)
    expect(sealed).not.toContain(Buffer.from(SOURCE_PASSWORD).toString('base64url'))

    const check = await admin.post(`/admin/connections/${id}/check`)
    expect(check.json.last_check_status, check.json.last_check_message).toBe('OK')

    const list = await admin.get('/admin/connections')
    const log = await admin.get('/admin/audit-logs?entity_type=connection&page_size=100')
    for (const text of [
      JSON.stringify(answer.json),
      JSON.stringify(check.json),
      JSON.stringify(list.json),
      JSON.stringify(log.json),
      JSON.stringify(await auditOf(id)),
    ]) {
      expect(text).not.toContain(SOURCE_PASSWORD)
      expect(text).not.toContain(sealed)
    }
    expect(await lastCredential(id)).toBe('SET')
  })

  it('stays when the field is left empty, and is asked again when the address changes', async () => {
    const before = await stored(id)
    const kept = await admin.patch(`/admin/connections/${id}`, {
      name: 'Sumber Sandi Baru',
      password: '',
      config: address({ allow_sql: true, timeout_seconds: 90 }),
    })
    expect(kept.status, JSON.stringify(kept.json)).toBe(200)
    expect(kept.json.has_password).toBe(true)
    expect(await stored(id)).toEqual(before)
    expect(await lastCredential(id)).toBeNull()

    // The stored password only ever goes to the server and account it was typed for.
    for (const moved of [
      { port: h.config.db!.port + 1 },
      { user: 'akun_lain' },
      { host: 'lain.test' },
    ]) {
      const refused = await admin.patch(`/admin/connections/${id}`, { config: address(moved) })
      expect(refused.status).toBe(422)
      expect(refused.json.error.details).toEqual([{ field: 'password', message: 'PASSWORD_AGAIN' }])
    }
    const check = await admin.post(`/admin/connections/${id}/check`)
    expect(check.json.last_check_status, check.json.last_check_message).toBe('OK')
  })

  it('is changed and removed, and the log only says that it happened', async () => {
    const wrong = 'Sandi-Keliru-Contoh-77'
    const changed = await admin.patch(`/admin/connections/${id}`, { password: wrong })
    expect(changed.status, JSON.stringify(changed.json)).toBe(200)
    expect((await stored(id))?.password_encrypted).not.toBe(sealed)
    expect(await lastCredential(id)).toBe('REPLACED')
    const failed = await admin.post(`/admin/connections/${id}/check`)
    expect(failed.json.last_check_status).toBe('FAILED')
    expect(failed.json.last_check_message).toMatch(/^SOURCE_DENIED/)
    expect(JSON.stringify(failed.json)).not.toContain(wrong)

    await admin.patch(`/admin/connections/${id}`, { password: SOURCE_PASSWORD })
    const works = await admin.post(`/admin/connections/${id}/check`)
    expect(works.json.last_check_status, works.json.last_check_message).toBe('OK')

    const both = await admin.patch(`/admin/connections/${id}`, {
      password: SOURCE_PASSWORD,
      clear_password: true,
    })
    expect(both.status).toBe(422)

    const removed = await admin.patch(`/admin/connections/${id}`, { clear_password: true })
    expect(removed.status, JSON.stringify(removed.json)).toBe(200)
    expect(removed.json).toMatchObject({ has_password: false, password_set_at: null })
    expect(await stored(id)).toMatchObject({ password_encrypted: null, password_set_at: null })
    expect(await lastCredential(id)).toBe('CLEARED')
    const none = await admin.post(`/admin/connections/${id}/check`)
    expect(none.json.last_check_message).toMatch(/^SOURCE_SECRET_MISSING/)

    // Once removed, a new address needs no old password.
    const moved = await admin.patch(`/admin/connections/${id}`, {
      config: address({ user: 'akun_lain' }),
    })
    expect(moved.status).toBe(200)
    const text = JSON.stringify(await auditOf(id))
    expect(text).not.toContain(SOURCE_PASSWORD)
    expect(text).not.toContain(wrong)
  })

  it('only opens the server it was typed for, even when the database is changed by hand', async () => {
    const answer = await create(admin, { password: SOURCE_PASSWORD })
    const moved = answer.json.id as string
    await execute(
      h.pool,
      `UPDATE data_connections SET config_json = JSON_SET(config_json, '$.user', 'akun_lain')
        WHERE id = ?`,
      [moved],
    )
    const check = await admin.post(`/admin/connections/${moved}/check`)
    expect(check.json.last_check_status).toBe('FAILED')
    expect(check.json.last_check_message).toBe('SOURCE_PASSWORD_UNREADABLE')
  })
})

describe('the older way and the server key', () => {
  it('lets a typed password replace the name of a setting on the server', async () => {
    const both = await create(admin, {
      secret_name: SOURCE_KEY,
      password: SOURCE_PASSWORD,
    })
    expect(both.status, JSON.stringify(both.json)).toBe(201)
    expect(both.json).toMatchObject({ has_password: true, secret_name: null })

    const old = await create(admin, { secret_name: SOURCE_KEY })
    expect(old.json).toMatchObject({ has_password: false, secret_ready: true })
    const typed = await admin.patch(`/admin/connections/${old.json.id}`, {
      password: SOURCE_PASSWORD,
    })
    expect(typed.json).toMatchObject({ has_password: true, secret_name: null })
    expect(await lastCredential(old.json.id)).toBe('SET')
    const check = await admin.post(`/admin/connections/${old.json.id}/check`)
    expect(check.json.last_check_status, check.json.last_check_message).toBe('OK')
  })

  it('keeps connections made the older way working on a server without a key', async () => {
    const old = await create(adminWithoutKey, { secret_name: SOURCE_KEY })
    expect(old.status, JSON.stringify(old.json)).toBe(201)
    expect(old.json).toMatchObject({ has_password: false, secret_ready: true })
    const check = await adminWithoutKey.post(`/admin/connections/${old.json.id}/check`)
    expect(check.json.last_check_status, check.json.last_check_message).toBe('OK')
    const missing = await create(adminWithoutKey, {})
    expect(missing.status).toBe(422)
    expect(missing.json.error.details).toEqual([
      expect.objectContaining({ field: 'password', message: 'REQUIRED' }),
    ])
  })

  it('refuses to store a password without a key, and says why one cannot be opened', async () => {
    const refused = await create(adminWithoutKey, { password: SOURCE_PASSWORD })
    expect(refused.status).toBe(503)
    expect(refused.json.error.details).toEqual([
      { field: 'password', message: 'PASSWORD_KEY_MISSING' },
    ])
    expect(JSON.stringify(refused.json)).not.toContain(SOURCE_PASSWORD)

    const typed = await create(admin, { password: SOURCE_PASSWORD })
    const id = typed.json.id as string
    const noKey = await adminWithoutKey.post(`/admin/connections/${id}/check`)
    expect(noKey.json.last_check_message).toBe('SOURCE_PASSWORD_KEY_MISSING')
    const wrongKey = await adminOtherKey.post(`/admin/connections/${id}/check`)
    expect(wrongKey.json.last_check_message).toBe('SOURCE_PASSWORD_UNREADABLE')
    // It still works with the key it was stored with.
    const check = await admin.post(`/admin/connections/${id}/check`)
    expect(check.json.last_check_status, check.json.last_check_message).toBe('OK')
  })
})

describe('the list of databases in the guide', () => {
  it('names every database and its account for administrators, never a password', async () => {
    const made = await create(admin, { secret_name: SOURCE_KEY })
    expect(made.status, JSON.stringify(made.json)).toBe(201)
    const id = String(made.json.id)
    const datasets: string[] = []
    for (const [name, kind, source] of [
      ['Peta Uji', 'TABLE', '{"table":"uji_peta"}'],
      ['Peta Uji Perintah', 'SQL', '{"sql":"SELECT 1"}'],
    ] as const) {
      const row = await execute(
        h.pool,
        `INSERT INTO datasets (workspace_id, connection_id, name, source_kind, source_json, source_label)
         VALUES (?, ?, ?, ?, ?, 'Data Uji')`,
        [workspaceId, id, name, kind, source],
      )
      datasets.push(insertedId(row))
    }
    try {
      const answer = await admin.get('/admin/databases')
      expect(answer.status, JSON.stringify(answer.json)).toBe(200)
      const db = h.config.db!
      expect(answer.json.app).toEqual({
        host: db.host,
        port: db.port,
        database: db.database,
        user: db.user,
      })
      const mine = answer.json.connections.find((one: { id: string }) => one.id === id)
      expect(mine).toMatchObject({
        secret_name: SOURCE_KEY,
        secret_ready: true,
        has_password: false,
      })
      expect(mine.datasets).toEqual([
        expect.objectContaining({ name: 'Peta Uji', source_kind: 'TABLE', table: 'uji_peta' }),
        expect.objectContaining({ name: 'Peta Uji Perintah', source_kind: 'SQL', table: null }),
      ])
      expect(JSON.stringify(answer.json)).not.toContain(SOURCE_PASSWORD)

      const member = await createUser(h.pool)
      const reader = new Client(h)
      await reader.login(member.email)
      expect((await reader.get('/admin/databases')).status).toBe(403)
    } finally {
      await execute(h.pool, `DELETE FROM datasets WHERE id IN (?, ?)`, datasets)
    }
  })
})
