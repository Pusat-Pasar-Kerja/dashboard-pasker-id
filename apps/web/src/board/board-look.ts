import type { DashboardTheme, PaletteName } from '@dashboard/shared'
import { type CSSProperties, useLayoutEffect } from 'react'
import {
  contrast,
  forTheme,
  fromLch,
  hexColor,
  lchOf,
  mixOklab,
  paletteColors,
} from '../charts/palette'
import { useChartTheme } from '../charts/theme'

/*
 * The colours inside a dashboard follow its palette (owner, 23 December 2026): buttons, page
 * tabs, chosen filters, solid texts and the page around the cards. The frame of the website
 * stays Kemnaker blue, and high contrast keeps its own stronger blues everywhere.
 *
 * Every step is today's blue step (styles.css) turned to the hue of the palette's first colour
 * at the same lightness, so every contrast the blue passes, the others pass too. board-look.test.ts
 * measures them all.
 */

type Step = 50 | 100 | 200 | 300 | 500 | 600 | 700 | 800 | 900

/** Lightness and the share of the first colour's chroma, per step of the light theme. */
const LIGHT_STEPS: Record<Step, readonly [number, number]> = {
  50: [0.967, 0.083],
  100: [0.928, 0.172],
  200: [0.859, 0.345],
  300: [0.765, 0.572],
  500: [0.609, 0.938],
  600: [0.528, 1],
  700: [0.452, 0.876],
  800: [0.365, 0.593],
  900: [0.289, 0.462],
}
/** The same for the dark theme, where the steps are fills under white text. */
const DARK_STEPS: Record<Step, readonly [number, number]> = {
  50: [0.272, 0.352],
  100: [0.313, 0.462],
  200: [0.386, 0.572],
  300: [0.5, 0.676],
  500: [0.688, 0.841],
  600: [0.611, 0.938],
  700: [0.551, 0.979],
  800: [0.405, 0.648],
  900: [0.214, 0.31],
}
/** Coloured text on dark grounds: links and small buttons, and titles. */
const DARK_TEXT = { soft: [0.796, 0.607], strong: [0.924, 0.214] } as const
/** A louder first colour would make the faint steps loud too. */
const MOST_CHROMA = 0.2
/** Grey families stay greyer than their first colour, so Arang reads as charcoal. */
const CHROMA_SHARE: Partial<Record<PaletteName, number>> = { CHARCOAL: 0.4 }

const STEPS: readonly Step[] = [50, 100, 200, 300, 500, 600, 700, 800, 900]
const TEXT_STEPS: readonly Step[] = [500, 600, 700, 800, 900]

/** The site's own pale blue page and its dark twin (styles.css), PASKER's ground. */
export const SITE_GROUND = { light: '#f2f7ff', dark: '#0b1624' } as const

function hueOf(palette: PaletteName): [number, number] {
  const [, chroma, hue] = lchOf(paletteColors(palette, false)[0] as string)
  return [Math.min(chroma, MOST_CHROMA) * (CHROMA_SHARE[palette] ?? 1), hue]
}

export interface BoardSteps {
  /** Fills: --color-brand-50 to 900. */
  fill: Record<Step, string>
  /** Text: --text-color-brand-500 to 900 (the same as the fills in the light theme). */
  text: Record<Step, string>
}

/** The steps of a palette; PASKER keeps the site's blue and needs none. */
export function boardSteps(palette: PaletteName, dark: boolean): BoardSteps | null {
  if (palette === 'PASKER') return null
  const [chroma, hue] = hueOf(palette)
  const table = dark ? DARK_STEPS : LIGHT_STEPS
  const fill = Object.fromEntries(
    STEPS.map((step) => {
      const [lightness, share] = table[step]
      return [step, fromLch(lightness, share * chroma, hue)]
    }),
  ) as Record<Step, string>
  if (!dark) return { fill, text: fill }
  const [soft, strong] = [DARK_TEXT.soft, DARK_TEXT.strong].map(([lightness, share]) =>
    fromLch(lightness, share * chroma, hue),
  ) as [string, string]
  const text = Object.fromEntries(
    TEXT_STEPS.map((step) => [step, step >= 800 ? strong : soft]),
  ) as Record<Step, string>
  return { fill, text }
}

// ---------------------------------------------------------------------------------- ground

/** Soft grounds to choose by hand, besides the palette's own. All keep text at 4.5:1. */
export const GROUNDS = [
  { key: 'blue', color: '#f2f7ff' },
  { key: 'sky', color: '#ecf8ff' },
  { key: 'teal', color: '#e9faf7' },
  { key: 'green', color: '#edfaef' },
  { key: 'ivory', color: '#fdfae6' },
  { key: 'cream', color: '#fcf2e3' },
  { key: 'peach', color: '#fff1ea' },
  { key: 'pink', color: '#fff0f4' },
  { key: 'lilac', color: '#fbeffc' },
  { key: 'lavender', color: '#f2f2ff' },
  { key: 'grey', color: '#f1f2f5' },
  { key: 'offwhite', color: '#fdfaf3' },
] as const
export type GroundKey = (typeof GROUNDS)[number]['key']

/** The name of a ground on offer, for its label; null for one typed in. */
export const groundName = (color: string): GroundKey | null =>
  GROUNDS.find((ground) => ground.color === color.toLowerCase())?.key ?? null

