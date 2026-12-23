import type { RowDataPacket } from 'mysql2/promise'
import { execFile } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { afterAll, describe, expect, it } from 'vitest'
import { setPermanentSuperAdmin } from '../src/auth/owner.js'
import { base32Decode, hotp, timeStep } from '../src/auth/totp.js'
import { sha256Hex } from '../src/lib/crypto.js'
import { runRetention } from '../src/maintenance/retention.js'
import { TEST_DATABASE } from './support/global-setup.js'
import {
  addMember,
  Client,
  createHarness,
  type createUser,
  createWorkspace,
  PASSWORD,
  signedIn,
  TEST_STORAGE,
} from './support/harness.js'

// Every server holds its administrators to two-step verification; these tests do too.
const KEY = randomBytes(32)
const h = await createHarness({ connectionKey: KEY })
afterAll(() => h.pool.end())

/** Five and five of the easy letters: no 0, O, 1, I, L or U. */
const BACKUP = /^[A-HJKMNP-TV-Z2-9]{5}-[A-HJKMNP-TV-Z2-9]{5}$/

/** The authenticator app of a test: the code of the step now, or one step later. */
const appFor = (groupedKey: string) => {
  const bytes = base32Decode(groupedKey.replace(/\s/g, ''))
  if (!bytes) throw new Error('not a base32 key')
  return (offset = 0) => hotp(bytes, timeStep(Date.now()) + offset)
}

async function rows<T>(sql: string, params: unknown[]): Promise<T[]> {
  const [result] = await h.pool.query<RowDataPacket[]>(sql, params)
  return result as T[]
}

const audit = (userId: string, action: string) =>
  rows<{ actor_id: string | null; new_values_json: unknown; request_id: string | null }>(
    `SELECT actor_id, new_values_json, request_id FROM audit_logs
      WHERE entity_type = 'user' AND entity_id = ? AND action_code = ? ORDER BY id`,
    [userId, action],
  )

const valuesOf = (value: unknown) =>
  (typeof value === 'string' ? JSON.parse(value) : value) as Record<string, unknown>

/** Scan the key and type its first code: verification is on. */
async function setUp(client: Client) {
  const setup = await client.post('/profile/two-factor/setup')
  expect(setup.status).toBe(200)
  const app = appFor(setup.json.key)
  const first = app()
  const confirm = await client.post('/profile/two-factor/confirm', { code: first })
  expect(confirm.status).toBe(200)
  return {
    app,
    first,
    key: setup.json.key as string,
    uri: setup.json.uri as string,
    backupCodes: confirm.json.backup_codes as string[],
  }
}

/** The password step: no session yet, only the handle for the code. */
async function passwordStep(email: string, remember = false) {
  const client = new Client(h)
  const first = await client.post('/auth/login', { email, password: PASSWORD, remember })
  expect(first.status).toBe(200)
  expect(first.json.user).toBeUndefined()
  return { client, challenge: first.json.two_factor.challenge as string, first }
}

async function signInWith(email: string, code: string, remember = false) {
  const { client, challenge } = await passwordStep(email, remember)
  const second = await client.post('/auth/login/verify', { challenge, code })
  return { client, challenge, second }
}

/** An account with verification on, and a signed-in client of it. */
async function withTwoFactor(options: Parameters<typeof createUser>[1] = {}) {
  const { client, user } = await signedIn(h, options)
  return { client, user, ...(await setUp(client)) }
}

