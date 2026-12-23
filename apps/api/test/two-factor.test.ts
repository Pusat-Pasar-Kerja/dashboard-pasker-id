import { BACKUP_CODE_ALPHABET, normalizeBackupCode } from '@dashboard/shared'
import { randomBytes } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import {
  base32Decode,
  base32Encode,
  hotp,
  matchStep,
  newTotpKey,
  otpauthUri,
  timeStep,
  totp,
} from '../src/auth/totp.js'
import { newBackupCodes, shownCodes, twoFactorKeys } from '../src/auth/two-factor-keys.js'

/** The key of the test vectors in RFC 4226 and RFC 6238 (SHA-1). */
const RFC_KEY = Buffer.from('12345678901234567890', 'ascii')
/** The form the database check of migration 0006 accepts. */
const SEALED = /^v[0-9]+[.][A-Za-z0-9_-]+[.][A-Za-z0-9_-]+[.][A-Za-z0-9_-]+$/
const MASTER = randomBytes(32)

describe('codes of authenticator apps', () => {
  it('gives the HOTP values of RFC 4226', () => {
    const expected = [
      '755224',
      '287082',
      '359152',
      '969429',
      '338314',
      '254676',
      '287922',
      '162583',
      '399871',
      '520489',
    ]
    expect(expected.map((_, counter) => hotp(RFC_KEY, counter))).toEqual(expected)
  })

  it.each([
    [59, '94287082'],
    [1111111109, '07081804'],
    [1111111111, '14050471'],
    [1234567890, '89005924'],
    [2000000000, '69279037'],
    [20000000000, '65353130'],
  ])('gives the TOTP value of RFC 6238 at %i seconds', (seconds, code) => {
    expect(totp(RFC_KEY, seconds * 1000, 8)).toBe(code)
    // Six digits, as the apps show them: the same number, cut to its last six.
    expect(totp(RFC_KEY, seconds * 1000)).toBe(code.slice(2))
  })

  it('counts time in steps of 30 seconds', () => {
    expect(timeStep(0)).toBe(0)
    expect(timeStep(29_999)).toBe(0)
    expect(timeStep(30_000)).toBe(1)
    expect(timeStep(59_000)).toBe(1)
  })

  it('accepts the code of the step before and after, not further', () => {
    const now = 1_234_567_890_000
    const step = timeStep(now)
    expect(matchStep(RFC_KEY, hotp(RFC_KEY, step), now)).toBe(step)
    expect(matchStep(RFC_KEY, hotp(RFC_KEY, step - 1), now)).toBe(step - 1)
    expect(matchStep(RFC_KEY, hotp(RFC_KEY, step + 1), now)).toBe(step + 1)
    expect(matchStep(RFC_KEY, hotp(RFC_KEY, step - 2), now)).toBeNull()
    expect(matchStep(RFC_KEY, hotp(RFC_KEY, step + 2), now)).toBeNull()
  })

  it('never takes a code of a step that was used already', () => {
    const now = 1_234_567_890_000
    const step = timeStep(now)
    expect(matchStep(RFC_KEY, hotp(RFC_KEY, step), now, step)).toBeNull()
    expect(matchStep(RFC_KEY, hotp(RFC_KEY, step - 1), now, step - 1)).toBeNull()
    expect(matchStep(RFC_KEY, hotp(RFC_KEY, step), now, step - 1)).toBe(step)
  })
})

