import type { RowDataPacket } from 'mysql2/promise'
import { afterAll, describe, expect, it } from 'vitest'
import { Client, createHarness, createUser, PASSWORD } from './support/harness.js'

const h = await createHarness()
afterAll(() => h.pool.end())

describe('login and session', () => {
  it('active user signs in and gets an HttpOnly session cookie', async () => {
    const user = await createUser(h.pool, { name: 'Ani Login' })
    const client = new Client(h)
    const res = await client.post('/auth/login', {
      email: user.email.toUpperCase(),
      password: PASSWORD,
    })

    expect(res.status).toBe(200)
    expect(res.json.user).toMatchObject({ email: user.email, is_super_admin: false })
    const setCookies = res.headers.getSetCookie().join('\n')
    expect(setCookies).toMatch(/dp_session=[^;]+;.*HttpOnly/i)
    expect(setCookies).toMatch(/SameSite=Lax/i)

    const me = await client.get('/auth/me')
    expect(me.status).toBe(200)
    expect(me.json.display_name).toBe('Ani Login')
  })

  it('stores only a hash of the session token, never the token itself', async () => {
    const user = await createUser(h.pool)
    const client = new Client(h)
    await client.login(user.email)
    const token = client.cookies.get('dp_session') ?? ''
    const [rows] = await h.pool.query<RowDataPacket[]>(
      'SELECT COUNT(*) AS n FROM user_sessions WHERE id = ? OR csrf_token_hash = ?',
      [token, token],
    )
    expect(Number(rows[0]?.n)).toBe(0)
  })

  it('wrong password gives a generic error, no session, then a lockout', async () => {
    const user = await createUser(h.pool)
    const client = new Client(h)
    const wrong = await client.post('/auth/login', {
      email: user.email,
      password: 'nope-nope-nope',
    })
    expect(wrong.status).toBe(401)
    expect(wrong.json.error.message).toBe('Invalid email or password.')
    expect(client.cookies.has('dp_session')).toBe(false)

    const unknown = await client.post('/auth/login', {
      email: 'nobody@test.invalid',
      password: 'nope-nope-nope',
    })
    expect(unknown.status).toBe(401)
    expect(unknown.json.error.message).toBe(wrong.json.error.message)

    for (let i = 0; i < 4; i += 1) {
      await client.post('/auth/login', { email: user.email, password: 'still-wrong-1' })
    }
    const locked = await client.post('/auth/login', { email: user.email, password: PASSWORD })
    expect(locked.status).toBe(429)
  })

  it('counts attempts that arrive together, so a crowd gets no extra guesses', async () => {
    const user = await createUser(h.pool)
    const client = new Client(h)
    const guesses = await Promise.all(
      Array.from({ length: 15 }, (_, i) =>
        client.post('/auth/login', { email: user.email, password: `tebakan-ke-${i}` }),
      ),
    )
    const codes = guesses.map((g) => g.status)
    expect(codes.filter((s) => s === 401).length).toBeLessThanOrEqual(5)
    expect(codes.every((s) => s === 401 || s === 429)).toBe(true)
  })

  it('does not count good sign-ins against anybody', async () => {
    const user = await createUser(h.pool)
    for (let i = 0; i < 8; i += 1) await new Client(h).login(user.email)
  })

  it('a disabled user cannot sign in', async () => {
    const user = await createUser(h.pool, { active: false })
    const res = await new Client(h).post('/auth/login', { email: user.email, password: PASSWORD })
    expect(res.status).toBe(401)
  })

  it('after logout the old session cookie no longer works', async () => {
    const user = await createUser(h.pool)
    const client = new Client(h)
    await client.login(user.email)
    const stolen = new Client(h)
    for (const [k, v] of client.cookies) stolen.cookies.set(k, v)

    expect((await client.post('/auth/logout')).status).toBe(204)
    expect(client.cookies.has('dp_session')).toBe(false)
    expect((await stolen.get('/auth/me')).status).toBe(401)
  })

  it('records LOGIN in the audit log without any secret', async () => {
    const user = await createUser(h.pool)
    await new Client(h).login(user.email)
    const [rows] = await h.pool.query<RowDataPacket[]>(
      "SELECT actor_id, action_code, new_values_json FROM audit_logs WHERE entity_type = 'user' AND entity_id = ?",
      [user.id],
    )
    const login = rows.find((r) => r.action_code === 'LOGIN')
    expect(String(login?.actor_id)).toBe(String(user.id))
    expect(JSON.stringify(rows)).not.toContain(PASSWORD)
  })
})

describe('CSRF protection', () => {
  it('rejects a signed-in mutation without the CSRF header', async () => {
    const user = await createUser(h.pool)
    const client = new Client(h)
    await client.login(user.email)
    const res = await client.request(
      'PATCH',
      '/profile',
      { display_name: 'X' },
      { 'X-CSRF-Token': '' },
    )
    expect(res.status).toBe(403)
  })

  it('rejects a CSRF token taken from another session', async () => {
    const a = await createUser(h.pool)
    const b = await createUser(h.pool)
    const clientA = new Client(h)
    const clientB = new Client(h)
    await clientA.login(a.email)
    await clientB.login(b.email)
    const res = await clientA.request(
      'PATCH',
      '/profile',
      { display_name: 'X' },
      { 'X-CSRF-Token': clientB.cookies.get('dp_csrf') ?? '' },
    )
    expect(res.status).toBe(403)
  })

  it('rejects requests from a foreign browser origin, including login', async () => {
    const user = await createUser(h.pool)
    const res = await new Client(h).request(
      'POST',
      '/auth/login',
      { email: user.email, password: PASSWORD },
      { Origin: 'https://evil.example' },
    )
    expect(res.status).toBe(403)
  })
})

