import type { PaletteName } from '@dashboard/shared'

/**
 * Chart colours. Every hue has its own step for light and for dark backgrounds (never an
 * automatic flip), and every order below was measured: neighbours stay at least 15 apart for
 * full colour vision and at least 8 for the common kinds of colour blindness (OKLab x 100).
 * palette.test.ts locks the values, so nobody changes a colour by feel.
 */
const HUES = {
  blue: ['#1f6cbc', '#4b8ee8'],
  deep: ['#17569a', '#5b9bea'],
  cyan: ['#0a96d2', '#23a2e0'],
  teal: ['#10a493', '#16a890'],
  green: ['#17803d', '#35a853'],
  amber: ['#eda100', '#d08f0a'],
  orange: ['#ee7430', '#e56a2c'],
  red: ['#cf3a45', '#dc4a52'],
  pink: ['#d7659f', '#e070b4'],
  violet: ['#6a4ce2', '#9887ef'],
} as const
type Hue = keyof typeof HUES

export const PALETTE_HUES: Record<PaletteName, readonly Hue[]> = {
  PASKER: ['blue', 'teal', 'orange', 'violet', 'green', 'pink', 'amber', 'red'],
  OCEAN: ['cyan', 'orange', 'teal', 'amber', 'pink', 'green', 'violet', 'red'],
  TEAL: ['teal', 'orange', 'blue', 'amber', 'pink', 'green', 'violet', 'red'],
  NAVY: ['deep', 'orange', 'teal', 'amber', 'pink', 'green', 'violet', 'red'],
  SUNRISE: ['orange', 'teal', 'violet', 'green', 'pink', 'amber', 'blue', 'red'],
  GREEN: ['green', 'blue', 'orange', 'teal', 'red', 'violet', 'amber', 'pink'],
}

/** A ninth colour is never invented: what does not fit becomes "Lainnya", in grey. */
export const MAX_COLORS = 8

export const paletteColors = (name: PaletteName, dark: boolean): string[] =>
  PALETTE_HUES[name].map((hue) => HUES[hue][dark ? 1 : 0])

export const otherColor = (dark: boolean) => (dark ? '#7d8a9c' : '#8b97a8')

/** The dark-background step of a colour an editor picked from the palettes. */
export function forTheme(color: string, dark: boolean): string {
  const wanted = color.toLowerCase()
  for (const [light, night] of Object.values(HUES)) {
    if (wanted === light || wanted === night) return dark ? night : light
  }
  return color
}

const channels = (hex: string) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]

/** `amount` of `b` in `a`, 0..1. */
export function mix(a: string, b: string, amount: number): string {
  const from = channels(a)
  const to = channels(b)
  return `#${from
    .map((v, i) =>
      Math.round(v + ((to[i] as number) - v) * amount)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`
}

/** One hue from faint to strong, for figures that only differ in size (map, heatmap). */
export function rampColors(name: PaletteName, dark: boolean, surface: string): string[] {
  const hue = HUES[PALETTE_HUES[name][0] as Hue][dark ? 1 : 0]
  return dark
    ? [mix(surface, hue, 0.24), mix(surface, hue, 0.62), hue, mix(hue, '#ffffff', 0.48)]
    : [mix(surface, hue, 0.14), mix(surface, hue, 0.5), hue, mix(hue, '#04162b', 0.42)]
}

export function rampAt(ramp: string[], share: number): string {
  const place = Math.min(1, Math.max(0, share)) * (ramp.length - 1)
  const i = Math.min(ramp.length - 2, Math.floor(place))
  return mix(ramp[i] as string, ramp[i + 1] as string, place - i)
}

function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

/** Text that stays readable on a filled area (4.5:1); middle tones need plain black for it. */
export const inkOn = (fill: string) =>
  ['#ffffff', '#0f1c2e'].find((ink) => contrast(fill, ink) >= 4.5) ?? '#000000'

/**
 * Which colour belongs to which member. The first chart that shows a member gives it its
 * place; from then on "Laki-laki" keeps that colour in every chart of the page, also when a
 * filter takes other members away.
 */
export class MemberColors {
  private readonly fields = new Map<string, Map<string, number>>()

  slot(field: string, member: string): number {
    let members = this.fields.get(field)
    if (!members) {
      members = new Map()
      this.fields.set(field, members)
    }
    let slot = members.get(member)
    if (slot === undefined) {
      slot = members.size
      members.set(member, slot)
    }
    return slot
  }
}
