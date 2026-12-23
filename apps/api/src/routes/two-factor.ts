import {
  TWO_FACTOR_CHALLENGE_TRIES,
  loginCodeSchema,
  twoFactorCheckSchema,
  twoFactorConfirmSchema,
  type CurrentUser,
  type SecondStepAnswer,
  type TwoFactorCodes,
  type TwoFactorSetup,
} from '@dashboard/shared'
import { Hono, type Context } from 'hono'
import type { Pool, PoolConnection } from 'mysql2/promise'
import { loginSucceeded, startLoginAttempt } from '../auth/login-attempts.js'
import { requireAdmin, requireAuth, requireSession } from '../auth/middleware.js'
import { verifyPassword } from '../auth/passwords.js'
import { clientIp } from '../auth/sessions.js'
import {
  closeChallenge,
  confirmKey,
  countWrongCode,
  findChallenge,
  isTwoFactorOn,
  newPendingKey,
  replaceBackupCodes,
  resetTwoFactor,
  serverKeys,
  setUpKey,
  turnOffTwoFactor,
  useCode,
  type SecondStep,
} from '../auth/two-factor.js'
import type { TwoFactorKeys } from '../auth/two-factor-keys.js'
import type { AppConfig } from '../config/env.js'
import { selectOne, withTransaction } from '../db/tx.js'
import { writeAudit } from '../lib/audit.js'
import { AppError } from '../lib/errors.js'
import { idParam, parseBody } from '../lib/validation.js'
import type { SettingsService } from '../settings/service.js'
import type { AppEnv, AuthContext } from '../types.js'
import { currentUserDto, signIn } from './auth.js'

/**
 * Two-step verification: the second step of a sign-in, the set-up and the changes on the
 * profile, and the reset by an administrator. Every code is counted like a password: strict
 * per account, so six digits cannot be guessed.
 */

const rateLimited = () =>
  new AppError(429, 'RATE_LIMITED', 'Too many failed attempts. Try again later.')

/** The handle of the sign-in is gone: five minutes passed, or it was used. */
const signInExpired = () =>
  new AppError(401, 'UNAUTHENTICATED', 'The sign-in has expired. Enter the password again.', [
    { field: 'challenge', message: 'CODE_EXPIRED' },
  ])

const wrongCode = (status: 401 | 422) =>
  new AppError(
    status,
    status === 401 ? 'UNAUTHENTICATED' : 'VALIDATION_ERROR',
    'The code is not right.',
    [{ field: 'code', message: 'WRONG_CODE' }],
  )

const isOff = () =>
  new AppError(409, 'CONFLICT', 'Two-step verification is off.', [{ message: 'TWO_FACTOR_OFF' }])

/** Signed in as an administrator: verification is required and cannot be switched off. */
const isRequired = (config: AppConfig, auth: AuthContext) =>
  auth.isAdmin && config.requireAdminTwoFactor

