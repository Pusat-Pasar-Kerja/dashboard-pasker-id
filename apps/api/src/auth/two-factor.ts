import {
  TWO_FACTOR_CHALLENGE_MINUTES,
  groupKey,
  normalizeAppCode,
  readTypedCode,
  type TwoFactorChallenge,
  type TwoFactorSetup,
  type TwoFactorStatus,
} from '@dashboard/shared'
import type { AppConfig } from '../config/env.js'
import { execute, iso, selectOne, type Db } from '../db/tx.js'
import { randomToken, sha256Hex } from '../lib/crypto.js'
import { AppError } from '../lib/errors.js'
import { revokeUserSessions } from './sessions.js'
import { base32Decode, matchStep, newTotpKey, otpauthUri } from './totp.js'
import { newBackupCodes, shownCodes, twoFactorKeys, type TwoFactorKeys } from './two-factor-keys.js'

/**
 * Two-step verification of accounts: the sealed key of the authenticator app, its backup codes
 * and the sign-ins that wait for a code. Every code works once, also when two requests arrive
 * together: what is used is written on the condition of the old value, and exactly one row
 * must change.
 */

/** How the second step was done, as the activity log records it. */
export type SecondStep = 'APP_CODE' | 'BACKUP_CODE'

/** An unfinished set-up keeps its key this long, so a page that reloads shows the same QR code. */
const PENDING_HOURS = 24

interface TwoFactorRow {
  secret_encrypted: string | null
  enabled_at: Date | null
  last_step: string | number
  pending_secret_encrypted: string | null
  pending_created_at: Date | null
}

/** The server cannot read or seal app keys (no CONNECTION_PASSWORD_KEY, or another one). */
export const keyMissing = () =>
  new AppError(503, 'SERVICE_UNAVAILABLE', 'Two-step verification is not available.', [
    { message: 'TWO_FACTOR_KEY_MISSING' },
  ])

/** The keys of this server; refuses when there are none. */
export function serverKeys(config: AppConfig): TwoFactorKeys {
  const keys = twoFactorKeys(config.connectionKey())
  if (!keys) throw keyMissing()
  return keys
}

async function readRow(db: Db, userId: string, lock = false): Promise<TwoFactorRow | null> {
  return selectOne<TwoFactorRow>(
    db,
    `SELECT secret_encrypted, enabled_at, last_step, pending_secret_encrypted, pending_created_at
       FROM user_two_factor WHERE user_id = ?${lock ? ' FOR UPDATE' : ''}`,
    [userId],
  )
}

/** True while codes are asked at sign-in. */
export async function isTwoFactorOn(db: Db, userId: string): Promise<boolean> {
  return Boolean((await readRow(db, userId))?.enabled_at)
}

export async function backupCodesLeft(db: Db, userId: string): Promise<number> {
  const row = await selectOne<{ left_over: number }>(
    db,
    'SELECT COUNT(*) AS left_over FROM user_backup_codes WHERE user_id = ? AND used_at IS NULL',
    [userId],
  )
  return Number(row?.left_over ?? 0)
}

/**
 * What the pages need to know. Administrators must have it (except where the server cannot
 * keep keys: they are never locked out by a missing setting); editors are reminded.
 */
export async function twoFactorStatus(
  db: Db,
  config: AppConfig,
  userId: string,
  role: { isAdmin: boolean; isEditor: boolean },
): Promise<TwoFactorStatus> {
  const row = await readRow(db, userId)
  const enabledAt = row?.enabled_at ?? null
  const enabled = enabledAt !== null
  const available = config.connectionKey() !== null
  const required = role.isAdmin && config.requireAdminTwoFactor
  return {
    enabled,
    enabled_at: iso(enabledAt),
    required,
    must_set_up: required && !enabled && available,
    remind: !enabled && !role.isAdmin && role.isEditor && available,
    available,
    backup_codes_left: enabled ? await backupCodesLeft(db, userId) : null,
  }
}

/**
 * Use one typed code of an account whose verification is on: a code from the app (only a
 * time step after the last one used) or an unused backup code. null = not a valid code now.
 */
