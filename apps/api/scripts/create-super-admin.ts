/**
 * Create (or promote) a Super Admin account from the server command line.
 * Never exposed over HTTP. Uses the API's database settings (apps/api/.env).
 *
 *   npm run admin:create-super -w @dashboard/api -- --email admin@example.go.id --name "Nama Admin"
 *   ... --reset-password     also issue a new temporary password for an existing account
 *   ... --reset-two-factor   turn off two-step verification of an existing account (a lost
 *                            phone and lost backup codes); alone, it changes nothing else
 *
 * The temporary password is printed ONCE and stored only as an Argon2id hash.
 */
import { parseArgs } from 'node:util'
import { emailSchema } from '@dashboard/shared'
import { hashPassword } from '../src/auth/passwords.js'
import { revokeUserSessions } from '../src/auth/sessions.js'
import { resetTwoFactor } from '../src/auth/two-factor.js'
import { loadConfig } from '../src/config/env.js'
import { loadEnvironment } from '../src/config/load-env.js'
import { createPool } from '../src/db/pool.js'
import { execute, insertedId, selectOne, withTransaction } from '../src/db/tx.js'
import { temporaryPassword } from '../src/lib/crypto.js'

loadEnvironment()

/** A request the script turns down with a sentence instead of a stack trace. */
class Refused extends Error {}

const { values } = parseArgs({
  options: {
    email: { type: 'string' },
    name: { type: 'string' },
    'reset-password': { type: 'boolean', default: false },
    'reset-two-factor': { type: 'boolean', default: false },
  },
})

const resetCode = values['reset-two-factor']
/** Only the verification of an existing account: no role, no password, nothing else. */
const codeOnly = resetCode && !values.name && !values['reset-password']
const email = emailSchema.safeParse(values.email ?? '')
if (!email.success || (!values.name && !values['reset-password'] && !resetCode)) {
  console.error(
    'Usage: --email <address> --name "<display name>" [--reset-password] [--reset-two-factor]\n' +
      '       --email <address> --reset-two-factor',
  )
  process.exit(1)
}

const config = loadConfig(process.env)
if (!config.db) {
  console.error('Database settings (DB_HOST, DB_NAME, DB_USER, DB_PASSWORD) are required.')
  process.exit(1)
}

const pool = createPool(config.db)
try {
  const password = temporaryPassword()
  const passwordHash = await hashPassword(password)
  const outcome = await withTransaction(pool, async (conn) => {
    const existing = await selectOne<{ id: string }>(conn, 'SELECT id FROM users WHERE email = ?', [
      email.data,
    ])
    if (!existing && resetCode) {
      throw new Refused('[admin] No account has this e-mail, so there is no verification to reset.')
    }
    let userId: string
    let issuedPassword = false
    let codeReset = false
    if (existing && resetCode) {
      userId = String(existing.id)
      // Off, backup codes and an unfinished move gone, signed out on every device.
      codeReset = await resetTwoFactor(conn, userId)
      if (codeReset) {
        await execute(
          conn,
          `INSERT INTO audit_logs (actor_id, entity_type, entity_id, action_code, request_id)
           VALUES (NULL, 'user', ?, 'TWO_FACTOR_RESET', 'cli:create-super-admin')`,
          [userId],
        )
      }
      if (codeOnly) return { userId, created: false, issuedPassword, codeReset, promoted: false }
    }
    if (existing) {
      userId = String(existing.id)
      await execute(conn, 'UPDATE users SET is_active = 1 WHERE id = ?', [userId])
      if (values['reset-password']) {
        await execute(conn, 'UPDATE users SET password_hash = ? WHERE id = ?', [
          passwordHash,
          userId,
        ])
        await revokeUserSessions(conn, userId)
        issuedPassword = true
      }
    } else {
      const result = await execute(
        conn,
        `INSERT INTO users (display_name, email, password_hash, auth_provider)
         VALUES (?, ?, ?, 'LOCAL')`,
        [values.name, email.data, passwordHash],
      )
      userId = insertedId(result)
      issuedPassword = true
    }
    await execute(
      conn,
      `INSERT IGNORE INTO user_system_roles (user_id, role_code) VALUES (?, 'SUPER_ADMIN')`,
      [userId],
    )
    await execute(
      conn,
      `INSERT INTO audit_logs (actor_id, entity_type, entity_id, action_code, new_values_json, request_id)
       VALUES (NULL, 'user', ?, 'UPDATE', ?, 'cli:create-super-admin')`,
      [userId, JSON.stringify({ granted: 'SUPER_ADMIN', email: email.data })],
    )
    return { userId, created: !existing, issuedPassword, codeReset, promoted: true }
  })

  if (outcome.promoted) {
    console.log(
      `[admin] ${outcome.created ? 'Created' : 'Updated'} Super Admin ${email.data} (id ${outcome.userId}).`,
    )
  }
  if (resetCode) {
    console.log(
      outcome.codeReset
        ? `[admin] Two-step verification of ${email.data} is off, its backup codes are void and the account is signed out everywhere. An administrator account sets it up again at its next sign-in.`
        : `[admin] Two-step verification of ${email.data} was already off.`,
    )
  }
  if (outcome.issuedPassword) {
    console.log('[admin] Temporary password (shown once, change it after first login):')
    console.log(`        ${password}`)
  }
} catch (error) {
  if (!(error instanceof Refused)) throw error
  console.error(error.message)
  process.exitCode = 1
} finally {
  await pool.end()
}
