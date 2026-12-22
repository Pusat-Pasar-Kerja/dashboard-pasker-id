import type { ChartStyle, PaletteName } from '@dashboard/shared'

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
  // Amber and orange were darkened just enough to reach 3:1 on white (owner, 22 Dec 2026).
  amber: ['#c6870a', '#d08f0a'],
  orange: ['#ea702c', '#e56a2c'],
  red: ['#cf3a45', '#dc4a52'],
  pink: ['#d7659f', '#e070b4'],
  violet: ['#6a4ce2', '#9887ef'],
  /*
   * The plum of the Tableau vacancy dashboard (owner, 22 Dec 2026). Its dark step is lighter
   * than violet's, because a step as light as violet's would sit too close to it for readers
   * with red-green colour blindness. Only PURPLE uses it, so it is not in CHOICE_ORDER.
   */
  grape: ['#8a3387', '#ed98ca'],
} as const
type Hue = keyof typeof HUES

/**
 * More colours an editor may choose; no palette uses them on its own. Each has its own dark
 * step as well, and both steps keep 3:1 against their chart background (palette.test.ts).
 */
const MORE_HUES = {
  navy: ['#1e3a8a', '#8fb0f0'],
  steel: ['#0e6a8f', '#4fb3e6'],
  pine: ['#115e59', '#2dd4bf'],
  emerald: ['#047857', '#34d399'],
  olive: ['#5f6b0a', '#b5c42d'],
  sand: ['#7a6a2f', '#cdb86a'],
  gold: ['#a16207', '#eab308'],
  brown: ['#8a4b14', '#d89a5b'],
  coral: ['#c2410c', '#fb923c'],
  maroon: ['#8c1d2a', '#f08a8a'],
  rose: ['#be123c', '#fb7185'],
  magenta: ['#a21caf', '#e879f9'],
  plum: ['#6d2b5f', '#d58ac4'],
  purple: ['#7e22ce', '#c084fc'],
  slate: ['#64748b', '#94a3b8'],
  charcoal: ['#334155', '#cbd5e1'],
} as const
type MoreHue = keyof typeof MORE_HUES

/** Every colour on offer, light steps, ordered around the colour wheel. */
const CHOICE_ORDER: readonly (Hue | MoreHue)[] = [
  'navy',
  'deep',
  'blue',
  'steel',
  'cyan',
  'teal',
  'pine',
  'emerald',
  'green',
  'olive',
  'sand',
  'gold',
  'amber',
  'brown',
  'orange',
  'coral',
  'red',
  'maroon',
  'rose',
  'pink',
  'magenta',
  'plum',
  'purple',
  'violet',
  'slate',
  'charcoal',
]
const STEPS: Record<Hue | MoreHue, readonly [string, string]> = { ...HUES, ...MORE_HUES }

/** The colours to choose from besides the palette's own, in the order of the wheel. */
export const moreColors = (palette: readonly string[]): string[] =>
  CHOICE_ORDER.map((hue) => STEPS[hue][0]).filter((color) => !palette.includes(color))

export const PALETTE_HUES: Record<PaletteName, readonly Hue[]> = {
  PASKER: ['blue', 'teal', 'orange', 'violet', 'green', 'pink', 'amber', 'red'],
  OCEAN: ['cyan', 'orange', 'teal', 'amber', 'pink', 'green', 'violet', 'red'],
  TEAL: ['teal', 'orange', 'blue', 'amber', 'pink', 'green', 'violet', 'red'],
  NAVY: ['deep', 'orange', 'teal', 'amber', 'pink', 'green', 'violet', 'red'],
  SUNRISE: ['orange', 'teal', 'violet', 'green', 'pink', 'amber', 'blue', 'red'],
  GREEN: ['green', 'blue', 'orange', 'teal', 'red', 'violet', 'amber', 'pink'],
  PURPLE: ['grape', 'violet', 'teal', 'amber', 'pink', 'green', 'blue', 'red'],
}

/** A ninth colour is never invented: what does not fit becomes "Lainnya", in grey. */
export const MAX_COLORS = 8

export const paletteColors = (name: PaletteName, dark: boolean): string[] =>
  PALETTE_HUES[name].map((hue) => HUES[hue][dark ? 1 : 0])

export const otherColor = (dark: boolean) => (dark ? '#7d8a9c' : '#8b97a8')

/** The name of a colour on offer ("navy", "blue"), for its label; null for one typed in. */
export function colorName(color: string): Hue | MoreHue | null {
  const wanted = color.toLowerCase()
  const found = Object.entries(STEPS).find(([, steps]) => steps.includes(wanted))
  return found ? (found[0] as Hue | MoreHue) : null
}

/**
 * The colour chosen for figure `at` of `count` side by side, or null. A figure alone also
 * takes "Warna Utama" (color), as charts were coloured before figures had colours of their own.
 */
