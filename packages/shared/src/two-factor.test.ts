import { describe, expect, it } from 'vitest'
import {
  BACKUP_CODE_ALPHABET,
  formatBackupCode,
  groupKey,
  loginCodeSchema,
  normalizeAppCode,
  normalizeBackupCode,
  readTypedCode,
} from './two-factor.js'

describe('codes as people type them', () => {
  it('leaves out every letter that looks like another one', () => {
    for (const confusing of ['0', 'O', '1', 'I', 'L', 'U']) {
      expect(BACKUP_CODE_ALPHABET).not.toContain(confusing)
    }
    expect(new Set(BACKUP_CODE_ALPHABET).size).toBe(BACKUP_CODE_ALPHABET.length)
  })

  it('reads a backup code in any case, with or without the dash', () => {
    for (const typed of ['K7Q2M-X9DPA', 'k7q2m-x9dpa', 'K7Q2MX9DPA', ' k7q2m x9dpa ']) {
      expect(normalizeBackupCode(typed)).toBe('K7Q2MX9DPA')
    }
    expect(formatBackupCode('K7Q2MX9DPA')).toBe('K7Q2M-X9DPA')
  })

  it('refuses what cannot be a backup code', () => {
    // O, 1 and U are never in a code; nine or eleven characters are not one either.
    for (const typed of [
      'K7Q2M-X9DPO',
      'K7Q2M-X9D1A',
      'U7Q2M-X9DPA',
      'K7Q2M-X9DP',
      'K7Q2M-X9DPAA',
    ]) {
      expect(normalizeBackupCode(typed)).toBeNull()
    }
  })

  it('reads a code from the app with or without a space', () => {
    expect(normalizeAppCode('123 456')).toBe('123456')
    expect(normalizeAppCode('123-456')).toBe('123456')
    expect(normalizeAppCode('12345')).toBeNull()
    expect(normalizeAppCode('1234567')).toBeNull()
    expect(normalizeAppCode('12a456')).toBeNull()
  })

  it('tells a code from the app and a backup code apart', () => {
    expect(readTypedCode('492 039')).toEqual({ kind: 'APP', code: '492039' })
    expect(readTypedCode('k7q2m-x9dpa')).toEqual({ kind: 'BACKUP', code: 'K7Q2MX9DPA' })
    expect(readTypedCode('kode saya')).toBeNull()
    expect(readTypedCode('')).toBeNull()
  })

  it('shows the key in groups of four', () => {
    expect(groupKey('JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP')).toBe(
      'JBSW Y3DP EHPK 3PXP JBSW Y3DP EHPK 3PXP',
    )
    expect(groupKey('ABCDEF')).toBe('ABCD EF')
  })

  it('asks for the handle of the sign-in together with the code', () => {
    const challenge = 'a'.repeat(43)
    expect(loginCodeSchema.safeParse({ challenge, code: '123456' }).success).toBe(true)
    expect(loginCodeSchema.safeParse({ challenge, code: '' }).success).toBe(false)
    expect(loginCodeSchema.safeParse({ challenge: 'kurang', code: '123456' }).success).toBe(false)
    expect(loginCodeSchema.safeParse({ challenge: `${challenge}'`, code: '1' }).success).toBe(false)
  })
})
