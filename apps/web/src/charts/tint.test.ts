import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { PALETTES } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import {
  contrast,
  forTheme,
  MARK_CONTRAST,
  mixOklab,
  moreColors,
  paletteColors,
  themed,
} from './palette'
import { chartTheme } from './theme'
import { CARD_TEXT, onTint, TEXT_CONTRAST, TINT, tintColors, tintIsReadable } from './tint'

const here = path.dirname(fileURLToPath(import.meta.url))
const styles = readFileSync(path.join(here, '../styles.css'), 'utf8')

/** Every colour an editor can give a card: the palettes and the colours besides them. */
const OFFERED = [
  ...new Set([...PALETTES.flatMap((name) => paletteColors(name, false)), ...moreColors([])]),
]

/** The body of one rule of styles.css. */
const rule = (selector: string) => {
  const at = styles.indexOf(`${selector} {`)
  expect(at, selector).toBeGreaterThanOrEqual(0)
  return styles.slice(at, styles.indexOf('}', at))
}
const percent = (amount: number) => `${Math.round(amount * 100)}%`

describe('tinted cards', () => {
  it('keep every text at 4.5:1 for every colour on offer, light and dark', () => {
    expect(OFFERED.length).toBeGreaterThanOrEqual(27)
    let worst = Infinity
    for (const tint of OFFERED) {
      for (const dark of [false, true]) {
        const { fill, soft, title } = tintColors(tint, dark)
        for (const ground of [fill, soft]) {
          for (const text of [...(dark ? CARD_TEXT.dark : CARD_TEXT.light), title]) {
            const ratio = contrast(text, ground)
            worst = Math.min(worst, ratio)
            expect(
              ratio,
              `${text} on ${ground} (${tint}, ${dark ? 'dark' : 'light'})`,
            ).toBeGreaterThanOrEqual(TEXT_CONTRAST)
          }
        }
      }
      expect(tintIsReadable(tint), tint).toBe(true)
    }
    expect(worst).toBeGreaterThanOrEqual(TEXT_CONTRAST)
  })

  it('stay soft: the card is lighter than its border, which is lighter than the colour', () => {
    for (const tint of OFFERED) {
      const { fill, soft, edge } = tintColors(tint, false)
      expect(contrast(fill, '#ffffff'), tint).toBeLessThan(contrast(soft, '#ffffff'))
      expect(contrast(soft, '#ffffff'), tint).toBeLessThan(contrast(edge, '#ffffff'))
      expect(contrast(edge, '#ffffff'), tint).toBeLessThan(contrast(tint, '#ffffff'))
      // Light enough to read as a tint of white: below 1.3:1 against it.
      expect(contrast(fill, '#ffffff'), tint).toBeLessThan(1.3)
    }
  })

  it('leave a card plain when a colour typed into a file would make text hard to read', () => {
    expect(tintIsReadable('#ffffff')).toBe(false)
    expect(tintIsReadable('#000000')).toBe(false)
    expect(tintIsReadable('#8a3387')).toBe(true)
  })

  it('are drawn by the stylesheet with the same mixes, in light, dark and high contrast', () => {
    const light = rule('.card-tinted')
    expect(light).toContain('--tint-now: var(--tint);')
    expect(light).toContain(`var(--tint-now) ${percent(TINT.light.fill)}, var(--color-surface)`)
    expect(light).toContain(`var(--tint-now) ${percent(TINT.light.soft)}, var(--color-surface)`)
    expect(light).toContain(`var(--tint-now) ${percent(TINT.light.edge)}, var(--color-surface)`)
    expect(light).toContain(`var(--tint-now) ${percent(TINT.light.title)}, ${TINT.light.toward}`)
    const dark = rule("html[data-theme='dark'] .card-tinted")
    expect(dark).toContain('--tint-now: var(--tint-night);')
    expect(dark).toContain(`var(--tint-now) ${percent(TINT.dark.fill)}, var(--color-surface)`)
    expect(dark).toContain(`var(--tint-now) ${percent(TINT.dark.soft)}, var(--color-surface)`)
    expect(dark).toContain(`var(--tint-now) ${percent(TINT.dark.edge)}, var(--color-surface)`)
    expect(dark).toContain(`var(--tint-now) ${percent(TINT.dark.title)}, ${TINT.dark.toward}`)
    // High contrast never tints: the card is the plain surface again.
    const contrastRule = rule("html[data-theme='contrast'] .card-tinted")
    expect(contrastRule).toContain('background-color: var(--color-surface);')
    expect(contrastRule).toContain('--text-color-brand-800: inherit;')
  })

  it('measure against the colours the stylesheet really gives text and cards', () => {
    const [ink, muted, link] = CARD_TEXT.light
    const theme = styles.slice(styles.indexOf('@theme {'), styles.indexOf('@layer base'))
    expect(theme).toContain(`--color-ink: ${ink};`)
    expect(theme).toContain(`--color-ink-muted: ${muted};`)
    expect(theme).toContain(`--color-brand-700: ${link};`)
    expect(theme).toContain(`--color-surface: ${TINT.light.surface};`)
    const night = rule("html[data-theme='dark']")
    const [inkNight, mutedNight, linkNight] = CARD_TEXT.dark
    expect(night).toContain(`--color-ink: ${inkNight};`)
    expect(night).toContain(`--color-ink-muted: ${mutedNight};`)
    expect(night).toContain(`--text-color-brand-700: ${linkNight};`)
    expect(night).toContain(`--color-surface: ${TINT.dark.surface};`)
  })

  it('give charts inside them the tinted ground, and marks keep 3:1 on it', () => {
    for (const name of [null, 'dark'] as const) {
      const plain = chartTheme(name)
      for (const tint of OFFERED) {
        const theme = onTint(plain, tint)
        expect(theme.surface).toBe(tintColors(tint, plain.dark).fill)
        expect(theme.plain).toBe(plain.surface)
        for (const palette of PALETTES) {
          for (const color of paletteColors(palette, false)) {
            const drawn = themed(color, theme)
            expect(contrast(drawn, theme.surface), `${color} on ${tint}`).toBeGreaterThanOrEqual(
              MARK_CONTRAST,
            )
          }
        }
      }
    }
    // A plain card keeps the colours exactly as they were.
    const plain = chartTheme(null)
    expect(themed('#c6870a', plain)).toBe('#c6870a')
    expect(forTheme('#8a3387', true)).toBe('#ed98ca')
  })

  it('mix in OKLab like color-mix() does', () => {
    expect(mixOklab('#ffffff', '#000000', 1)).toBe('#ffffff')
    expect(mixOklab('#ffffff', '#000000', 0)).toBe('#000000')
    expect(mixOklab('#1f6cbc', '#1f6cbc', 0.4)).toBe('#1f6cbc')
    // Half of white in black is the middle grey of OKLab (L 0.5), darker than sRGB's #808080.
    expect(mixOklab('#ffffff', '#000000', 0.5)).toBe('#636363')
  })
})
