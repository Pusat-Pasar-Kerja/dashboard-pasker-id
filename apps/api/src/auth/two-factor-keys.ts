import {
  BACKUP_CODE_ALPHABET,
  BACKUP_CODE_COUNT,
  BACKUP_CODE_LENGTH,
  formatBackupCode,
} from '@dashboard/shared'
import { createHmac, hkdfSync, randomInt } from 'node:crypto'
import { KEY_BYTES, openPassword, sealPassword } from '../data/connection-password.js'

/**
 * The keys of two-step verification come from the one server key that already seals connection
 * passwords (CONNECTION_PASSWORD_KEY), each through HKDF-SHA256 with its own name, so no new
 * setting is needed and a key made for one purpose never opens another.
 */
const SEAL_INFO = 'dashboard-pasker-id two-factor'
const BACKUP_INFO = 'dashboard-pasker-id two-factor backup codes'

export interface TwoFactorKeys {
  /**
   * Seal the key of an authenticator app for one account. A key that still waits to be
   * confirmed is sealed for the session that asked for it as well.
   */
  seal(appKey: string, userId: string, sessionId?: string): string
  /**
   * The key of an authenticator app, or null when it was sealed for another account, another
   * session or another server key.
   */
  open(stored: string, userId: string, sessionId?: string): string | null
  /** What is stored of a backup code (normalised, without the dash). */
  backupHmac(userId: string, code: string): string
}

const derive = (master: Buffer, info: string) =>
  Buffer.from(hkdfSync('sha256', master, Buffer.alloc(0), info, KEY_BYTES))

/**
 * Sealed together with the account number: a value copied to another account in the database
 * does not open there. A waiting key carries its session too, so somebody who once signed in
 * with a stolen password cannot keep it for the day its owner confirms it.
 */
const binding = (userId: string, sessionId?: string) =>
  JSON.stringify(
    sessionId === undefined
      ? ['user_two_factor', userId]
      : ['user_two_factor_pending', userId, sessionId],
  )

/** null when the server has no key: nothing can be set up, nothing sealed can be read. */
export function twoFactorKeys(master: Buffer | null): TwoFactorKeys | null {
  if (!master || master.length !== KEY_BYTES) return null
  const sealKey = derive(master, SEAL_INFO)
  const backupKey = derive(master, BACKUP_INFO)
  return {
    seal: (appKey, userId, sessionId) => sealPassword(appKey, sealKey, binding(userId, sessionId)),
    open: (stored, userId, sessionId) => openPassword(stored, sealKey, binding(userId, sessionId)),
    backupHmac: (userId, code) =>
      createHmac('sha256', backupKey).update(`${userId}:${code}`, 'utf8').digest('hex'),
  }
}

/** Ten new backup codes (normalised), each different, from the easy-to-read letters. */
export function newBackupCodes(count = BACKUP_CODE_COUNT): string[] {
  const codes = new Set<string>()
  while (codes.size < count) {
    let code = ''
    for (let i = 0; i < BACKUP_CODE_LENGTH; i += 1) {
      // randomInt draws without bias, so every letter is equally likely.
      code += BACKUP_CODE_ALPHABET.charAt(randomInt(BACKUP_CODE_ALPHABET.length))
    }
    codes.add(code)
  }
  return [...codes]
}

/** As they are shown once: K7Q2M-X9DPA. */
export const shownCodes = (codes: string[]) => codes.map(formatBackupCode)