describe('set-up and sign-in with a code', () => {
  it('turns on with one code from the app and then asks for a code at every sign-in', async () => {
    const { client, user } = await signedIn(h, { name: 'Sari Contoh' })
    const setup = await client.post('/profile/two-factor/setup')
    expect(setup.status).toBe(200)
    expect(setup.json.key).toMatch(/^([A-Z2-7]{4} ){7}[A-Z2-7]{4}$/)
    expect(setup.json.uri).toContain('otpauth://totp/Dashboard%20Pasker%20ID:')
    expect(setup.json.uri).toContain(encodeURIComponent(user.email))
    // A page that reloads shows the same key, so a scanned QR code keeps working.
    expect((await client.post('/profile/two-factor/setup')).json.key).toBe(setup.json.key)
    expect((await client.get('/auth/me')).json.two_factor).toMatchObject({
      enabled: false,
      available: true,
    })

    const app = appFor(setup.json.key)
    // Backup codes and wrong digits never switch it on: only the app proves the key was scanned.
    for (const code of ['K7Q2M-X9DPA', app(5)]) {
      const wrong = await client.post('/profile/two-factor/confirm', { code })
      expect(wrong.status).toBe(422)
      expect(wrong.json.error.details[0]).toMatchObject({
        field: 'code',
        message: 'WRONG_APP_CODE',
      })
    }
    const confirm = await client.post('/profile/two-factor/confirm', { code: app() })
    expect(confirm.status).toBe(200)
    expect(confirm.json.backup_codes).toHaveLength(10)
    for (const code of confirm.json.backup_codes) expect(code).toMatch(BACKUP)
    expect(confirm.json.user.two_factor).toMatchObject({ enabled: true, backup_codes_left: 10 })
    expect(Date.parse(confirm.json.user.two_factor.enabled_at)).toBeLessThanOrEqual(Date.now())

    // The key is sealed and the codes are HMACs: the database holds neither.
    const [stored] = await rows<{ secret_encrypted: string; pending_secret_encrypted: null }>(
      'SELECT secret_encrypted, pending_secret_encrypted FROM user_two_factor WHERE user_id = ?',
      [user.id],
    )
    expect(stored?.secret_encrypted).not.toContain(setup.json.key.replace(/\s/g, ''))
    expect(stored?.pending_secret_encrypted).toBeNull()
    const codes = await rows<{ code_hmac: string }>(
      'SELECT code_hmac FROM user_backup_codes WHERE user_id = ?',
      [user.id],
    )
    expect(codes).toHaveLength(10)
    for (const { code_hmac } of codes) expect(code_hmac).toMatch(/^[0-9a-f]{64}$/)
    expect(await audit(user.id, 'TWO_FACTOR_ON')).toHaveLength(1)

    // Once on, the key in use is never handed out again.
    const again = await client.post('/profile/two-factor/setup')
    expect(again.status).toBe(409)
    expect(again.json.error.details[0].message).toBe('TWO_FACTOR_ON')

    // The password alone opens nothing.
    const { client: other, challenge, first } = await passwordStep(user.email)
    expect(first.headers.getSetCookie().join('\n')).not.toMatch(/dp_session=/)
    expect((await other.get('/auth/me')).status).toBe(401)
    const second = await other.post('/auth/login/verify', { challenge, code: app(1) })
    expect(second.status).toBe(200)
    expect(second.json.user.email).toBe(user.email)
    expect(second.json.backup_codes_left).toBeNull()
    expect((await other.get('/auth/me')).status).toBe(200)
    const logins = await audit(user.id, 'LOGIN')
    expect(valuesOf(logins.at(-1)?.new_values_json)).toMatchObject({ second_step: 'APP_CODE' })

    // One handle, one sign-in.
    const reuse = await new Client(h).post('/auth/login/verify', { challenge, code: app() })
    expect(reuse.status).toBe(401)
    expect(reuse.json.error.details[0].message).toBe('CODE_EXPIRED')
  })

  it('never hands a waiting key to another session, so a stolen password keeps none', async () => {
    const { client, user } = await signedIn(h, { name: 'Rina Contoh' })
    // Somebody else signs in with the same password and asks for a key first.
    const thief = new Client(h)
    const login = await thief.post('/auth/login', { email: user.email, password: PASSWORD })
    expect(login.status).toBe(200)
    const stolen = await thief.post('/profile/two-factor/setup')
    expect(stolen.status).toBe(200)

    // The owner starts the set-up: a new key, and the stolen one ends.
    const own = await client.post('/profile/two-factor/setup')
    expect(own.status).toBe(200)
    expect(own.json.key).not.toBe(stolen.json.key)
    const late = await thief.post('/profile/two-factor/confirm', {
      code: appFor(stolen.json.key)(),
    })
    expect(late.status).toBe(409)
    expect(late.json.error.details[0].message).toBe('NO_PENDING_KEY')

    // The owner's key turns it on, and the stolen key gives no code that signs in.
    const confirm = await client.post('/profile/two-factor/confirm', {
      code: appFor(own.json.key)(),
    })
    expect(confirm.status).toBe(200)
    const { client: next, challenge } = await passwordStep(user.email)
    const withStolen = await next.post('/auth/login/verify', {
      challenge,
      code: appFor(stolen.json.key)(1),
    })
    expect(withStolen.status).toBe(401)
    const withOwn = await next.post('/auth/login/verify', {
      challenge,
      code: appFor(own.json.key)(1),
    })
    expect(withOwn.status).toBe(200)
  })

  it('keeps "Tetap Masuk di Perangkat Ini" through the second step', async () => {
    const { user, backupCodes } = await withTwoFactor()
    const { second } = await signInWith(user.email, backupCodes[0] ?? '', true)
    expect(second.status).toBe(200)
    expect(second.headers.getSetCookie().join('\n')).toMatch(/dp_session=[^;]+;.*Max-Age=/i)
    const [session] = await rows<{ remember_device: number }>(
      'SELECT remember_device FROM user_sessions WHERE user_id = ? ORDER BY created_at DESC LIMIT 1',
      [user.id],
    )
    expect(Number(session?.remember_device)).toBe(1)
  })

  it('never takes a code twice, also when two sign-ins send it at once', async () => {
    const { user, app, first } = await withTwoFactor()
    // The code that switched it on is used already.
    const replay = await signInWith(user.email, first)
    expect(replay.second.status).toBe(401)
    expect(replay.second.json.error.details[0]).toMatchObject({
      field: 'code',
      message: 'WRONG_CODE',
    })

    const next = app(1)
    const [a, b] = await Promise.all([passwordStep(user.email), passwordStep(user.email)])
    const answers = await Promise.all([
      a.client.post('/auth/login/verify', { challenge: a.challenge, code: next }),
      b.client.post('/auth/login/verify', { challenge: b.challenge, code: next }),
    ])
    expect(answers.map((answer) => answer.status).sort()).toEqual([200, 401])
    const later = await signInWith(user.email, next)
    expect(later.second.status).toBe(401)
  })

  it('takes a backup code once, in any case and without the dash, and says how many remain', async () => {
    const { user, backupCodes } = await withTwoFactor()
    const typed = (backupCodes[0] ?? '').toLowerCase().replace('-', '')
    const { second } = await signInWith(user.email, typed)
    expect(second.status).toBe(200)
    expect(second.json.backup_codes_left).toBe(9)
    expect(second.json.user.two_factor.backup_codes_left).toBe(9)
    const logins = await audit(user.id, 'LOGIN')
    expect(valuesOf(logins.at(-1)?.new_values_json)).toMatchObject({ second_step: 'BACKUP_CODE' })

    const again = await signInWith(user.email, backupCodes[0] ?? '')
    expect(again.second.status).toBe(401)
    expect(again.second.json.error.details[0].message).toBe('WRONG_CODE')
  })

  it('ends a sign-in after five wrong codes, and counts them like wrong passwords', async () => {
    const { user, app } = await withTwoFactor()
    const { client, challenge } = await passwordStep(user.email)
    const wrong = app(-5)
    for (let attempt = 1; attempt <= 4; attempt += 1) {
      const answer = await client.post('/auth/login/verify', { challenge, code: wrong })
      expect(answer.status).toBe(401)
      expect(answer.json.error.details[0].message).toBe('WRONG_CODE')
    }
    const fifth = await client.post('/auth/login/verify', { challenge, code: wrong })
    expect(fifth.json.error.details[0].message).toBe('CODE_TRIES_USED')
    const late = await client.post('/auth/login/verify', { challenge, code: app(1) })
    expect(late.status).toBe(401)
    expect(late.json.error.details[0].message).toBe('CODE_EXPIRED')
    // Five wrong codes are five failed sign-ins: the account waits fifteen minutes.
    const locked = await new Client(h).post('/auth/login', {
      email: user.email,
      password: PASSWORD,
    })
    expect(locked.status).toBe(429)
  })

  it('ends a sign-in five minutes after the password, and the daily clean-up removes it', async () => {
    const { user, app } = await withTwoFactor()
    const { client, challenge } = await passwordStep(user.email)
    const id = sha256Hex(challenge)
    await h.pool.query(
      'UPDATE two_factor_challenges SET expires_at = UTC_TIMESTAMP(3) - INTERVAL 1 SECOND WHERE id = ?',
      [id],
    )
    const answer = await client.post('/auth/login/verify', { challenge, code: app(1) })
    expect(answer.status).toBe(401)
    expect(answer.json.error.details[0].message).toBe('CODE_EXPIRED')

    const report = await runRetention(h.pool, h.services.storage, await h.settings.get())
    expect(report.two_factor_challenges_removed).toBeGreaterThanOrEqual(1)
    expect(await rows('SELECT id FROM two_factor_challenges WHERE id = ?', [id])).toEqual([])
  })
})

