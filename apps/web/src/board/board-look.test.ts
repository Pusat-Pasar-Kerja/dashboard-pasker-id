import { PALETTES, type PaletteName } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import { contrast, moreColors, paletteColors } from '../charts/palette'
import {
  boardSteps,
  boardStyle,
  fillLook,
  groundName,
  groundOf,
  groundReads,
  GROUNDS,
  readableGround,
  SITE_GROUND,
} from './board-look'

/** The inks and surfaces of styles.css that stand on or around these colours. */
const LIGHT = { surface: '#ffffff', muted: '#556273' }
const DARK = { surface: '#122136', muted: '#a9b8ca' }
const OWN = PALETTES.filter((name) => name !== 'PASKER')
const luminance = (hex: string) => 1 / contrast(hex, '#ffffff')

describe('the colours inside a dashboard', () => {
  it('leave the site blue alone for Biru Pasker, and high contrast alone for all', () => {
    expect(boardSteps('PASKER', false)).toBeNull()
    expect(boardSteps('PASKER', true)).toBeNull()
    expect(boardStyle({}, { dark: false, contrast: false })).toEqual({
      '--color-canvas': SITE_GROUND.light,
    })
    expect(boardStyle({ palette: 'GOLD' }, { dark: true, contrast: true })).toBeUndefined()
    expect(
      Object.keys(boardStyle({ palette: 'GOLD' }, { dark: true, contrast: false }) ?? {}),
    ).toHaveLength(1 + 9 + 5)
  })

  it.each(OWN)('keep every text and button readable in %s, light', (palette) => {
    const steps = boardSteps(palette, false)
    if (!steps) throw new Error('no steps')
    const { fill, text } = steps
    const ground = groundOf({ palette }, false)
    // Buttons, solid texts and chosen tabs: white letters on 700 and 800.
    expect(contrast('#ffffff', fill[700])).toBeGreaterThanOrEqual(4.5)
    expect(contrast('#ffffff', fill[800])).toBeGreaterThanOrEqual(4.5)
    // Links and titles on cards, on soft fills and on the page.
    for (const step of [600, 700, 800] as const) {
      expect(contrast(text[step], LIGHT.surface), `${step}`).toBeGreaterThanOrEqual(4.5)
    }
    for (const step of [700, 800] as const) {
      expect(contrast(text[step], ground), `${step} on page`).toBeGreaterThanOrEqual(4.5)
    }
    expect(contrast(text[700], fill[50])).toBeGreaterThanOrEqual(4.5)
    expect(contrast(text[800], fill[50])).toBeGreaterThanOrEqual(4.5)
    expect(contrast(text[800], fill[100])).toBeGreaterThanOrEqual(4.5)
    // Edges and rings of chosen things.
    expect(contrast(fill[500], LIGHT.surface)).toBeGreaterThanOrEqual(3)
    expect(contrast(LIGHT.muted, ground)).toBeGreaterThanOrEqual(4.5)
    // From faint to strong, as the blue steps go.
    const order = [50, 100, 200, 300, 500, 600, 700, 800, 900] as const
    order.slice(1).forEach((step, i) => {
      expect(luminance(fill[step]), `${step}`).toBeLessThan(luminance(fill[order[i] ?? 50]))
    })
  })

  it.each(OWN)('keep every text and button readable in %s, dark', (palette) => {
    const steps = boardSteps(palette, true)
    if (!steps) throw new Error('no steps')
    const { fill, text } = steps
    const ground = groundOf({ palette }, true)
    expect(contrast('#ffffff', fill[700])).toBeGreaterThanOrEqual(4.5)
    for (const step of [500, 600, 700, 800, 900] as const) {
      for (const under of [DARK.surface, fill[50], fill[100], ground]) {
        expect(contrast(text[step], under), `${step} on ${under}`).toBeGreaterThanOrEqual(4.5)
      }
    }
    expect(contrast(fill[500], DARK.surface)).toBeGreaterThanOrEqual(3)
    expect(contrast(DARK.muted, ground)).toBeGreaterThanOrEqual(4.5)
  })

  it('give each family a ground of its own colour, and none when asked', () => {
    const grounds = new Set(PALETTES.map((palette) => groundOf({ palette }, false)))
    expect(grounds.size).toBe(PALETTES.length - 1) // SLATE and CHARCOAL share one grey
    expect(groundOf({ palette: 'PASKER' }, false)).toBe(SITE_GROUND.light)
    expect(groundOf({ palette: 'PASKER' }, true)).toBe(SITE_GROUND.dark)
    expect(groundOf({ palette: 'GOLD', background: 'PLAIN' }, false)).toBe('#ffffff')
    expect(groundOf({ palette: 'GOLD', background: 'PLAIN' }, true)).toBe(SITE_GROUND.dark)
  })
})

