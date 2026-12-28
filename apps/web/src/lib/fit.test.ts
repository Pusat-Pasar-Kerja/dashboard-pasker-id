import { describe, expect, it } from 'vitest'
import { fitStep, LEAST_SCALE, START_BOUNDS, type FitBounds } from './fit'

/** Muat Semua: the largest scale at which a whole dashboard shows in its frame. */

/** A made-up dashboard: laid out wider when shrunk, so it is lower too. */
const heightAt = (scale: number) => 600 + 900 * scale

/** Steps as the frame takes them, at most as many as it allows. */
function search(room: number, most = 12) {
  let scale = 1
  let bounds: FitBounds = START_BOUNDS
  for (let step = 1; step <= most; step += 1) {
    const next = fitStep(bounds, scale, heightAt(scale), room)
    if (next.done) return { scale: next.scale, steps: step }
    scale = next.scale
    bounds = next.bounds
  }
  return { scale: bounds.fits, steps: most }
}

describe('fitting a dashboard into its frame', () => {
  it('keeps the full size when everything fits', () => {
    expect(fitStep(START_BOUNDS, 1, 700, 776)).toEqual({ done: true, scale: 1 })
  })

  it('shrinks a dashboard that is too high until it just fits', () => {
    const { scale, steps } = search(776)
    // 900s² + 600s = 776 at about s = 0.653.
    expect(scale * heightAt(scale)).toBeLessThanOrEqual(777)
    expect(scale).toBeGreaterThan(0.64)
    expect(steps).toBeLessThanOrEqual(12)
  })

  it('first tries the scale at which the height would just fill the frame', () => {
    expect(fitStep(START_BOUNDS, 1, 1552, 776)).toEqual({
      done: false,
      scale: 0.5,
      bounds: { fits: LEAST_SCALE, over: 1 },
    })
  })

  it('stops at the smallest readable size, and lets the rest scroll', () => {
    expect(fitStep(START_BOUNDS, LEAST_SCALE, 20_000, 776)).toEqual({
      done: true,
      scale: LEAST_SCALE,
    })
  })
})