/** Texts that stand on the page: ink and muted ink of the light theme (styles.css). */
const PAGE_INK = ['#1d2939', '#556273'] as const

/**
 * Whether every text of the page reads on `ground` at 4.5:1: ink, muted ink, and the links
 * (700) and titles (800) in the palette's colour.
 */
export function groundReads(ground: string, palette: PaletteName): boolean {
  const titles = boardSteps(palette, false)?.fill ?? { 700: '#17569a', 800: '#15406a' }
  return [...PAGE_INK, titles[700], titles[800]].every((text) => contrast(text, ground) >= 4.5)
}

/**
 * A ground typed in by hand, made just soft enough to read on: mixed with white until every
 * text keeps 4.5:1. A dark colour turns into a pale wash of itself; it is never refused.
 */
export function readableGround(color: string, palette: PaletteName): string {
  const wanted = hexColor(color) ?? SITE_GROUND.light
  if (groundReads(wanted, palette)) return wanted
  for (let step = 1; step <= 40; step += 1) {
    const softer = mixOklab(wanted, '#ffffff', 1 - step / 40)
    if (groundReads(softer, palette)) return softer
  }
  return '#ffffff'
}

/** The ground of a dashboard in this theme: its own colour, its palette's, or none. */
export function groundOf(theme: DashboardTheme, dark: boolean): string {
  const palette = theme.palette ?? 'PASKER'
  if (theme.background === 'PLAIN') return dark ? SITE_GROUND.dark : '#ffffff'
  const chosen = theme.background_color ? hexColor(theme.background_color) : null
  if (chosen) {
    if (chosen === SITE_GROUND.light) return dark ? SITE_GROUND.dark : chosen
    if (!dark) return readableGround(chosen, palette)
    const [, chroma, hue] = lchOf(chosen)
    return fromLch(0.198, Math.min(0.04, chroma * 2.2), hue)
  }
  if (palette === 'PASKER') return dark ? SITE_GROUND.dark : SITE_GROUND.light
  const [chroma, hue] = hueOf(palette)
  return dark
    ? fromLch(0.198, Math.min(0.04, 0.228 * chroma), hue)
    : fromLch(0.975, Math.min(0.016, 0.083 * chroma), hue)
}

// ------------------------------------------------------------------------------ the styles

/**
 * The custom properties a dashboard sets on its own element, so everything inside it takes
 * the palette: the brand steps and the ground (--color-canvas). Nothing in high contrast.
 */
export function boardStyle(
  theme: DashboardTheme,
  mode: { dark: boolean; contrast: boolean },
): CSSProperties | undefined {
  if (mode.contrast) return undefined
  const style: Record<string, string> = {
    '--color-canvas': groundOf(theme, mode.dark),
  }
  const steps = boardSteps(theme.palette ?? 'PASKER', mode.dark)
  if (steps) {
    for (const step of STEPS) style[`--color-brand-${step}`] = steps.fill[step]
    for (const step of TEXT_STEPS) style[`--text-color-brand-${step}`] = steps.text[step]
  }
  return style as CSSProperties
}

/** The dashboard's look on its own element, in the theme of the moment. */
export function useBoardStyle(theme: DashboardTheme): CSSProperties | undefined {
  const { dark, contrast: strong } = useChartTheme()
  return boardStyle(theme, { dark, contrast: strong })
}

/**
 * The page around a dashboard takes its ground while it is shown, as an embed does with its
 * website. Null (a single chart) leaves the page as it is.
 */
export function usePageGround(theme: DashboardTheme | null): void {
  const { dark, contrast: strong } = useChartTheme()
  const ground = theme && !strong ? groundOf(theme, dark) : null
  useLayoutEffect(() => {
    if (!ground) return
    const root = document.documentElement
    root.style.setProperty('--color-canvas', ground)
    return () => {
      root.style.removeProperty('--color-canvas')
    }
  }, [ground])
}

// --------------------------------------------------------------------- buttons, solid text

export interface FillLook {
  fill: string
  /** A step darker under white letters, a step lighter under dark ones. */
  hover: string
  ink: string
  /** The fill is close to the page: a thin edge keeps the button in sight (3:1). */
  edge: boolean
}

/** Letters that read on a fill: white where it reaches 4.5:1, else dark, else black. */
export const inkFor = (fill: string) =>
  ['#ffffff', '#0f1c2e'].find((ink) => contrast(fill, ink) >= 4.5) ?? '#000000'

/** A colour chosen for a button or a solid text, as this theme draws it. */
export function fillLook(color: string, dark: boolean, ground: string): FillLook {
  const fill = forTheme(color, dark)
  const ink = inkFor(fill)
  const hover =
    ink === '#ffffff' ? mixOklab('#000000', fill, 0.15) : mixOklab('#ffffff', fill, 0.22)
  return { fill, hover, ink, edge: contrast(fill, ground) < 3 }
}

/** The custom properties of a chosen fill (.fill-chosen in styles.css). */
export function fillStyle(look: FillLook): CSSProperties {
  return {
    '--fill': look.fill,
    '--fill-hover': look.hover,
    '--fill-ink': look.ink,
  } as CSSProperties
}
