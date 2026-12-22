/**
 * The official logos in public/brand: the Kemnaker emblem with its name, and the Pasker ID
 * wordmark. Copied unchanged from the office's own files (only editor notes were taken out of
 * the SVG); width and height are their proportions, so they are never stretched.
 */
export const LOGOS = {
  kemnaker: { src: `${import.meta.env.BASE_URL}brand/kemnaker.svg`, width: 33, height: 44 },
  pasker: { src: `${import.meta.env.BASE_URL}brand/paskerid.png`, width: 107, height: 30 },
} as const

/** The plate around the logos, in px, the same on the page and in files. */
export const PLATE = { padX: 12, padY: 8, gap: 12, rule: 1, radius: 12 } as const

export const plateSize = () => ({
  width: PLATE.padX * 2 + LOGOS.kemnaker.width + PLATE.gap * 2 + PLATE.rule + LOGOS.pasker.width,
  height: PLATE.padY * 2 + LOGOS.kemnaker.height,
})