describe('nobody has to use it', () => {
  it('lets an administrator work without it, reminds them, and lets them switch it off', async () => {
    const space = await createWorkspace(h.pool)
    const { client, user } = await signedIn(h, { name: 'Budi Contoh' })
    await addMember(h.pool, space.id, user.id, 'EDITOR')
    expect((await client.get('/workspaces')).status).toBe(200)
    expect((await client.get('/auth/me')).json.two_factor).toMatchObject({
      enabled: false,
      remind: true,
    })

    // Made an administrator while signed in: every page still opens with the password alone.
    await h.pool.query("INSERT INTO user_system_roles (user_id, role_code) VALUES (?, 'ADMIN')", [
      user.id,
    ])
    for (const path of ['/workspaces', '/admin/users', '/profile/sessions']) {
      expect((await client.get(path)).status).toBe(200)
    }
    expect((await client.patch('/profile', { display_name: 'Budi' })).status).toBe(200)
    const me = await client.get('/auth/me')
    expect(me.json.two_factor).toMatchObject({ enabled: false, remind: true })
    expect(me.json.two_factor).not.toHaveProperty('must_set_up')
    expect(me.json.two_factor).not.toHaveProperty('required')

    const { app } = await setUp(client)
    expect((await client.get('/auth/me')).json.two_factor).toMatchObject({
      enabled: true,
      remind: false,
    })

    // Their own choice: switched off like anyone's, with the password and a code.
    const off = await client.post('/profile/two-factor/disable', {
      password: PASSWORD,
      code: app(1),
    })
    expect(off.status).toBe(200)
    expect(off.json.two_factor).toMatchObject({ enabled: false, remind: true })
    expect(await audit(user.id, 'TWO_FACTOR_OFF')).toHaveLength(1)
    expect((await client.get('/admin/users')).status).toBe(200)
  })

  it('never locks administrators out when the server has no key', async () => {
    const keyless = await createHarness({ connectionKey: null })
    try {
      const { client } = await signedIn(keyless, { siteAdmin: true })
      expect((await client.get('/admin/users')).status).toBe(200)
      expect((await client.get('/auth/me')).json.two_factor).toMatchObject({
        enabled: false,
        remind: false,
        available: false,
      })
      const setup = await client.post('/profile/two-factor/setup')
      expect(setup.status).toBe(503)
      expect(setup.json.error.details[0].message).toBe('TWO_FACTOR_KEY_MISSING')

      // An account that has it stays shut rather than open with the password alone.
      const { user } = await withTwoFactor()
      const answer = await new Client(keyless).post('/auth/login', {
        email: user.email,
        password: PASSWORD,
      })
      expect(answer.status).toBe(503)
      expect(answer.json.error.details[0].message).toBe('TWO_FACTOR_KEY_MISSING')
    } finally {
      await keyless.pool.end()
    }
  })
})