export const chosenFigureColor = (style: ChartStyle, at: number, count: number): string | null =>
  style.measure_colors?.[at] ?? (count === 1 ? (style.color ?? null) : null)

/** The one colour that stands for a chart: its key figure, the bars inside its table. */
export const mainColor = (style: ChartStyle, palette: PaletteName): string =>
  style.measure_colors?.[0] ?? style.color ?? (paletteColors(palette, false)[0] as string)

/**
 * A colour as this theme draws it: its own dark step, and at least 3:1 in high contrast. On a
 * tinted card (`plain` is the card it replaces) a colour keeps the 3:1 it has on a plain card;
 * a colour typed in by hand that never had it stays as it is, as everywhere else.
 */
export function themed(
  color: string,
  theme: { dark: boolean; contrast: boolean; surface: string; plain?: string },
): string {
  const step = forTheme(color, theme.dark)
  if (theme.contrast) return strongEnough(step, theme.surface)
  if (theme.plain && contrast(step, theme.plain) >= MARK_CONTRAST) {
    return strongEnough(step, theme.surface)
  }
  return step
}

/**
 * The step of a chosen colour for this background. Colours on offer have one of their own;
 * a colour typed in by hand stays as it is, and the builder warns when it is hard to see.
 */
export function forTheme(color: string, dark: boolean): string {
  const wanted = color.toLowerCase()
  for (const [light, night] of Object.values(STEPS)) {
    if (wanted === light || wanted === night) return dark ? night : light
  }
  return color
}

const channels = (hex: string) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]

/** "#1F6CBC", "1f6cbc" or "#16b" as #rrggbb; null when it is no colour. */
export function hexColor(text: string): string | null {
  const bare = text.trim().replace(/^#/, '').toLowerCase()
  if (/^[0-9a-f]{6}$/.test(bare)) return `#${bare}`
  if (/^[0-9a-f]{3}$/.test(bare)) return `#${[...bare].map((c) => c + c).join('')}`
  return null
}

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

const toLinear = (v: number) => {
  const c = v / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}
const toByte = (v: number) => {
  const c = Math.min(1, Math.max(0, v))
  return Math.round((c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055) * 255)
}
const times = (m: readonly (readonly number[])[], v: readonly number[]) =>
  m.map((row) => row.reduce((sum, w, i) => sum + w * (v[i] as number), 0))
const TO_LMS = [
  [0.4122214708, 0.5363325363, 0.0514459929],
  [0.2119034982, 0.6806995451, 0.1073969566],
  [0.0883024619, 0.2817188376, 0.6299787005],
]
const TO_LAB = [
  [0.2104542553, 0.793617785, -0.0040720468],
  [1.9779984951, -2.428592205, 0.4505937099],
  [0.0259040371, 0.7827717662, -0.808675766],
]
const FROM_LAB = [
  [1, 0.3963377774, 0.2158037573],
  [1, -0.1055613458, -0.0638541728],
  [1, -0.0894841775, -1.291485548],
]
const FROM_LMS = [
  [4.0767416621, -3.3077115913, 0.2309699292],
  [-1.2684380046, 2.6097574011, -0.3413193965],
  [-0.0041960863, -0.7034186147, 1.707614701],
]
const oklab = (hex: string) =>
  times(
    TO_LAB,
    times(TO_LMS, channels(hex).map(toLinear)).map((v) => Math.cbrt(v)),
  )

/**
 * `amount` of `a` in `b`, 0..1, mixed in OKLab like CSS `color-mix(in oklab, a X%, b)`, so the
 * tints drawn by the stylesheet and the colours measured here are the same.
 */
export function mixOklab(a: string, b: string, amount: number): string {
  const [x, y] = [oklab(a), oklab(b)]
  const lab = x.map((v, i) => v * amount + (y[i] as number) * (1 - amount))
  const rgb = times(
    FROM_LMS,
    times(FROM_LAB, lab).map((v) => v ** 3),
  )
  return `#${rgb.map((v) => toByte(v).toString(16).padStart(2, '0')).join('')}`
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

/** Bars, lines and slices need this much against their background to be seen (WCAG 1.4.11). */
export const MARK_CONTRAST = 3

/**
 * The same hue, darkened (or lightened) just enough to reach 3:1. High contrast draws every
 * mark this way, the chosen colours too, so legend, tooltip and table keep matching the marks.
 */
export function strongEnough(color: string, surface: string): string {
  if (contrast(color, surface) >= MARK_CONTRAST) return color
  const toward = luminance(surface) > 0.18 ? '#000000' : '#ffffff'
  for (let step = 1; step <= 20; step += 1) {
    const next = mix(color, toward, step / 20)
    if (contrast(next, surface) >= MARK_CONTRAST) return next
  }
  return toward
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