describe('the grounds to choose by hand', () => {
  it('are twelve soft colours with names, every one readable under every family', () => {
    expect(GROUNDS).toHaveLength(12)
    expect(new Set(GROUNDS.map((ground) => ground.color)).size).toBe(12)
    for (const { key, color } of GROUNDS) {
      expect(color).toMatch(/^#[0-9a-f]{6}$/)
      expect(groundName(color.toUpperCase())).toBe(key)
      for (const palette of PALETTES) {
        expect(groundReads(color, palette), `${key} ${palette}`).toBe(true)
        expect(groundOf({ palette, background_color: color }, false)).toBe(color)
        const night = groundOf({ palette, background_color: color }, true)
        expect(contrast(DARK.muted, night), `${key} dark`).toBeGreaterThanOrEqual(4.5)
        const soft = boardSteps(palette, true)?.text[600] ?? '#8fc2f3'
        expect(contrast(soft, night), `${key} ${palette} dark`).toBeGreaterThanOrEqual(4.5)
      }
    }
    expect(groundName('#123456')).toBeNull()
  })

  it('soften a colour typed in until text reads on it, and keep one that reads already', () => {
    const asked: [string, PaletteName][] = [
      ['#1f6cbc', 'PASKER'],
      ['#000000', 'GOLD'],
      ['#cf3a45', 'RED'],
    ]
    for (const [color, palette] of asked) {
      const ground = readableGround(color, palette)
      expect(ground).not.toBe(color)
      expect(groundReads(ground, palette), color).toBe(true)
      expect(luminance(ground)).toBeGreaterThan(luminance(color))
    }
    expect(readableGround('#fff8e1', 'GOLD')).toBe('#fff8e1')
    expect(groundOf({ background_color: '#1f6cbc' }, false)).toBe(
      readableGround('#1f6cbc', 'PASKER'),
    )
  })
})

describe('a colour chosen for a button or a solid text', () => {
  const offered = [
    ...new Set([...PALETTES.flatMap((name) => paletteColors(name, false)), ...moreColors([])]),
  ]

  it.each([false, true])(
    'keeps its letters at 4.5:1 in every colour on offer (dark: %s)',
    (dark) => {
      const ground = dark ? SITE_GROUND.dark : SITE_GROUND.light
      for (const color of offered) {
        const look = fillLook(color, dark, ground)
        expect(contrast(look.fill, look.ink), color).toBeGreaterThanOrEqual(4.5)
        expect(contrast(look.hover, look.ink), `${color} hover`).toBeGreaterThanOrEqual(4.5)
        expect(look.hover).not.toBe(look.fill)
      }
    },
  )

  it('keeps letters readable on a colour typed in, and an edge where it meets the page', () => {
    for (const color of ['#ffff00', '#fdfae6', '#7f7f7f', '#000000', '#00ff7f']) {
      const look = fillLook(color, false, SITE_GROUND.light)
      expect(contrast(look.fill, look.ink), color).toBeGreaterThanOrEqual(4.5)
    }
    expect(fillLook('#fdfae6', false, SITE_GROUND.light).edge).toBe(true)
    expect(fillLook('#17569a', false, SITE_GROUND.light).edge).toBe(false)
    expect(fillLook('#17569a', false, SITE_GROUND.light).ink).toBe('#ffffff')
    // A yellow of one's own takes dark letters; gold on offer is drawn in its deeper step.
    expect(fillLook('#ffd84d', false, SITE_GROUND.light).ink).toBe('#0f1c2e')
    expect(fillLook('#eab308', false, SITE_GROUND.light).fill).toBe('#a16207')
  })
})