describe('changes on the profile', () => {
  it('makes new backup codes after the password and a code, and the old ones end', async () => {
    const { client, user, backupCodes } = await withTwoFactor()
    // The password comes first: a wrong one does not use up the code.
    const wrong = await client.post('/profile/two-factor/backup-codes', {
      password: `${PASSWORD}-salah`,
      code: backupCodes[1],
    })
    expect(wrong.status).toBe(422)
    expect(wrong.json.error.details[0]).toMatchObject({
      field: 'password',
      message: 'WRONG_PASSWORD',
    })
    const made = await client.post('/profile/two-factor/backup-codes', {
      password: PASSWORD,
      code: backupCodes[1],
    })
    expect(made.status).toBe(200)
    expect(made.json.backup_codes).toHaveLength(10)
    expect(made.json.backup_codes).not.toContain(backupCodes[2])
    expect(made.json.user.two_factor.backup_codes_left).toBe(10)
    expect(await audit(user.id, 'TWO_FACTOR_BACKUP_CODES')).toHaveLength(1)

    expect((await signInWith(user.email, backupCodes[2] ?? '')).second.status).toBe(401)
    expect((await signInWith(user.email, made.json.backup_codes[0])).second.status).toBe(200)
  })

  it('moves to another phone: the old key works until the new one is confirmed', async () => {
    const { client, user, app, key, backupCodes } = await withTwoFactor()
    // A lost phone: a backup code stands in for its code.
    const move = await client.post('/profile/two-factor/move', {
      password: PASSWORD,
      code: backupCodes[0],
    })
    expect(move.status).toBe(200)
    expect(move.json.key).not.toBe(key)
    const newApp = appFor(move.json.key)
    const waiting = await rows(
      'SELECT 1 FROM user_two_factor WHERE user_id = ? AND pending_secret_encrypted IS NOT NULL',
      [user.id],
    )
    expect(waiting).toHaveLength(1)

    // Not moved yet: the old phone still signs in.
    expect((await signInWith(user.email, app(1))).second.status).toBe(200)

    const confirm = await client.post('/profile/two-factor/confirm', { code: newApp() })
    expect(confirm.status).toBe(200)
    expect(confirm.json.backup_codes).toHaveLength(10)
    expect(confirm.json.backup_codes).not.toContain(backupCodes[1])
    expect(await audit(user.id, 'TWO_FACTOR_MOVE')).toHaveLength(1)
    expect(await audit(user.id, 'TWO_FACTOR_ON')).toHaveLength(1)

    // As if a minute passed, so only the key decides: the old one is gone, the new one works.
    await h.pool.query('UPDATE user_two_factor SET last_step = 0 WHERE user_id = ?', [user.id])
    // Two keys show the same six digits once in a million steps; that step proves nothing.
    if (app() !== newApp()) {
      expect((await signInWith(user.email, app())).second.status).toBe(401)
    }
    expect((await signInWith(user.email, newApp())).second.status).toBe(200)
    expect((await signInWith(user.email, backupCodes[1] ?? '')).second.status).toBe(401)
  })

  it('switches off for an editor with the password and a code, and takes everything with it', async () => {
    const { client, user, app } = await withTwoFactor()
    const off = await client.post('/profile/two-factor/disable', {
      password: PASSWORD,
      code: app(1),
    })
    expect(off.status).toBe(200)
    expect(off.json.two_factor).toMatchObject({ enabled: false, backup_codes_left: null })
    for (const table of ['user_two_factor', 'user_backup_codes']) {
      expect(await rows(`SELECT 1 FROM ${table} WHERE user_id = ?`, [user.id])).toHaveLength(0)
    }
    expect(await audit(user.id, 'TWO_FACTOR_OFF')).toHaveLength(1)
    const login = await new Client(h).post('/auth/login', { email: user.email, password: PASSWORD })
    expect(login.json.user.email).toBe(user.email)
  })
})

