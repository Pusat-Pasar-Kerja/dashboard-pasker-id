import type { PaletteName } from '@dashboard/shared'
import type { CSSProperties } from 'react'

/** The head of a dashboard in the colours of one palette family. */
export interface BannerLook {
  /** The gradient from left to right. */
  from: string
  middle: string
  to: string
  /** The glow in the top right corner: red, green, blue (0..255) and its strength (0..1). */
  glow: readonly [number, number, number, number]
  /** The shade over a picture: red, green, blue, and its strength at the left, middle, right. */
  shade: readonly [number, number, number]
  shadeAlpha: readonly [number, number, number]
}

/** A shade that keeps white text at 4.5:1 even over a white picture (banner.test.ts). */
const SHADE_ALPHA = [0.9, 0.8, 0.7] as const

/**
 * One banner per palette family, dark enough that the white title and description keep 4.5:1
 * on every part of it (banner.test.ts). PASKER is the blue of the Pusat Pasar Kerja site,
 * unchanged since the first release, except for the shade over a picture: its right end was
 * so light that a description running across a phone fell to about 2.3:1 over a light photo.
 * Its glow is the one place stronger than 4.5:1 allows, but it lies in the top right corner,
 * where no text reaches (measured 4.6:1 at most on a 375 px phone).
 */
export const BANNERS: Record<PaletteName, BannerLook> = {
  PASKER: {
    from: '#15406a',
    middle: '#17569a',
    to: '#1f6cbc',
    glow: [16, 164, 147, 0.55],
    shade: [14, 44, 75],
    shadeAlpha: SHADE_ALPHA,
  },
  OCEAN: {
    from: '#0a2f4d',
    middle: '#0b4a73',
    to: '#0b6497',
    glow: [35, 162, 224, 0.36],
    shade: [10, 47, 77],
    shadeAlpha: SHADE_ALPHA,
  },
  TEAL: {
    from: '#08393a',
    middle: '#0a5652',
    to: '#0b6e65',
    glow: [35, 162, 224, 0.3],
    shade: [8, 57, 58],
    shadeAlpha: SHADE_ALPHA,
  },
  NAVY: {
    from: '#0b1d36',
    middle: '#122f58',
    to: '#1a477f',
    glow: [91, 155, 234, 0.45],
    shade: [11, 29, 54],
    shadeAlpha: SHADE_ALPHA,
  },
  SUNRISE: {
    from: '#4a1a10',
    middle: '#7a2b14',
    to: '#9a3c15',
    glow: [240, 160, 60, 0.3],
    shade: [74, 26, 16],
    shadeAlpha: SHADE_ALPHA,
  },
  GREEN: {
    from: '#0b311f',
    middle: '#104f30',
    to: '#16683d',
    glow: [16, 164, 147, 0.4],
    shade: [11, 49, 31],
    shadeAlpha: SHADE_ALPHA,
  },
  PURPLE: {
    from: '#2c1238',
    middle: '#4e1c5a',
    to: '#753078',
    glow: [152, 135, 239, 0.4],
    shade: [44, 18, 56],
    shadeAlpha: SHADE_ALPHA,
  },
}

/** The banner's colours for the stylesheet (.board-banner, .board-banner-shade). */
export function bannerStyle(palette: PaletteName): CSSProperties {
  const look = BANNERS[palette]
  const [r, g, b, strength] = look.glow
  const [start, middle, end] = look.shadeAlpha
  return {
    '--banner-from': look.from,
    '--banner-mid': look.middle,
    '--banner-to': look.to,
    '--banner-glow': `rgb(${r} ${g} ${b} / ${strength})`,
    '--banner-shade': look.shade.join(' '),
    '--banner-shade-start': String(start),
    '--banner-shade-middle': String(middle),
    '--banner-shade-end': String(end),
  } as CSSProperties
}