describe('profile', () => {
  it('updates display name and locale', async () => {
    const user = await createUser(h.pool)
    const client = new Client(h)
    await client.login(user.email)
    const res = await client.patch('/profile', {
      display_name: 'Budi Baru',
      preferred_locale: 'en',
    })
    expect(res.status).toBe(200)
    expect(res.json).toMatchObject({ display_name: 'Budi Baru', preferred_locale: 'en' })
  })

  it('changing the password signs out other devices and invalidates the old password', async () => {
    const user = await createUser(h.pool)
    const laptop = new Client(h)
    const phone = new Client(h)
    await laptop.login(user.email)
    await phone.login(user.email)

    const weak = await laptop.post('/profile/change-password', {
      current_password: PASSWORD,
      new_password: 'short',
    })
    expect(weak.status).toBe(422)

    const ok = await laptop.post('/profile/change-password', {
      current_password: PASSWORD,
      new_password: 'A-much-better-passphrase-42',
    })
    expect(ok.status).toBe(204)
    expect((await laptop.get('/auth/me')).status).toBe(200)
    expect((await phone.get('/auth/me')).status).toBe(401)
    const oldLogin = await new Client(h).post('/auth/login', {
      email: user.email,
      password: PASSWORD,
    })
    expect(oldLogin.status).toBe(401)
  })
})

describe('"Selalu login di perangkat ini"', () => {
  const ageSession = (minutes: number, token: string) =>
    h.pool.query(
      `UPDATE user_sessions SET last_seen_at = UTC_TIMESTAMP(3) - INTERVAL ? MINUTE
        WHERE id = SHA2(?, 256)`,
      [minutes, token],
    )

  it('keeps a remembered device signed in without an idle limit, in a lasting cookie', async () => {
    const user = await createUser(h.pool)
    const client = new Client(h)
    const res = await client.post('/auth/login', {
      email: user.email,
      password: PASSWORD,
      remember: true,
    })
    expect(res.status).toBe(200)
    const cookie = res.headers.getSetCookie().find((c) => c.startsWith('dp_session=')) ?? ''
    const maxAge = Number(/Max-Age=(\d+)/i.exec(cookie)?.[1])
    expect(maxAge).toBeGreaterThan(29 * 24 * 3600)
    expect(maxAge).toBeLessThanOrEqual(30 * 24 * 3600)

    await ageSession(24 * 60, client.cookies.get('dp_session') ?? '')
    expect((await client.get('/auth/me')).status).toBe(200)
  })

  it('without the tick the cookie ends with the browser and the idle limit applies', async () => {
    const user = await createUser(h.pool)
    const client = new Client(h)
    const res = await client.post('/auth/login', { email: user.email, password: PASSWORD })
    const cookie = res.headers.getSetCookie().find((c) => c.startsWith('dp_session=')) ?? ''
    expect(cookie).not.toMatch(/Max-Age|Expires/i)

    await ageSession(121, client.cookies.get('dp_session') ?? '')
    expect((await client.get('/auth/me')).status).toBe(401)
  })

  it('lists own devices and signs out all the others', async () => {
    const user = await createUser(h.pool)
    const laptop = new Client(h)
    const phone = new Client(h)
    await laptop.request(
      'POST',
      '/auth/login',
      { email: user.email, password: PASSWORD, remember: true },
      { 'X-Forwarded-For': '198.51.100.9, 203.0.113.7' },
    )
    await phone.login(user.email)

    const list = await laptop.get('/profile/sessions')
    expect(list.status).toBe(200)
    expect(list.json).toHaveLength(2)
    const current = list.json.find((d: { current: boolean }) => d.current)
    // Only the address Apache added itself; what the client sent in front of it is not trusted.
    expect(current).toMatchObject({ remembered: true, ip_address: '203.0.113.7' })
    expect(current.key).toHaveLength(16)
    expect(JSON.stringify(list.json)).not.toContain(laptop.cookies.get('dp_session'))

    expect((await laptop.post('/profile/sessions/revoke-others')).status).toBe(204)
    expect((await phone.get('/auth/me')).status).toBe(401)
    expect((await laptop.get('/auth/me')).status).toBe(200)
    expect((await laptop.get('/profile/sessions')).json).toHaveLength(1)
  })

  it('ignores the tick when the Super Admin turned the option off', async () => {
    const admin = new Client(h)
    await admin.login((await createUser(h.pool, { superAdmin: true })).email)
    expect((await admin.put('/admin/settings', { 'auth.remember_days': 0 })).status).toBe(200)
    try {
      const user = await createUser(h.pool)
      const res = await new Client(h).post('/auth/login', {
        email: user.email,
        password: PASSWORD,
        remember: true,
      })
      const cookie = res.headers.getSetCookie().find((c) => c.startsWith('dp_session=')) ?? ''
      expect(cookie).not.toMatch(/Max-Age/i)
      const pub = await new Client(h).get('/settings/public')
      expect(pub.json['auth.remember_days']).toBe(0)
    } finally {
      await admin.put('/admin/settings', { 'auth.remember_days': 30 })
    }
  })
})
