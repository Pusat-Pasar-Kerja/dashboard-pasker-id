import type { CanvasItem, DashboardTheme, ItemConfig } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import { cardFrame, cardTint, dashboardTint, isFramed } from './card-look'

const item = (type: CanvasItem['type'], config: Partial<ItemConfig> = {}) => ({
  type,
  config: { key: 'kartu', ...config },
})
const tinted: DashboardTheme = { palette: 'PURPLE', cards: 'TINTED' }

describe('the colour of a card', () => {
  it('belongs to things drawn as a card only', () => {
    expect(isFramed(item('WORKSHEET'))).toBe(true)
    expect(isFramed(item('WORKSHEET', { frame: false }))).toBe(false)
    expect(isFramed(item('FILTER'))).toBe(true)
    expect(isFramed(item('ROWS'))).toBe(true)
    expect(isFramed(item('TEXT', { tone: 'SOFT' }))).toBe(true)
    expect(isFramed(item('TEXT'))).toBe(false)
    expect(isFramed(item('TEXT', { tone: 'BRAND' }))).toBe(false)
    expect(isFramed(item('IMAGE'))).toBe(false)
    expect(isFramed(item('BUTTON'))).toBe(false)
  })

  it('is the first colour of the palette when the cards of the dashboard are tinted', () => {
    expect(dashboardTint(tinted)).toBe('#8a3387')
    expect(dashboardTint({})).toBe('#1f6cbc')
    expect(cardTint(item('WORKSHEET'), tinted)).toBe('#8a3387')
    expect(cardTint(item('FILTER'), tinted)).toBe('#8a3387')
    expect(cardTint(item('IMAGE'), tinted)).toBeNull()
  })

  it('stays plain by default, as dashboards looked before', () => {
    expect(cardTint(item('WORKSHEET'), {})).toBeNull()
    expect(cardTint(item('WORKSHEET'), { palette: 'PURPLE', cards: 'PLAIN' })).toBeNull()
  })

  it('can be chosen for one card, on a plain or a tinted dashboard', () => {
    expect(cardTint(item('WORKSHEET', { tint: '#CF3A45' }), {})).toBe('#cf3a45')
    expect(cardTint(item('ROWS', { tint: '#6a4ce2' }), tinted)).toBe('#6a4ce2')
    // A card without its frame has no ground to colour.
    expect(cardTint(item('WORKSHEET', { tint: '#cf3a45', frame: false }), tinted)).toBeNull()
    // A colour typed into a file that would make text hard to read leaves the card plain.
    expect(cardTint(item('WORKSHEET', { tint: '#ffffff' }), tinted)).toBeNull()
  })

  it('reaches the stylesheet as a class and the two steps of the colour', () => {
    expect(cardFrame(null)).toEqual({ className: 'border border-line bg-surface' })
    expect(cardFrame('#8a3387')).toEqual({
      className: 'card-tinted border',
      style: { '--tint': '#8a3387', '--tint-night': '#ed98ca' },
    })
  })
})