export async function useCode(
  db: Db,
  keys: TwoFactorKeys,
  userId: string,
  typed: string,
  nowMs = Date.now(),
): Promise<SecondStep | null> {
  const code = readTypedCode(typed)
  if (!code) return null
  const row = await readRow(db, userId)
  if (!row?.secret_encrypted || !row.enabled_at) return null
  // Opened first even for a backup code: with another server key their HMACs differ too, and
  // the person then hears that the server is the problem, not the code.
  const appKey = openKey(keys, row.secret_encrypted, userId)
  if (code.kind === 'BACKUP') {
    const used = await execute(
      db,
      `UPDATE user_backup_codes SET used_at = UTC_TIMESTAMP(3)
        WHERE user_id = ? AND code_hmac = ? AND used_at IS NULL`,
      [userId, keys.backupHmac(userId, code.code)],
    )
    return used.affectedRows === 1 ? 'BACKUP_CODE' : null
  }
  const step = matchStep(appKey, code.code, nowMs, Number(row.last_step))
  if (step === null) return null
  const used = await execute(
    db,
    `UPDATE user_two_factor SET last_step = ?
      WHERE user_id = ? AND last_step < ? AND secret_encrypted = ?`,
    [step, userId, step, row.secret_encrypted],
  )
  return used.affectedRows === 1 ? 'APP_CODE' : null
}

/** The bytes of a sealed app key; a key this server cannot open stops everything. */
function openKey(keys: TwoFactorKeys, sealed: string, userId: string): Buffer {
  const key = keys.open(sealed, userId)
  const bytes = key === null ? null : base32Decode(key)
  if (!bytes || bytes.length === 0) throw keyMissing()
  return bytes
}

/**
 * The key to scan while verification is off: the unfinished one of the last day again when
 * this session asked for it, or a new one. Never while it is on, so a session alone can never
 * read the key in use. Another session gets a new key, and the old one stops: a key somebody
 * saw with a stolen password is gone once the owner starts the set-up.
 */
export async function setUpKey(
  db: Db,
  keys: TwoFactorKeys,
  user: { id: string; email: string },
  sessionId: string,
): Promise<TwoFactorSetup> {
  const row = await readRow(db, user.id, true)
  if (row?.enabled_at) {
    throw new AppError(409, 'CONFLICT', 'Two-step verification is already on.', [
      { message: 'TWO_FACTOR_ON' },
    ])
  }
  const fresh =
    row?.pending_secret_encrypted && row.pending_created_at
      ? Date.now() - row.pending_created_at.getTime() < PENDING_HOURS * 3_600_000
      : false
  const kept =
    fresh && row?.pending_secret_encrypted
      ? keys.open(row.pending_secret_encrypted, user.id, sessionId)
      : null
  return kept ? scan(kept, user.email) : newPendingKey(db, keys, user, sessionId)
}

/**
 * A new key beside the one in use (moving to another phone): the old one works until then.
 * Only the session that asked for it can confirm it.
 */
export async function newPendingKey(
  db: Db,
  keys: TwoFactorKeys,
  user: { id: string; email: string },
  sessionId: string,
): Promise<TwoFactorSetup> {
  const key = newTotpKey()
  await execute(
    db,
    `INSERT INTO user_two_factor (user_id, pending_secret_encrypted, pending_created_at)
     VALUES (?, ?, UTC_TIMESTAMP(3))
     ON DUPLICATE KEY UPDATE pending_secret_encrypted = VALUES(pending_secret_encrypted),
                             pending_created_at = VALUES(pending_created_at)`,
    [user.id, keys.seal(key, user.id, sessionId)],
  )
  return scan(key, user.email)
}

const scan = (key: string, email: string): TwoFactorSetup => ({
  key: groupKey(key),
  uri: otpauthUri(key, email),
})

/**
 * The first code of the new key, in the session that asked for the key: verification goes on
 * (set-up) or moves to the new phone. Only a code from the app counts, because only it proves
 * the key was scanned.
 */
export async function confirmKey(
  db: Db,
  keys: TwoFactorKeys,
  userId: string,
  sessionId: string,
  typed: string,
  nowMs = Date.now(),
): Promise<'ON' | 'MOVED' | 'WRONG_CODE' | 'NO_KEY'> {
  const row = await readRow(db, userId, true)
  if (!row?.pending_secret_encrypted) return 'NO_KEY'
  const code = normalizeAppCode(typed)
  if (!code) return 'WRONG_CODE'
  const pending = keys.open(row.pending_secret_encrypted, userId, sessionId)
  const bytes = pending === null ? null : base32Decode(pending)
  if (!pending || !bytes || bytes.length === 0) return 'NO_KEY'
  // Any step of the window: the old phone may have used this very half minute already.
  const step = matchStep(bytes, code, nowMs)
  if (step === null) return 'WRONG_CODE'
  // The key in use is sealed for the account alone, so every session can check its codes.
  const moved = await execute(
    db,
    `UPDATE user_two_factor
        SET secret_encrypted = ?,
            enabled_at = COALESCE(enabled_at, UTC_TIMESTAMP(3)),
            last_step = GREATEST(last_step, ?),
            pending_secret_encrypted = NULL,
            pending_created_at = NULL
      WHERE user_id = ? AND pending_secret_encrypted = ?`,
    [keys.seal(pending, userId), step, userId, row.pending_secret_encrypted],
  )
  if (moved.affectedRows !== 1) return 'NO_KEY'
  return row.enabled_at ? 'MOVED' : 'ON'
}

