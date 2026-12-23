import { PALETTES } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import {
  chosenFigureColor,
  colorName,
  contrast,
  forTheme,
  hexColor,
  inkOn,
  mainColor,
  MemberColors,
  moreColors,
  paletteColors,
  rampAt,
  rampColors,
  strongEnough,
  themed,
} from './palette'

/*
 * OKLab distance, and the same after simulating colour blindness (Machado 2009, full
 * strength). These are the numbers the orders in palette.ts were chosen by.
 */
const linear = (hex: string) =>
  [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
const within = (v: number) => Math.min(1, Math.max(0, v))
const times = (m: number[][], v: number[]) =>
  m.map((row) => row.reduce((sum, w, i) => sum + w * (v[i] as number), 0))
const oklab = (rgb: number[]) => {
  const lms = times(
    [
      [0.4122214708, 0.5363325363, 0.0514459929],
      [0.2119034982, 0.6806995451, 0.1073969566],
      [0.0883024619, 0.2817188376, 0.6299787005],
    ],
    rgb,
  ).map((v) => Math.cbrt(Math.max(0, v)))
  return times(
    [
      [0.2104542553, 0.793617785, -0.0040720468],
      [1.9779984951, -2.428592205, 0.4505937099],
      [0.0259040371, 0.7827717662, -0.808675766],
    ],
    lms,
  )
}
const BLIND = {
  protan: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deutan: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
}
const apart = (a: string, b: string, how?: number[][]) => {
  const see = (hex: string) => oklab(how ? times(how, linear(hex)).map(within) : linear(hex))
  const [x, y] = [see(a), see(b)]
  return 100 * Math.hypot(...x.map((v, i) => v - (y[i] as number)))
}

describe('chart colours', () => {
  it.each(PALETTES.flatMap((name) => [false, true].map((dark) => [name, dark] as const)))(
    '%s stays apart next to each other (dark: %s)',
    (name, dark) => {
      const colors = paletteColors(name, dark)
      expect(new Set(colors).size).toBe(8)
      for (let i = 1; i < colors.length; i += 1) {
        const [a, b] = [colors[i - 1] as string, colors[i] as string]
        expect(apart(a, b), `${a} ${b}`).toBeGreaterThanOrEqual(15)
        for (const how of Object.values(BLIND)) {
          expect(apart(a, b, how), `${a} ${b}`).toBeGreaterThanOrEqual(8)
        }
      }
    },
  )

  it('shows every default colour clearly on its background', () => {
    for (const name of PALETTES) {
      for (const [dark, surface] of [
        [false, '#ffffff'],
        [true, '#122136'],
      ] as const) {
        for (const color of paletteColors(name, dark)) {
          expect(contrast(color, surface), `${name} ${color}`).toBeGreaterThanOrEqual(3)
        }
      }
    }
  })

  it('keeps text readable on every fill', () => {
    for (const name of PALETTES) {
      for (const dark of [false, true]) {
        const surface = dark ? '#122136' : '#ffffff'
        const ramp = rampColors(name, dark, surface)
        for (const fill of paletteColors(name, dark)) {
          expect(contrast(fill, inkOn(fill)), fill).toBeGreaterThanOrEqual(4.5)
        }
        for (let step = 0; step <= 50; step += 1) {
          const fill = rampAt(ramp, step / 50)
          expect(contrast(fill, inkOn(fill)), fill).toBeGreaterThanOrEqual(4.5)
        }
      }
    }
  })

  it('moves a picked colour to its step for the other background', () => {
    expect(forTheme('#1F6CBC', true)).toBe('#4b8ee8')
    expect(forTheme('#4b8ee8', false)).toBe('#1f6cbc')
    expect(forTheme('#123456', true)).toBe('#123456')
  })

  it('remembers the colour of a member when others disappear', () => {
    const colors = new MemberColors()
    expect(['L', 'P'].map((m) => colors.slot('jk', m))).toEqual([0, 1])
    expect(colors.slot('jk', 'P')).toBe(1)
    expect(colors.slot('status', 'P')).toBe(0)
  })
})

describe('colours a chart maker may choose', () => {
  const LIGHT = '#ffffff'
  const DARK = '#122136'
  // The first seven palettes hold the base colours; the sixteen on top came for the chart maker.
  const FIRST = ['PASKER', 'OCEAN', 'TEAL', 'NAVY', 'SUNRISE', 'GREEN', 'PURPLE'] as const
  const more = moreColors(FIRST.flatMap((name) => paletteColors(name, false)))

  it('offer sixteen more, each with a step of its own for dark, all seen on both', () => {
    expect(more).toHaveLength(16)
    expect(new Set(more).size).toBe(16)
    for (const color of more) {
      const night = forTheme(color, true)
      expect(night, color).not.toBe(color)
      expect(forTheme(night, false)).toBe(color)
      expect(contrast(color, LIGHT), color).toBeGreaterThanOrEqual(3)
      expect(contrast(night, DARK), night).toBeGreaterThanOrEqual(3)
      expect(colorName(color), color).not.toBeNull()
      expect(colorName(night)).toBe(colorName(color))
    }
  })

  it('leave out what the palette offers already', () => {
    const own = paletteColors('PASKER', false)
    const rest = moreColors(own)
    expect(rest).toHaveLength(18)
    expect(rest.filter((color) => own.includes(color))).toEqual([])
    expect(colorName('#1F6CBC')).toBe('blue')
    expect(colorName('#123456')).toBeNull()
  })

  it('read a colour code the way people type it', () => {
    expect(hexColor('#1F6CBC')).toBe('#1f6cbc')
    expect(hexColor(' 1f6cbc ')).toBe('#1f6cbc')
    expect(hexColor('#16b')).toBe('#1166bb')
    expect(['', 'biru', '#12345', '#1234567', '#ggg000'].map(hexColor)).toEqual([
      null,
      null,
      null,
      null,
      null,
    ])
  })

  it('make a faint colour just strong enough, and keep its hue', () => {
    expect(strongEnough('#1f6cbc', LIGHT)).toBe('#1f6cbc')
    const amber = strongEnough('#eda100', LIGHT)
    expect(contrast(amber, LIGHT)).toBeGreaterThanOrEqual(3)
    expect(contrast(amber, LIGHT)).toBeLessThan(4)
    expect(contrast(strongEnough('#1e3a8a', DARK), DARK)).toBeGreaterThanOrEqual(3)
    const contrastTheme = { dark: false, contrast: true, surface: LIGHT }
    expect(themed('#eda100', contrastTheme)).toBe(amber)
    expect(themed('#1e3a8a', { dark: true, contrast: false, surface: DARK })).toBe('#8fb0f0')
    // A colour typed in by hand stays as it is; the builder warns when it is hard to see.
    expect(themed('#ffee00', { dark: true, contrast: false, surface: DARK })).toBe('#ffee00')
  })

  it('give a chart its main colour: first figure, then its own, then the palette', () => {
    expect(mainColor({}, 'GREEN')).toBe('#17803d')
    expect(mainColor({ color: '#be123c' }, 'GREEN')).toBe('#be123c')
    expect(mainColor({ color: '#be123c', measure_colors: ['#047857'] }, 'GREEN')).toBe('#047857')
    expect(chosenFigureColor({ color: '#be123c' }, 0, 1)).toBe('#be123c')
    expect(chosenFigureColor({ color: '#be123c' }, 0, 2)).toBeNull()
    expect(chosenFigureColor({ measure_colors: [null, '#047857'] }, 1, 2)).toBe('#047857')
  })
})