describe('reset by an administrator', () => {
  it('turns it off, voids the codes and signs the account out everywhere', async () => {
    const admin = await withTwoFactor({ siteAdmin: true, name: 'Rina Contoh' })
    const { client: editor, user } = await withTwoFactor({ name: 'Tono Contoh' })
    const listed = await admin.client.get(`/admin/users?q=${encodeURIComponent(user.email)}`)
    expect(listed.json[0].two_factor.enabled_at).toEqual(expect.any(String))

    const reset = await admin.client.post(`/admin/users/${user.id}/two-factor/reset`)
    expect(reset.status).toBe(204)
    expect((await editor.get('/auth/me')).status).toBe(401)
    for (const table of ['user_two_factor', 'user_backup_codes']) {
      expect(await rows(`SELECT 1 FROM ${table} WHERE user_id = ?`, [user.id])).toHaveLength(0)
    }
    const [entry] = await audit(user.id, 'TWO_FACTOR_RESET')
    expect(String(entry?.actor_id)).toBe(admin.user.id)
    const after = await admin.client.get(`/admin/users?q=${encodeURIComponent(user.email)}`)
    expect(after.json[0].two_factor).toBeNull()
    const login = await new Client(h).post('/auth/login', { email: user.email, password: PASSWORD })
    expect(login.json.user.email).toBe(user.email)

    const twice = await admin.client.post(`/admin/users/${user.id}/two-factor/reset`)
    expect(twice.status).toBe(409)
    expect(twice.json.error.details[0].message).toBe('TWO_FACTOR_OFF')
    const own = await admin.client.post(`/admin/users/${admin.user.id}/two-factor/reset`)
    expect(own.status).toBe(403)
    expect(own.json.error.details[0].message).toBe('OWN_ACCOUNT')
  })

  it('leaves administrators to the Super Admin and the owner to the server', async () => {
    const admin = await withTwoFactor({ siteAdmin: true })
    const lead = await withTwoFactor({ superAdmin: true })
    const other = await withTwoFactor({ siteAdmin: true })
    const owner = await withTwoFactor({ superAdmin: true })

    const byAdmin = await admin.client.post(`/admin/users/${other.user.id}/two-factor/reset`)
    expect(byAdmin.status).toBe(403)
    const byLead = await lead.client.post(`/admin/users/${other.user.id}/two-factor/reset`)
    expect(byLead.status).toBe(204)
    // Back to the password alone, and still at work; setting it up again is their choice.
    const back = new Client(h)
    await back.login(other.user.email)
    expect((await back.get('/auth/me')).json.two_factor).toMatchObject({
      enabled: false,
      remind: true,
    })
    expect((await back.get('/admin/users')).status).toBe(200)

    await setPermanentSuperAdmin(h.pool, owner.user.email, true)
    try {
      const refused = await lead.client.post(`/admin/users/${owner.user.id}/two-factor/reset`)
      expect(refused.status).toBe(403)
      expect(refused.json.error.details[0].message).toBe('PERMANENT_SUPER_ADMIN')
      expect(await audit(owner.user.id, 'TWO_FACTOR_RESET')).toHaveLength(0)
    } finally {
      await setPermanentSuperAdmin(h.pool, owner.user.email, false)
    }
  })
})