/** Ten new backup codes; the old ones end at once. Shown once, stored only as HMACs. */
export async function replaceBackupCodes(
  db: Db,
  keys: TwoFactorKeys,
  userId: string,
): Promise<string[]> {
  await execute(db, 'DELETE FROM user_backup_codes WHERE user_id = ?', [userId])
  const codes = newBackupCodes()
  await execute(
    db,
    `INSERT INTO user_backup_codes (user_id, code_hmac) VALUES ${codes.map(() => '(?, ?)').join(', ')}`,
    codes.flatMap((code) => [userId, keys.backupHmac(userId, code)]),
  )
  return shownCodes(codes)
}

/**
 * Verification off: the key, an unfinished move, the backup codes and waiting sign-ins all end.
 * true when it was on.
 */
export async function turnOffTwoFactor(db: Db, userId: string): Promise<boolean> {
  const row = await readRow(db, userId, true)
  for (const table of ['user_backup_codes', 'two_factor_challenges', 'user_two_factor']) {
    await execute(db, `DELETE FROM ${table} WHERE user_id = ?`, [userId])
  }
  return Boolean(row?.enabled_at)
}

/** Reset by an administrator or on the server: off, and signed out on every device. */
export async function resetTwoFactor(db: Db, userId: string): Promise<boolean> {
  const wasOn = await turnOffTwoFactor(db, userId)
  await revokeUserSessions(db, userId)
  return wasOn
}

// ------------------------------------------------------------------ the second step of a sign-in

export interface WaitingSignIn {
  id: string
  user_id: string
  email: string
  remember_device: number
  failed_attempts: number
}

/** The password was right: a one-time handle that waits five minutes for the code. */
export async function openChallenge(
  db: Db,
  userId: string,
  remember: boolean,
): Promise<TwoFactorChallenge> {
  const token = randomToken()
  const expires = new Date(Date.now() + TWO_FACTOR_CHALLENGE_MINUTES * 60_000)
  await execute(
    db,
    `INSERT INTO two_factor_challenges (id, user_id, remember_device, expires_at)
     VALUES (?, ?, ?, ?)`,
    [sha256Hex(token), userId, remember ? 1 : 0, expires],
  )
  return { challenge: token, expires_at: expires.toISOString() }
}

/** A sign-in that still waits for its code, of an account that may still sign in. */
export async function findChallenge(
  db: Db,
  token: string,
  tries: number,
): Promise<WaitingSignIn | null> {
  return selectOne<WaitingSignIn>(
    db,
    `SELECT c.id, c.user_id, u.email, c.remember_device, c.failed_attempts
       FROM two_factor_challenges c
       JOIN users u ON u.id = c.user_id
      WHERE c.id = ? AND c.expires_at > UTC_TIMESTAMP(3) AND c.failed_attempts < ?
        AND u.is_active = 1 AND u.deleted_at IS NULL AND u.password_hash IS NOT NULL`,
    [sha256Hex(token), tries],
  )
}

/** One more wrong code; the number of wrong codes so far. */
export async function countWrongCode(db: Db, challengeId: string): Promise<number> {
  await execute(
    db,
    'UPDATE two_factor_challenges SET failed_attempts = failed_attempts + 1 WHERE id = ?',
    [challengeId],
  )
  const row = await selectOne<{ failed_attempts: number }>(
    db,
    'SELECT failed_attempts FROM two_factor_challenges WHERE id = ?',
    [challengeId],
  )
  return Number(row?.failed_attempts ?? Number.MAX_SAFE_INTEGER)
}

/** The handle ends: true for the one request that may sign in with it. */
export async function closeChallenge(db: Db, challengeId: string): Promise<boolean> {
  const closed = await execute(db, 'DELETE FROM two_factor_challenges WHERE id = ?', [challengeId])
  return closed.affectedRows === 1
}