describe('keys in base32', () => {
  it.each([
    ['', ''],
    ['f', 'MY'],
    ['fo', 'MZXQ'],
    ['foo', 'MZXW6'],
    ['foob', 'MZXW6YQ'],
    ['fooba', 'MZXW6YTB'],
    ['foobar', 'MZXW6YTBOI'],
    ['12345678901234567890', 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'],
  ])('writes "%s" as RFC 4648 does', (text, encoded) => {
    expect(base32Encode(Buffer.from(text, 'ascii'))).toBe(encoded)
    expect(base32Decode(encoded)?.toString('ascii')).toBe(text)
  })

  it('reads a key typed in small letters, with spaces and padding', () => {
    expect(base32Decode('mzxw 6ytb oi======')?.toString('ascii')).toBe('foobar')
    expect(base32Decode('MZXW1')).toBeNull()
  })

  it('makes new keys of 160 bits that differ every time', () => {
    const keys = new Set(Array.from({ length: 20 }, newTotpKey))
    expect(keys.size).toBe(20)
    for (const key of keys) {
      expect(key).toMatch(/^[A-Z2-7]{32}$/)
      expect(base32Decode(key)).toHaveLength(20)
    }
  })

  it('names the website and the account in the address of the QR code', () => {
    const uri = otpauthUri('JBSWY3DPEHPK3PXP', 'sari@contoh.test')
    expect(uri).toBe(
      'otpauth://totp/Dashboard%20Pasker%20ID:sari%40contoh.test?secret=JBSWY3DPEHPK3PXP' +
        '&issuer=Dashboard%20Pasker%20ID&algorithm=SHA1&digits=6&period=30',
    )
  })
})

describe('sealed keys and backup codes', () => {
  it('has no keys without the key of the server', () => {
    expect(twoFactorKeys(null)).toBeNull()
    expect(twoFactorKeys(Buffer.alloc(16))).toBeNull()
  })

  it('opens a sealed key only for its own account and with its own server key', () => {
    const keys = twoFactorKeys(MASTER)!
    const appKey = newTotpKey()
    const sealed = keys.seal(appKey, '7')
    expect(sealed).toMatch(SEALED)
    expect(sealed).not.toContain(appKey)
    expect(keys.open(sealed, '7')).toBe(appKey)
    // Copied to another account in the database, it opens nothing.
    expect(keys.open(sealed, '8')).toBeNull()
    expect(twoFactorKeys(randomBytes(32))!.open(sealed, '7')).toBeNull()
    expect(keys.open(`${sealed.slice(0, -2)}AA`, '7')).toBeNull()
  })

  it('opens a key that waits to be confirmed only in the session that asked for it', () => {
    const keys = twoFactorKeys(MASTER)!
    const appKey = newTotpKey()
    const waiting = keys.seal(appKey, '7', 'sesi-a')
    expect(keys.open(waiting, '7', 'sesi-a')).toBe(appKey)
    // Another session of the same account, or the place of the key in use, opens nothing.
    expect(keys.open(waiting, '7', 'sesi-b')).toBeNull()
    expect(keys.open(waiting, '7')).toBeNull()
    expect(keys.open(keys.seal(appKey, '7'), '7', 'sesi-a')).toBeNull()
  })

  it('seals the same key differently each time', () => {
    const keys = twoFactorKeys(MASTER)!
    expect(keys.seal('JBSWY3DPEHPK3PXP', '7')).not.toBe(keys.seal('JBSWY3DPEHPK3PXP', '7'))
  })

  it('stores backup codes as an HMAC per account and per server key', () => {
    const keys = twoFactorKeys(MASTER)!
    const stored = keys.backupHmac('7', 'K7Q2MX9DPA')
    expect(stored).toMatch(/^[0-9a-f]{64}$/)
    expect(keys.backupHmac('7', 'K7Q2MX9DPA')).toBe(stored)
    expect(keys.backupHmac('8', 'K7Q2MX9DPA')).not.toBe(stored)
    expect(twoFactorKeys(randomBytes(32))!.backupHmac('7', 'K7Q2MX9DPA')).not.toBe(stored)
  })

  it('makes ten different backup codes of easy letters', () => {
    const codes = newBackupCodes()
    expect(codes).toHaveLength(10)
    expect(new Set(codes).size).toBe(10)
    for (const code of codes) {
      expect(code).toHaveLength(10)
      expect([...code].every((letter) => BACKUP_CODE_ALPHABET.includes(letter))).toBe(true)
    }
    const shown = shownCodes(codes)
    expect(shown[0]).toMatch(/^[A-Z2-9]{5}-[A-Z2-9]{5}$/)
    expect(shown.map((code) => normalizeBackupCode(code))).toEqual(codes)
  })
})
