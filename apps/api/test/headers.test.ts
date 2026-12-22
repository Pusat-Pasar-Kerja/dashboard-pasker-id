import { API_BASE_PATH, type LostCells } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { lostCellsFrom, newlyLost } from '../src/data/refresh.js'

describe('headers of every answer', () => {
  it('leave HSTS to the firewall that ends https for the whole domain', async () => {
    const app = createApp({ services: null, logError: () => undefined })
    const res = await app.request(`${API_BASE_PATH}/health`)
    expect(res.status).toBe(200)
    expect(res.headers.get('strict-transport-security')).toBeNull()
    expect(res.headers.get('x-content-type-options')).toBe('nosniff')
  })
})

describe('cells that could not be read', () => {
  const lost = (field_key: string, cells: number): LostCells => ({
    field_key,
    label: field_key,
    cells,
    examples: [],
  })

  it('hold a new copy back only when a column starts losing cells', () => {
    expect(newlyLost([lost('jumlah', 1)], [])).toBe(true)
    expect(newlyLost([lost('jumlah', 4)], [lost('jumlah', 2)])).toBe(false)
    expect(newlyLost([], [lost('jumlah', 2)])).toBe(false)
    // Copies made before this was recorded cannot tell what is new.
    expect(newlyLost([lost('jumlah', 1)], null)).toBe(false)
  })

  it('are read back from the database, also when it hands over text', () => {
    expect(lostCellsFrom(null)).toBeNull()
    expect(lostCellsFrom('[]')).toEqual([])
    expect(
      lostCellsFrom('[{"field_key":"upah","label":"Upah","cells":2,"examples":["10-20"]}]'),
    ).toEqual([{ field_key: 'upah', label: 'Upah', cells: 2, examples: ['10-20'] }])
    expect(lostCellsFrom([{ label: 'tanpa kunci' }])).toEqual([])
  })
})