export function twoFactorRoutes(pool: Pool, config: AppConfig, settings: SettingsService) {
  const routes = new Hono<AppEnv>()

  // ------------------------------------------------------------------ the second step of a sign-in

  routes.post('/auth/login/verify', async (c) => {
    const input = await parseBody(c, loginCodeSchema)
    const waiting = await findChallenge(pool, input.challenge, TWO_FACTOR_CHALLENGE_TRIES)
    if (!waiting) throw signInExpired()
    const keys = serverKeys(config)
    const attempt = await startLoginAttempt(pool, waiting.email, clientIp(c))
    if (!attempt) throw rateLimited()
    const userId = String(waiting.user_id)
    const step = await useCode(pool, keys, userId, input.code)
    if (!step) {
      if ((await countWrongCode(pool, waiting.id)) >= TWO_FACTOR_CHALLENGE_TRIES) {
        await closeChallenge(pool, waiting.id)
        throw new AppError(401, 'UNAUTHENTICATED', 'Too many wrong codes.', [
          { field: 'challenge', message: 'CODE_TRIES_USED' },
        ])
      }
      throw wrongCode(401)
    }
    // One handle, one session, also for two requests that arrive together.
    if (!(await closeChallenge(pool, waiting.id))) throw signInExpired()
    await loginSucceeded(pool, attempt)
    const user = await signIn({ pool, c, config, settings }, userId, {
      remember: Number(waiting.remember_device) === 1,
      secondStep: step,
    })
    const answer: SecondStepAnswer = {
      user,
      backup_codes_left: step === 'BACKUP_CODE' ? user.two_factor.backup_codes_left : null,
    }
    return c.json(answer)
  })

  // ------------------------------------------------------------------ set-up and the profile

  // The key to scan. Also for an administrator who may do nothing else yet.
  routes.post('/profile/two-factor/setup', async (c) => {
    const auth = requireSession(c)
    const keys = serverKeys(config)
    const setup: TwoFactorSetup = await withTransaction(pool, (conn) =>
      setUpKey(conn, keys, { id: auth.userId, email: auth.email }, auth.sessionId),
    )
    return c.json(setup)
  })

  // The first code of the new key: on (set-up) or moved (new phone), with ten new backup codes.
  routes.post('/profile/two-factor/confirm', async (c) => {
    const auth = requireSession(c)
    const input = await parseBody(c, twoFactorConfirmSchema)
    const keys = serverKeys(config)
    const backupCodes = await withTransaction(pool, async (conn) => {
      const done = await confirmKey(conn, keys, auth.userId, auth.sessionId, input.code)
      if (done === 'NO_KEY') {
        throw new AppError(409, 'CONFLICT', 'There is no key waiting to be confirmed.', [
          { message: 'NO_PENDING_KEY' },
        ])
      }
      if (done === 'WRONG_CODE') {
        // Only the app proves that the key was scanned, so backup codes do not count here.
        throw new AppError(422, 'VALIDATION_ERROR', 'The code is not right.', [
          { field: 'code', message: 'WRONG_APP_CODE' },
        ])
      }
      const codes = await replaceBackupCodes(conn, keys, auth.userId)
      await writeAudit(conn, c, {
        workspaceId: null,
        entityType: 'user',
        entityId: auth.userId,
        action: done === 'ON' ? 'TWO_FACTOR_ON' : 'TWO_FACTOR_MOVE',
      })
      return codes
    })
    const answer: TwoFactorCodes = {
      backup_codes: backupCodes,
      user: await currentUserDto(pool, auth.userId, config),
    }
    return c.json(answer)
  })

  /**
   * The password first, then a code from the app or a backup code: a wrong password never uses
   * up a code. The code is used in the same transaction as the change it allows.
   */
  async function withPasswordAndCode<T>(
    c: Context<AppEnv>,
    auth: AuthContext,
    keys: TwoFactorKeys,
    change: (conn: PoolConnection, step: SecondStep) => Promise<T>,
  ): Promise<T> {
    const input = await parseBody(c, twoFactorCheckSchema)
    if (!(await isTwoFactorOn(pool, auth.userId))) throw isOff()
    const attempt = await startLoginAttempt(pool, auth.email, clientIp(c))
    if (!attempt) throw rateLimited()
    const row = await selectOne<{ password_hash: string | null }>(
      pool,
      'SELECT password_hash FROM users WHERE id = ?',
      [auth.userId],
    )
    if (!row?.password_hash || !(await verifyPassword(row.password_hash, input.password))) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Current password is incorrect', [
        { field: 'password', message: 'WRONG_PASSWORD' },
      ])
    }
    const result = await withTransaction(pool, async (conn) => {
      const step = await useCode(conn, keys, auth.userId, input.code)
      if (!step) throw wrongCode(422)
      return change(conn, step)
    })
    await loginSucceeded(pool, attempt)
    return result
  }

  routes.post('/profile/two-factor/backup-codes', async (c) => {
    const auth = requireAuth(c)
    const keys = serverKeys(config)
    const backupCodes = await withPasswordAndCode(c, auth, keys, async (conn, step) => {
      const codes = await replaceBackupCodes(conn, keys, auth.userId)
      await writeAudit(conn, c, {
        workspaceId: null,
        entityType: 'user',
        entityId: auth.userId,
        action: 'TWO_FACTOR_BACKUP_CODES',
        newValues: { second_step: step },
      })
      return codes
    })
    const answer: TwoFactorCodes = {
      backup_codes: backupCodes,
      user: await currentUserDto(pool, auth.userId, config),
    }
    return c.json(answer)
  })

  // Another phone: a new key beside the old one, which keeps working until the new one is
  // confirmed (POST /profile/two-factor/confirm).
  routes.post('/profile/two-factor/move', async (c) => {
    const auth = requireAuth(c)
    const keys = serverKeys(config)
    const setup: TwoFactorSetup = await withPasswordAndCode(c, auth, keys, (conn) =>
      newPendingKey(conn, keys, { id: auth.userId, email: auth.email }, auth.sessionId),
    )
    return c.json(setup)
  })

  routes.post('/profile/two-factor/disable', async (c) => {
    const auth = requireAuth(c)
    if (isRequired(config, auth)) {
      throw new AppError(403, 'FORBIDDEN', 'Administrators keep two-step verification on.', [
        { message: 'ADMIN_TWO_FACTOR' },
      ])
    }
    const keys = serverKeys(config)
    await withPasswordAndCode(c, auth, keys, async (conn, step) => {
      await turnOffTwoFactor(conn, auth.userId)
      await writeAudit(conn, c, {
        workspaceId: null,
        entityType: 'user',
        entityId: auth.userId,
        action: 'TWO_FACTOR_OFF',
        newValues: { second_step: step },
      })
    })
    const user: CurrentUser = await currentUserDto(pool, auth.userId, config)
    return c.json(user)
  })

  return routes
}

