import { contrast, forTheme, mixOklab } from './palette'
import type { ChartTheme } from './theme'

/**
 * Tinted cards ("Warna Kartu: Berwarna Lembut"): how much of the tint goes into the card, its
 * light accents (table heads, chosen options), its border and its title, mixed in OKLab.
 * styles.css (.card-tinted) draws the same mixes with color-mix(); tint.test.ts keeps both in
 * step and proves every text stays at 4.5:1.
 */
export const TINT = {
  light: { fill: 0.12, soft: 0.16, edge: 0.28, title: 0.7, toward: '#000000', surface: '#ffffff' },
  dark: { fill: 0.18, soft: 0.24, edge: 0.4, title: 0.35, toward: '#ffffff', surface: '#122136' },
} as const

/** Texts that stand on a card: ink, muted, and links and small buttons (brand-700). */
export const CARD_TEXT = {
  light: ['#1d2939', '#556273', '#17569a'],
  dark: ['#e6edf6', '#a9b8ca', '#8fc2f3'],
} as const

/** Body text on a card needs this much against it (WCAG 1.4.3). */
export const TEXT_CONTRAST = 4.5

/** The colours of a card tinted with `tint` (its light step), in the light or dark theme. */
export function tintColors(tint: string, dark: boolean, surface?: string) {
  const how = dark ? TINT.dark : TINT.light
  const step = forTheme(tint, dark)
  const under = surface ?? how.surface
  return {
    fill: mixOklab(step, under, how.fill),
    soft: mixOklab(step, under, how.soft),
    edge: mixOklab(step, under, how.edge),
    title: mixOklab(step, how.toward, how.title),
  }
}

/**
 * Whether every text stays readable on this tint, light and dark, on the card and on its light
 * accents. Every colour on offer does (tint.test.ts); a colour typed into a file by hand that
 * does not leaves its card plain.
 */
export function tintIsReadable(tint: string): boolean {
  return ([false, true] as const).every((dark) => {
    const { fill, soft, title } = tintColors(tint, dark)
    const texts = [...(dark ? CARD_TEXT.dark : CARD_TEXT.light), title]
    return [fill, soft].every((ground) =>
      texts.every((text) => contrast(text, ground) >= TEXT_CONTRAST),
    )
  })
}

/**
 * The theme of a chart inside a tinted card: what is drawn in the colour of the card (rims of
 * labels, borders of slices) takes the tint, and marks keep their 3:1 on it (palette.themed).
 */
export function onTint(theme: ChartTheme, tint: string): ChartTheme {
  return {
    ...theme,
    surface: tintColors(tint, theme.dark, theme.surface).fill,
    plain: theme.surface,
  }
}
