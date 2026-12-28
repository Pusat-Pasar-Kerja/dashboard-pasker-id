import { describe, expect, it } from 'vitest'
import { itemConfigSchema } from './content.js'
import { publicColumnsOf, publicLimitOf, publicSearchOf, webAddressOf } from './rows-item.js'

describe('what a public table shows its visitors', () => {
  it('reads 20 rows from the top unless the editor chose another limit', () => {
    expect(publicLimitOf({})).toBe(20)
    expect(publicLimitOf({ public_limit: 10 })).toBe(10)
    expect(publicLimitOf({ public_limit: 10_000 })).toBe(10_000)
    // Anything that is not one of the choices falls back to the usual 20.
    expect(publicLimitOf({ public_limit: 30 })).toBe(20)
  })

  it('stores only the limits on offer', () => {
    for (const limit of [10, 20, 50, 100, 10_000]) {
      expect(itemConfigSchema.safeParse({ key: 'r1', public_limit: limit }).success).toBe(true)
    }
    expect(itemConfigSchema.safeParse({ key: 'r1', public_limit: 30 }).success).toBe(false)
    expect(itemConfigSchema.safeParse({ key: 'r1', public_columns: [] }).success).toBe(false)
    expect(
      itemConfigSchema.safeParse({ key: 'r1', order: { field: '7', dir: 'UP' } }).success,
    ).toBe(false)
  })

  it('shows visitors their own columns, in the order of the table', () => {
    expect(publicColumnsOf({})).toBeUndefined()
    expect(publicColumnsOf({ columns: ['1', '2', '3'] })).toEqual(['1', '2', '3'])
    expect(publicColumnsOf({ columns: ['1', '2', '3'], public_columns: ['3', '1'] })).toEqual([
      '1',
      '3',
    ])
    // A table of every column: the server keeps hidden columns out by itself.
    expect(publicColumnsOf({ public_columns: ['2'] })).toEqual(['2'])
    // Nothing left of the visitors' choice: no column at all rather than every column.
    expect(publicColumnsOf({ columns: ['1'], public_columns: ['9'] })).toBeNull()
  })

  it('lets visitors search unless the editor switched it off', () => {
    expect(publicSearchOf({})).toBe(true)
    expect(publicSearchOf({ public_search: true })).toBe(true)
    expect(publicSearchOf({ public_search: false })).toBe(false)
  })

  it('links only to web addresses, and never to one with a blanked contact in it', () => {
    expect(webAddressOf('https://contoh.test/iklan/7')).toBe('https://contoh.test/iklan/7')
    expect(webAddressOf(' http://contoh.test ')).toBe('http://contoh.test/')
    expect(webAddressOf('HTTPS://CONTOH.TEST/a?b=1')).toBe('https://contoh.test/a?b=1')
    for (const value of [
      'javascript:alert(1)',
      'contoh.test/iklan',
      'ftp://contoh.test',
      'https://contoh.test/a b',
      'https://contoh.test/"onmouseover',
      'https://contoh.test/iklan/•••',
      '',
      42,
      null,
    ]) {
      expect(webAddressOf(value), String(value)).toBeNull()
    }
  })
})
