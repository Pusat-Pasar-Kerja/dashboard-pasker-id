import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { PALETTES } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import { contrast } from '../charts/palette'
import { BANNERS, bannerStyle } from './banner'

const here = path.dirname(fileURLToPath(import.meta.url))
const styles = readFileSync(path.join(here, '../styles.css'), 'utf8')

const hex = (rgb: number[]) =>
  `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`
const channels = (color: string) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16))
/** A colour laid over another at some strength, as the browser blends them. */
const over = (top: readonly number[], alpha: number, under: string) =>
  hex(channels(under).map((v, i) => (top[i] ?? 0) * alpha + v * (1 - alpha)))

/** What white text can stand on in a banner: its gradient, the glow on it, a white photo. */
function grounds(name: (typeof PALETTES)[number]) {
  const look = BANNERS[name]
  const stops = [look.from, look.middle, look.to]
  const [r, g, b, strength] = look.glow
  return {
    stops,
    // The glow at its strongest over any part of the gradient: the worst it can get.
    glow: stops.map((stop) => over([r, g, b], strength, stop)),
    // The shade over the lightest photo there is, at the left, the middle and the right.
    photo: look.shadeAlpha.map((alpha) => over(look.shade, alpha, '#ffffff')),
  }
}

describe('the banner of a dashboard', () => {
  it('keeps the blue of Pusat Pasar Kerja for PASKER, with a shade that holds over a photo', () => {
    expect(BANNERS.PASKER).toEqual({
      from: '#15406a',
      middle: '#17569a',
      to: '#1f6cbc',
      glow: [16, 164, 147, 0.55],
      shade: [14, 44, 75],
      shadeAlpha: [0.9, 0.8, 0.7],
    })
    // The stylesheet falls back to the same values, so a banner without them looks the same.
    const banner = styles.slice(styles.indexOf('.board-banner {'), styles.indexOf('.logo-plate'))
    expect(banner).toContain('var(--banner-mid, #17569a)')
    expect(banner).toContain('var(--banner-glow, rgb(16 164 147 / 0.55))')
    expect(banner).toContain('var(--banner-from, #15406a) 0%')
    expect(banner).toContain('var(--banner-to, #1f6cbc) 100%')
    expect(banner).toContain(
      'rgb(var(--banner-shade, 14 44 75) / var(--banner-shade-start, 0.9)) 0%',
    )
    expect(banner).toContain(
      'rgb(var(--banner-shade, 14 44 75) / var(--banner-shade-middle, 0.8)) 55%',
    )
    expect(banner).toContain(
      'rgb(var(--banner-shade, 14 44 75) / var(--banner-shade-end, 0.7)) 100%',
    )
  })

  it('keeps white text at 4.5:1 on the PASKER gradient and over any photo', () => {
    // Its glow alone is stronger; it lies in the corner where no text reaches.
    const { stops, photo } = grounds('PASKER')
    for (const ground of [...stops, ...photo]) {
      expect(contrast('#ffffff', ground), ground).toBeGreaterThanOrEqual(4.5)
    }
  })

  it.each(PALETTES.filter((name) => name !== 'PASKER'))(
    'keeps white text at 4.5:1 on every part of the %s banner',
    (name) => {
      const { stops, glow, photo } = grounds(name)
      for (const ground of [...stops, ...glow, ...photo]) {
        expect(contrast('#ffffff', ground), `${name} ${ground}`).toBeGreaterThanOrEqual(4.5)
      }
    },
  )

  it('shows a picture on the right of a wide screen and keeps the words on its shade', () => {
    const photo = styles.slice(
      styles.indexOf('@media (width >= 64rem)'),
      styles.indexOf('.logo-plate'),
    )
    // Under the words: 0.85 up to 50rem, then it fades; the second layer only darkens more.
    expect(photo).toContain('rgb(var(--banner-shade, 14 44 75) / 0.85) 0,')
    expect(photo).toContain('rgb(var(--banner-shade, 14 44 75) / 0.85) 50rem,')
    expect(photo).toContain('transparent 64rem')
    expect(photo).toContain('object-position: right center')
    for (const name of PALETTES) {
      const ground = over(BANNERS[name].shade, 0.85, '#ffffff')
      expect(contrast('#ffffff', ground), `${name} ${ground}`).toBeGreaterThanOrEqual(4.5)
    }
    // The words start after the padding (1.75rem) and are at most 48rem wide: within 50rem.
    // The wide screen is the lg of the page (64rem), where the words stop at 48rem.
    const view = readFileSync(path.join(here, 'BoardView.tsx'), 'utf8')
    expect(view).toContain('sm:px-7')
    expect(view).toContain("bannerUrl ? 'lg:max-w-[48rem]' : ''")
    expect(view).toContain("bannerUrl ? 'board-banner-photo' : ''")
    expect(styles).not.toContain('--breakpoint-lg')
  })

  it('keeps the description in files readable on every gradient', () => {
    for (const name of PALETTES) {
      for (const stop of grounds(name).stops) {
        expect(contrast('#e8f1fb', stop), `${name} ${stop}`).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('is a family of its own for every palette', () => {
    const looks = PALETTES.map((name) => BANNERS[name].middle)
    expect(new Set(looks).size).toBe(PALETTES.length)
  })

  it('hands its colours to the stylesheet', () => {
    expect(bannerStyle('PURPLE')).toEqual({
      '--banner-from': '#2c1238',
      '--banner-mid': '#4e1c5a',
      '--banner-to': '#753078',
      '--banner-glow': 'rgb(152 135 239 / 0.4)',
      '--banner-shade': '44 18 56',
      '--banner-shade-start': '0.9',
      '--banner-shade-middle': '0.8',
      '--banner-shade-end': '0.7',
    })
  })
})
