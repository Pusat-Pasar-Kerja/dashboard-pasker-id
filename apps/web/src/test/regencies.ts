/**
 * A made-up regency file in the format of scripts/make-regency-map.mjs: real names and codes,
 * but squares for borders, so a test can tell every point.
 */

const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'

/** One number as the file writes it: zigzag-coded, in five-bit digits, lowest first. */
export function writeNumber(number: number): string {
  let value = number < 0 ? -2 * number - 1 : 2 * number
  let out = ''
  do {
    const low = value % 32
    value = Math.floor(value / 32)
    out += DIGITS[value > 0 ? low + 32 : low]
  } while (value > 0)
  return out
}

/** A border as the file writes it: the first point from the origin, then each step. */
export function writeLine(points: readonly (readonly [number, number])[]): string {
  let x = 0
  let y = 0
  return points
    .map(([px, py]) => {
      const text = writeNumber(px - x) + writeNumber(py - y)
      x = px
      y = py
      return text
    })
    .join('')
}

/**
 * In steps of 0.1 degree from 106 E, 8 S. Bandung (32.04) and Kota Bandung (32.73) share the
 * border at x = 2, walked forwards by one and backwards by the other; Sleman (34.04) and Kota
 * Yogyakarta (34.71) lie far to the east, and Sleman has an island.
 */
export const regencyFile = {
  source: 'Uji',
  edition: 'Uji',
  grid: 0.1,
  origin: [106, -8],
  arcs: [
    // 0: the shared border, from (2,0) up to (2,2)
    writeLine([
      [2, 0],
      [2, 2],
    ]),
    // 1: the rest of Bandung, from (2,2) round to (2,0)
    writeLine([
      [2, 2],
      [0, 2],
      [0, 0],
      [2, 0],
    ]),
    // 2: the rest of Kota Bandung, from (2,0) round to (2,2)
    writeLine([
      [2, 0],
      [4, 0],
      [4, 2],
      [2, 2],
    ]),
    // 3: Sleman, a closed ring
    writeLine([
      [40, 10],
      [44, 10],
      [44, 14],
      [40, 14],
      [40, 10],
    ]),
    // 4: Kota Yogyakarta, a closed ring
    writeLine([
      [44, 10],
      [46, 10],
      [46, 12],
      [44, 12],
      [44, 10],
    ]),
    // 5: an island of Sleman
    writeLine([
      [40, 20],
      [41, 20],
      [41, 21],
      [40, 21],
      [40, 20],
    ]),
  ],
  units: [
    ['32.04', 'Bandung', '32', [[[1, 0]]]],
    ['32.73', 'Kota Bandung', '32', [[[2, ~0]]]],
    ['34.04', 'Sleman', '34', [[[3]], [[5]]]],
    ['34.71', 'Kota Yogyakarta', '34', [[[4]]]],
  ],
}
