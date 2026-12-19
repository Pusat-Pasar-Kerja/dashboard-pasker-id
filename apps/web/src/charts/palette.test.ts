import { PALETTES } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import {
  contrast,
  forTheme,
  inkOn,
  MemberColors,
  paletteColors,
  rampAt,
  rampColors,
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

  it('keeps text readable on every fill', () => {
    for (const name of PALETTES) {
      for (const dark of [false, true]) {
        const surface = dark ? '#122136' : '#ffffff'
        const ramp = rampColors(name, dark, surface)
        // Names on a treemap are bold and large; figures on a map or heatmap are small.
        for (const fill of paletteColors(name, dark)) {
          expect(contrast(fill, inkOn(fill)), fill).toBeGreaterThan(4)
        }
        for (const share of [0, 0.2, 0.4, 0.6, 0.8, 1]) {
          const fill = rampAt(ramp, share)
          expect(contrast(fill, inkOn(fill)), fill).toBeGreaterThan(4)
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
