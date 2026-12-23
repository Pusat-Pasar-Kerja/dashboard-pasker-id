import { z } from 'zod'
import type { CurrentUser } from './dto.js'

/**
 * Two-step verification ("Verifikasi Dua Langkah"): after the password, a 6-digit code from an
 * authenticator app (TOTP, RFC 6238) or one of ten one-time backup codes. Required for
 * administrators, offered to everyone else.
 */

/** The name the authenticator app shows above the codes of this website. */
export const TWO_FACTOR_ISSUER = 'Dashboard Pasker ID'
export const TWO_FACTOR_DIGITS = 6
export const TWO_FACTOR_PERIOD_SECONDS = 30
/** How long the second step of a sign-in waits for its code. */
export const TWO_FACTOR_CHALLENGE_MINUTES = 5
/** Wrong codes one sign-in may try before the password is asked again. */
export const TWO_FACTOR_CHALLENGE_TRIES = 5

export const BACKUP_CODE_COUNT = 10
/** At this many unused backup codes or fewer, the account is asked to make new ones. */
export const BACKUP_CODES_LOW = 3
/** Letters and digits that cannot be taken for one another: no 0, O, 1, I, L or U. */
export const BACKUP_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTVWXYZ23456789'
/** Two groups of five, shown as K7Q2M-X9DPA. */
export const BACKUP_CODE_LENGTH = 10

const BACKUP_CODE = new RegExp(`^[${BACKUP_CODE_ALPHABET}]{${BACKUP_CODE_LENGTH}}$`)
const APP_CODE = new RegExp(`^\\d{${TWO_FACTOR_DIGITS}}$`)
/** People copy codes with spaces and dashes; neither is part of a code. */
const SEPARATORS = /[\s-]/g

/** A typed backup code in any case, with or without the dash ("k7q2m x9dpa"), or null. */
export function normalizeBackupCode(text: string): string | null {
  const plain = text.toUpperCase().replace(SEPARATORS, '')
  return BACKUP_CODE.test(plain) ? plain : null
}

/** K7Q2MX9DPA -> K7Q2M-X9DPA, as it is shown, copied and printed. */
export function formatBackupCode(plain: string): string {
  const half = BACKUP_CODE_LENGTH / 2
  return `${plain.slice(0, half)}-${plain.slice(half)}`
}

/** A typed app code without spaces ("123 456" -> "123456"), or null. */
export function normalizeAppCode(text: string): string | null {
  const plain = text.replace(SEPARATORS, '')
  return APP_CODE.test(plain) ? plain : null
}

/** What a typed code is: one from the app, a backup code, or neither (null). */
export type TypedCode = { kind: 'APP' | 'BACKUP'; code: string }

export function readTypedCode(text: string): TypedCode | null {
  const app = normalizeAppCode(text)
  if (app) return { kind: 'APP', code: app }
  const backup = normalizeBackupCode(text)
  return backup ? { kind: 'BACKUP', code: backup } : null
}

/** The key in groups of four, for people who type it into the app by hand. */
export function groupKey(key: string): string {
  return key.replace(/(.{4})(?=.)/g, '$1 ')
}

/** Two-step verification of the signed-in account, as the profile and the pages need it. */
export interface TwoFactorStatus {
  /** Codes are asked at every sign-in. */
  enabled: boolean
  /** When it was switched on (UTC); null while it is off. */
  enabled_at: string | null
  /** Administrators must have it, so they cannot switch it off. */
  required: boolean
  /** An administrator without it: no page opens until it is set up. */
  must_set_up: boolean
  /** An editor without it: a calm reminder on their pages. */
  remind: boolean
  /** The server holds the key that seals the app keys; without it nothing can be set up. */
  available: boolean
  /** Unused backup codes while it is on; null while it is off. */
  backup_codes_left: number | null
}

/** The password was right and the account asks for a code: the second step of a sign-in. */
export interface TwoFactorChallenge {
  /** One-time handle of this sign-in, kept in the page's memory only. */
  challenge: string
  expires_at: string
}

/** What a sign-in answers: signed in, or a code is still needed. */
export type LoginAnswer = { user: CurrentUser } | { two_factor: TwoFactorChallenge }

export interface SecondStepAnswer {
  user: CurrentUser
  /** Signed in with a backup code: how many are left. null for a code from the app. */
  backup_codes_left: number | null
}

/** A new key to scan: at set-up and when the account moves to another phone. */
export interface TwoFactorSetup {
  /** The key in groups of four. */
  key: string
  /** The otpauth:// address inside the QR code. */
  uri: string
}

/** Fresh backup codes, shown once and never again. */
export interface TwoFactorCodes {
  backup_codes: string[]
  user: CurrentUser
}

/** Two-step verification of an account in the account list of the administrators. */
export interface AccountTwoFactor {
  enabled_at: string
}

/** A code as typed; the server reads whether it came from the app or is a backup code. */
const typedCode = z.string().trim().min(1).max(40)

/** Second step of a sign-in. */
export const loginCodeSchema = z.object({
  challenge: z.string().regex(/^[A-Za-z0-9_-]{20,200}$/),
  code: typedCode,
})

/** The first code of a newly scanned key: only the app can give it. */
export const twoFactorConfirmSchema = z.object({ code: typedCode })

/** New backup codes, another phone, switching off: the password first, then a code. */
export const twoFactorCheckSchema = z.object({
  password: z.string().min(1).max(128),
  code: typedCode,
})