/** Administrators help an account that lost its phone and its backup codes. */
export function twoFactorAdminRoutes(pool: Pool) {
  const routes = new Hono<AppEnv>()

  routes.post('/users/:user/two-factor/reset', async (c) => {
    const actor = requireAdmin(c)
    const userId = idParam(c, 'user')
    await withTransaction(pool, async (conn) => {
      const target = await selectOne<{ is_admin: number; is_permanent: number }>(
        conn,
        `SELECT EXISTS (SELECT 1 FROM user_system_roles r WHERE r.user_id = u.id) AS is_admin,
                EXISTS (SELECT 1 FROM user_system_roles r
                         WHERE r.user_id = u.id AND r.is_permanent = 1) AS is_permanent
           FROM users u WHERE u.id = ? AND u.deleted_at IS NULL FOR UPDATE`,
        [userId],
      )
      if (!target) throw new AppError(404, 'NOT_FOUND', 'Account not found.')
      // Somebody who reset their own would skip the code; their profile asks for it instead.
      if (userId === actor.userId) {
        throw new AppError(403, 'FORBIDDEN', 'Your own account is not reset here.', [
          { field: 'user', message: 'OWN_ACCOUNT' },
        ])
      }
      // The owner account is recovered on the server only, by the owner.
      if (Number(target.is_permanent) === 1) {
        throw new AppError(
          403,
          'FORBIDDEN',
          'The permanent Super Admin is recovered on the server only.',
          [{ field: 'user', message: 'PERMANENT_SUPER_ADMIN' }],
        )
      }
      // An administrator cannot take over another administrator's account.
      if (Number(target.is_admin) === 1 && !actor.isSuperAdmin) {
        throw new AppError(403, 'FORBIDDEN', 'Super Admin only.')
      }
      if (!(await resetTwoFactor(conn, userId))) throw isOff()
      await writeAudit(conn, c, {
        workspaceId: null,
        entityType: 'user',
        entityId: userId,
        action: 'TWO_FACTOR_RESET',
      })
    })
    return c.body(null, 204)
  })

  return routes
}
