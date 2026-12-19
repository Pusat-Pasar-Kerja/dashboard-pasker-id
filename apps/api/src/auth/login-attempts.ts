import type { Pool } from 'mysql2/promise'
import { execute, insertedId, selectOne } from '../db/tx.js'
import { sha256Hex } from '../lib/crypto.js'

/** Adaptive lockout, persisted so a restart does not reset it. */
export const LOGIN_WINDOW_MINUTES = 15
export const MAX_FAILURES_PER_EMAIL = 5
export const MAX_FAILURES_PER_IP = 30

export function emailHash(email: string): string {
  return sha256Hex(email.trim().toLowerCase())
}

/**
 * Note an attempt before the password is looked at, and say whether it may go on. It counts as
 * failed until the opposite is known, so attempts that arrive together cannot slip past the
 * limit while the first ones are still being checked. null = blocked.
 */
export async function startLoginAttempt(
  pool: Pool,
  email: string,
  ip: string | null,
): Promise<string | null> {
  const id = insertedId(
    await execute(
      pool,
      'INSERT INTO auth_login_attempts (email_hash, ip_address, succeeded) VALUES (?, ?, 0)',
      [emailHash(email), ip],
    ),
  )
  const row = await selectOne<{ by_email: number; by_ip: number }>(
    pool,
    `SELECT
       SUM(email_hash = ?) AS by_email,
       SUM(? IS NOT NULL AND ip_address = ?) AS by_ip
     FROM auth_login_attempts
     WHERE succeeded = 0 AND attempted_at > UTC_TIMESTAMP(3) - INTERVAL ? MINUTE`,
    [emailHash(email), ip, ip, LOGIN_WINDOW_MINUTES],
  )
  const blocked =
    Number(row?.by_email ?? 0) > MAX_FAILURES_PER_EMAIL ||
    Number(row?.by_ip ?? 0) > MAX_FAILURES_PER_IP
  if (!blocked) return id
  // Nothing was tried, so waiting stays at fifteen minutes however often somebody knocks.
  await execute(pool, 'DELETE FROM auth_login_attempts WHERE id = ?', [id])
  return null
}

export async function loginSucceeded(pool: Pool, attemptId: string): Promise<void> {
  await execute(pool, 'UPDATE auth_login_attempts SET succeeded = 1 WHERE id = ?', [attemptId])
}
