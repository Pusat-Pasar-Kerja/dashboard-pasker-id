import { describe, expect, it } from 'vitest'
import { safeNext } from './safe-next'

describe('safeNext', () => {
  it('keeps a page of this website with its search part', () => {
    expect(safeNext('/ruang/PASKER/data?q=a')).toBe('/ruang/PASKER/data?q=a')
    expect(safeNext('/')).toBe('/')
    expect(safeNext('/login-lama')).toBe('/login-lama')
  })

  it('refuses every way to another website', () => {
    for (const value of [
      null,
      '',
      'ruang',
      'https://contoh.test/',
      '//contoh.test',
      '/\\contoh.test',
      '/\t/contoh.test',
      'javascript:alert(1)',
    ]) {
      expect(safeNext(value)).toBeNull()
    }
  })

  it('never leads back to the sign-in page', () => {
    expect(safeNext('/login')).toBeNull()
    expect(safeNext('/login?next=%2Fruang')).toBeNull()
  })
})
