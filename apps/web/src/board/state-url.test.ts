import type { DashboardState } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import { hasChoices, readState, sameChoices, writeState } from './state-url'

const full: DashboardState = {
  page: 'ringkasan',
  filters: {
    provinsi: { values: ['JAWA BARAT', null, 'A|B~C%D'] },
    tahun: { values: [] },
    tanggal: { from: '2026-01-01', to: null },
  },
  clicks: {
    tren: { field: '12', grain: 'MONTH', values: ['2026-03'] },
    sektor: { field: '7', values: ['Industri: Makanan', null] },
  },
}

describe('dashboard state in the address', () => {
  it('survives a round trip through a real address', () => {
    const address = `https://x.test/lihat/a?${writeState(full, new URLSearchParams()).toString()}`
    expect(readState(new URL(address).searchParams)).toEqual(full)
  })

  it('keeps other parameters and removes choices that are gone', () => {
    const first = writeState(full, new URLSearchParams('bahasa=en'))
    const second = writeState({ filters: {}, clicks: {} }, first)
    expect(second.toString()).toBe('bahasa=en')
  })

  it('keeps an empty choice, because it overrules the default', () => {
    const params = writeState(
      { filters: { tahun: { values: [] } }, clicks: {} },
      new URLSearchParams(),
    )
    expect(readState(params).filters).toEqual({ tahun: { values: [] } })
  })

  it('ignores what is not a choice', () => {
    const params = new URLSearchParams('f_NOPE=1&k_x=abc&k_y=1.NEVER:a&k_z=3:&hal=../x&q=1')
    expect(readState(params)).toEqual({ filters: {}, clicks: {} })
  })

  it('keeps the reference date only when it is today', () => {
    const params = writeState(
      { filters: {}, clicks: {}, reference: 'TODAY' },
      new URLSearchParams(),
    )
    expect(params.toString()).toBe('acuan=hari-ini')
    expect(readState(params).reference).toBe('TODAY')
    expect(readState(new URLSearchParams('acuan=besok'))).toEqual({ filters: {}, clicks: {} })
    expect(writeState({ filters: {}, clicks: {} }, params).toString()).toBe('')
    expect(hasChoices({ filters: {}, clicks: {}, reference: 'TODAY' })).toBe(true)
    expect(sameChoices(full, { ...full, reference: 'TODAY' })).toBe(false)
  })

  it('compares choices without looking at the page', () => {
    expect(sameChoices(full, { ...full, page: 'lain' })).toBe(true)
    expect(sameChoices(full, { ...full, clicks: {} })).toBe(false)
  })
})
