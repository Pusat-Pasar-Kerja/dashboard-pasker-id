/**
 * Muat Semua (owner, 28 December 2026): an embed shrinks everything inside it, text included,
 * until all of it shows in its frame without a scroll bar. Shrunk content is laid out wider,
 * and a wider dashboard is lower, so the height is measured again at every scale tried.
 */

/** Smaller than this nobody can read it any more: the rest scrolls instead. */
export const LEAST_SCALE = 0.2

/** What is known while looking: the largest scale seen to fit, the smallest seen too high. */
export interface FitBounds {
  fits: number
  over: number
}

export const START_BOUNDS: FitBounds = { fits: LEAST_SCALE, over: Infinity }

export type FitStep =
  { done: true; scale: number } | { done: false; scale: number; bounds: FitBounds }

/** Three decimals: finer steps only move the picture by a fraction of a pixel. */
const rounded = (scale: number) => Math.floor(scale * 1000) / 1000

/**
 * One step towards the largest scale, at most 1, at which the content shows whole: `height`
 * is the content's own height, measured while it was shown at `scale` in `room` pixels.
 * Answers the scale to try next, or the one to keep.
 */
export function fitStep(bounds: FitBounds, scale: number, height: number, room: number): FitStep {
  const fits = scale * height <= room + 1
  if (fits && scale >= 1) return { done: true, scale: 1 }
  if (!fits && scale <= LEAST_SCALE) return { done: true, scale: LEAST_SCALE }
  const known: FitBounds = fits
    ? { fits: Math.max(bounds.fits, scale), over: bounds.over }
    : { fits: bounds.fits, over: Math.min(bounds.over, scale) }
  const top = Math.min(known.over, 1)
  // Close enough: the largest scale known to fit.
  if (top - known.fits <= 0.01) return { done: true, scale: known.fits }
  // Where this height would just fill the room; halfway when that lies outside what is known.
  let guess = rounded(height > 0 ? Math.min(1, room / height) : 1)
  if (!(guess > known.fits && guess < known.over)) guess = rounded((known.fits + top) / 2)
  return { done: false, scale: guess, bounds: known }
}
