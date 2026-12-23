import { describe, expect, it } from 'vitest'
import { dashboardThemeSchema, itemConfigSchema, PALETTES } from './content.js'

describe('the look a dashboard may keep', () => {
  it('keeps the first seven families where they were, so saved dashboards keep theirs', () => {
    expect(PALETTES.slice(0, 7)).toEqual([
      'PASKER',
      'OCEAN',
      'TEAL',
      'NAVY',
      'SUNRISE',
      'GREEN',
      'PURPLE',
    ])
    expect(PALETTES).toHaveLength(23)
    expect(new Set(PALETTES).size).toBe(23)
  })

  it('keeps a page colour of its own and a hidden box of sources', () => {
    const theme = {
      palette: 'CHARCOAL',
      background: 'SOFT',
      background_color: '#FDFAE6',
      sources: false,
    }
    expect(dashboardThemeSchema.parse(theme)).toEqual(theme)
    expect(dashboardThemeSchema.parse({ background_color: null })).toEqual({
      background_color: null,
    })
    for (const wrong of [{ background_color: 'kuning' }, { sources: 'tidak' }, { palette: 'X' }]) {
      expect(dashboardThemeSchema.safeParse(wrong).success, JSON.stringify(wrong)).toBe(false)
    }
  })

  it('gives a button or a solid text a colour of its own', () => {
    expect(itemConfigSchema.parse({ key: 'tombol', color: '#a16207' }).color).toBe('#a16207')
    expect(itemConfigSchema.parse({ key: 'tombol', color: null }).color).toBeNull()
    expect(itemConfigSchema.safeParse({ key: 'tombol', color: '#a162' }).success).toBe(false)
  })
})
