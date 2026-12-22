import type { ChartStyle } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import { kpiInk } from './kpi'
import { contrast, MARK_CONTRAST, paletteColors } from './palette'
import { chartTheme } from './theme'
import { onTint, TEXT_CONTRAST } from './tint'

const light = chartTheme(null)
const dark = chartTheme('dark')
const style = (color?: string): ChartStyle => (color ? { color } : {})

describe('the colour of a key figure', () => {
  it('stays the usual ink without a colour of its own, and in high contrast', () => {
    expect(kpiInk(style(), light, 32)).toBeNull()
    expect(kpiInk(style('#8a3387'), chartTheme('contrast'), 32)).toBeNull()
  })

  it("takes the chart's colour when it reads well enough on the card", () => {
    const ink = kpiInk(style('#8a3387'), light, 32)
    expect(ink?.value).toBe('#8a3387')
    // Its dark step at night.
    expect(kpiInk(style('#8a3387'), dark, 32)?.value).toBe('#ed98ca')
    if (!ink) throw new Error('no ink')
    // The badge is a soft wash of the same colour, and the icon on it stays visible.
    expect(contrast(ink.icon, ink.badge)).toBeGreaterThanOrEqual(MARK_CONTRAST)
    expect(contrast(ink.badge, light.surface)).toBeLessThan(1.3)
  })

  it('asks 3:1 of a large figure and 4.5:1 of a small one', () => {
    // Amber reaches 3:1 on white, not 4.5:1.
    const amber = '#c6870a'
    expect(contrast(amber, '#ffffff')).toBeGreaterThanOrEqual(MARK_CONTRAST)
    expect(contrast(amber, '#ffffff')).toBeLessThan(TEXT_CONTRAST)
    expect(kpiInk(style(amber), light, 32)?.value).toBe(amber)
    expect(kpiInk(style(amber), light, 16)).toBeNull()
    // A colour typed in that is too light keeps the usual ink.
    expect(kpiInk(style('#f5f5f5'), light, 32)).toBeNull()
  })

  it('keeps every palette colour readable on a tinted card, light and dark', () => {
    for (const theme of [light, dark]) {
      for (const color of paletteColors('PURPLE', false)) {
        const card = onTint(theme, '#8a3387')
        const ink = kpiInk(style(color), card, 32)
        if (!ink) continue
        expect(contrast(ink.value, card.surface), color).toBeGreaterThanOrEqual(MARK_CONTRAST)
      }
    }
  })
})