describe('the server option', () => {
  const API = fileURLToPath(new URL('../', import.meta.url))
  const TSX = createRequire(import.meta.url).resolve('tsx/cli')
  // The settings of the test database come from this process; the file adds nothing.
  const envFile = join(TEST_STORAGE, 'cli-empty.env')
  mkdirSync(TEST_STORAGE, { recursive: true })
  writeFileSync(envFile, '')
  const run = (...args: string[]) =>
    promisify(execFile)(
      process.execPath,
      [TSX, '--conditions=source', 'scripts/create-super-admin.ts', ...args],
      {
        cwd: API,
        env: {
          ...process.env,
          NODE_ENV: 'test',
          DASHBOARD_ENV_FILE: envFile,
          DB_NAME: TEST_DATABASE,
        },
      },
    )

  it('turns off the verification of a locked-out account and changes nothing else', async () => {
    const { client, user } = await withTwoFactor({ name: 'Wati Contoh' })
    const { stdout } = await run('--email', user.email, '--reset-two-factor')
    expect(stdout).toContain('is off')
    expect((await client.get('/auth/me')).status).toBe(401)
    expect(await rows('SELECT 1 FROM user_two_factor WHERE user_id = ?', [user.id])).toHaveLength(0)
    expect(await rows('SELECT 1 FROM user_system_roles WHERE user_id = ?', [user.id])).toHaveLength(
      0,
    )
    const [entry] = await audit(user.id, 'TWO_FACTOR_RESET')
    expect(entry).toMatchObject({ actor_id: null, request_id: 'cli:create-super-admin' })

    const { stdout: again } = await run('--email', user.email, '--reset-two-factor')
    expect(again).toContain('already off')
  }, 60_000)

  it('refuses an e-mail without an account', async () => {
    await expect(
      run('--email', 'tidak-ada@test.invalid', '--reset-two-factor'),
    ).rejects.toMatchObject({
      code: 1,
      stderr: expect.stringContaining('No account has this e-mail'),
    })
  }, 60_000)
})
