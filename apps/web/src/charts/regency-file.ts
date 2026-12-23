import type { Regency } from '@dashboard/shared'
import type { GeoFeature, Position } from './geo'

/**
 * Reads apps/web/public/geo/indonesia-kabupaten-kota.json, made by scripts/make-regency-map.mjs.
 * Every border between two units is kept once, as a string of steps of `grid` degrees: the first
 * point from `origin`, then the step to each next point. Each number is zigzag-coded (0, -1, 1,
 * -2, ... as 0, 1, 2, 3, ...) in base64url digits of five bits; 32 added means more digits
 * follow. A unit lists its pieces, each piece its rings (the outline, then its holes), each ring
 * its borders: number i walks border i, ~i (that is -1 - i) walks it backwards.
 */
export interface RegencyFile {
  regencies: Regency[]
  /** One shape per unit, named by its code. */
  features: GeoFeature[]
}

const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
const VALUE = new Map([...DIGITS].map((digit, at) => [digit, at]))

/** The numbers in one border's text. */
export function readNumbers(text: string): number[] {
  const out: number[] = []
  let value = 0
  let scale = 1
  for (const digit of text) {
    const at = VALUE.get(digit)
    if (at === undefined) throw new Error('MAP_FILE')
    value += (at & 31) * scale
    if (at & 32) {
      scale *= 32
      continue
    }
    out.push(value % 2 === 1 ? -(value + 1) / 2 : value / 2)
    value = 0
    scale = 1
  }
  if (scale !== 1) throw new Error('MAP_FILE')
  return out
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isRefs = (value: unknown): value is number[] =>
  Array.isArray(value) && value.length > 0 && value.every(Number.isInteger)

const isShape = (value: unknown): value is number[][][] =>
  Array.isArray(value) &&
  value.length > 0 &&
  value.every((piece) => Array.isArray(piece) && piece.length > 0 && piece.every(isRefs))

/** The units and their shapes; throws MAP_FILE for a file that is not one. */
export function readRegencyFile(json: unknown): RegencyFile {
  if (!isRecord(json)) throw new Error('MAP_FILE')
  const { grid, origin, arcs, units } = json
  if (
    typeof grid !== 'number' ||
    !(grid > 0) ||
    !Array.isArray(origin) ||
    !origin.every(Number.isFinite) ||
    origin.length !== 2 ||
    !Array.isArray(arcs) ||
    !arcs.every((arc) => typeof arc === 'string') ||
    !Array.isArray(units)
  ) {
    throw new Error('MAP_FILE')
  }
  const [west, south] = origin as [number, number]
  const lines = (arcs as string[]).map((text) => {
    const numbers = readNumbers(text)
    if (numbers.length < 2 || numbers.length % 2 !== 0) throw new Error('MAP_FILE')
    const line: Position[] = []
    let x = 0
    let y = 0
    for (let at = 0; at < numbers.length; at += 2) {
      x += numbers[at] as number
      y += numbers[at + 1] as number
      line.push([west + x * grid, south + y * grid])
    }
    return line
  })

  const ringOf = (refs: number[]): Position[] => {
    const ring: Position[] = []
    for (const ref of refs) {
      const line = lines[ref >= 0 ? ref : ~ref]
      if (!line) throw new Error('MAP_FILE')
      const walked = ref >= 0 ? line : [...line].reverse()
      ring.push(...(ring.length ? walked.slice(1) : walked))
    }
    const [first] = ring
    const last = ring[ring.length - 1]
    if (first && last && (first[0] !== last[0] || first[1] !== last[1])) ring.push(first)
    if (ring.length < 4) throw new Error('MAP_FILE')
    return ring
  }

  const regencies: Regency[] = []
  const features: GeoFeature[] = []
  const seen = new Set<string>()
  for (const unit of units) {
    if (!Array.isArray(unit)) throw new Error('MAP_FILE')
    const [code, name, province, shape] = unit as unknown[]
    if (
      typeof code !== 'string' ||
      !/^\d{2}\.\d{2}$/.test(code) ||
      seen.has(code) ||
      typeof name !== 'string' ||
      !name.trim() ||
      typeof province !== 'string' ||
      !code.startsWith(`${province}.`) ||
      !isShape(shape)
    ) {
      throw new Error('MAP_FILE')
    }
    seen.add(code)
    regencies.push({ code, name: name.trim(), province })
    features.push({
      type: 'Feature',
      properties: { name: code },
      geometry: { type: 'MultiPolygon', coordinates: shape.map((piece) => piece.map(ringOf)) },
    })
  }
  if (!features.length) throw new Error('MAP_FILE')
  return { regencies, features }
}
