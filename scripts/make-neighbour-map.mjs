#!/usr/bin/env node
/**
 * Makes apps/web/public/geo/negara-tetangga.json, the grey countries around Indonesia on the
 * province map, from Natural Earth's countries at 1:50 million (public domain).
 *
 *   node scripts/make-neighbour-map.mjs path/to/ne_50m_admin_0_countries.geojson
 *
 * The source file is not kept in the repo: download it from github.com/nvkelso/natural-earth-vector
 * (folder geojson). Every country but Indonesia that reaches into the box below is cut to the box,
 * simplified and rounded, so the file stays far below 100 KB. Only the name of each country is
 * kept; the map never shows it.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Somewhat more than the map shows of Indonesia's own box, so no cut edge is in sight. */
const BOX = { west: 90, south: -15, east: 150, north: 12 }
/** Degrees: about a kilometre, finer than a pixel on the whole map. */
const TOLERANCE = 0.01
const DECIMALS = 3
/** Square degrees: islands smaller than this are left out. */
const SMALLEST = 0.0005

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const target = resolve(root, 'apps/web/public/geo/negara-tetangga.json')

/** One edge of Sutherland-Hodgman, on a ring without its closing point. */
function clipEdge(points, inside, cross) {
  const out = []
  let prev = points.at(-1)
  for (const cur of points) {
    if (inside(cur)) {
      if (!inside(prev)) out.push(cross(prev, cur))
      out.push(cur)
    } else if (inside(prev)) out.push(cross(prev, cur))
    prev = cur
  }
  return out
}

const atX = (x) => (p, q) => [x, p[1] + ((x - p[0]) / (q[0] - p[0])) * (q[1] - p[1])]
const atY = (y) => (p, q) => [p[0] + ((y - p[1]) / (q[1] - p[1])) * (q[0] - p[0]), y]

function clipRing(ring) {
  let points = ring.map((p) => [p[0], p[1]])
  const [first, last] = [points[0], points.at(-1)]
  if (points.length > 1 && first[0] === last[0] && first[1] === last[1])
    points = points.slice(0, -1)
  points = clipEdge(points, (p) => p[0] >= BOX.west, atX(BOX.west))
  if (points.length) points = clipEdge(points, (p) => p[0] <= BOX.east, atX(BOX.east))
  if (points.length) points = clipEdge(points, (p) => p[1] >= BOX.south, atY(BOX.south))
  if (points.length) points = clipEdge(points, (p) => p[1] <= BOX.north, atY(BOX.north))
  return points
}

function distance(p, a, b) {
  if (a[0] === b[0] && a[1] === b[1]) return Math.hypot(p[0] - a[0], p[1] - a[1])
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
  return Math.abs(dy * p[0] - dx * p[1] + b[0] * a[1] - b[1] * a[0]) / Math.hypot(dx, dy)
}

function douglasPeucker(points) {
  if (points.length < 3) return points.slice()
  const keep = new Uint8Array(points.length)
  keep[0] = keep[points.length - 1] = 1
  const stack = [[0, points.length - 1]]
  while (stack.length) {
    const [start, end] = stack.pop()
    let far = 0
    let at = -1
    for (let i = start + 1; i < end; i += 1) {
      const d = distance(points[i], points[start], points[end])
      if (d > far) [far, at] = [d, i]
    }
    if (at >= 0 && far > TOLERANCE) {
      keep[at] = 1
      stack.push([start, at], [at, end])
    }
  }
  return points.filter((_, i) => keep[i])
}

/** A closed ring split at its farthest point, so both halves keep their shape. */
function simplify(points) {
  if (points.length < 4) return points
  const [x0, y0] = points[0]
  let far = 0
  points.forEach(([x, y], i) => {
    const [fx, fy] = points[far]
    if ((x - x0) ** 2 + (y - y0) ** 2 > (fx - x0) ** 2 + (fy - y0) ** 2) far = i
  })
  const one = douglasPeucker(points.slice(0, far + 1))
  const two = douglasPeucker([...points.slice(far), points[0]])
  return [...one.slice(0, -1), ...two.slice(0, -1)]
}

const area = (ring) =>
  ring.slice(1).reduce((sum, [x1, y1], i) => sum + ring[i][0] * y1 - x1 * ring[i][1], 0) / 2

const round = (v) => Math.round(v * 10 ** DECIMALS) / 10 ** DECIMALS || 0

function finish(points) {
  const out = []
  for (const [x, y] of points) {
    const p = [round(x), round(y)]
    const prev = out.at(-1)
    if (!prev || prev[0] !== p[0] || prev[1] !== p[1]) out.push(p)
  }
  const [first, last] = [out[0], out.at(-1)]
  if (out.length > 1 && first[0] === last[0] && first[1] === last[1]) out.pop()
  if (out.length < 3) return null
  out.push(out[0])
  return Math.abs(area(out)) >= SMALLEST ? out : null
}

const polygonsOf = (geometry) =>
  geometry?.type === 'Polygon'
    ? [geometry.coordinates]
    : geometry?.type === 'MultiPolygon'
      ? geometry.coordinates
      : []

const source = process.argv[2]
if (!source) {
  console.error('Pakai: node scripts/make-neighbour-map.mjs ne_50m_admin_0_countries.geojson')
  process.exit(1)
}
const world = JSON.parse(readFileSync(source, 'utf8'))
const features = []
for (const feature of world.features ?? []) {
  const props = feature.properties ?? {}
  const name = props.NAME || props.ADMIN
  if (!name || name === 'Indonesia' || props.ADMIN === 'Indonesia') continue
  const polygons = []
  for (const polygon of polygonsOf(feature.geometry)) {
    const rings = []
    for (const [i, ring] of polygon.entries()) {
      const done = finish(simplify(clipRing(ring)))
      if (done) rings.push(done)
      // Without its outer ring a polygon is gone, its holes with it.
      else if (i === 0) break
    }
    if (rings.length) polygons.push(rings)
  }
  if (!polygons.length) continue
  const geometry =
    polygons.length === 1
      ? { type: 'Polygon', coordinates: polygons[0] }
      : { type: 'MultiPolygon', coordinates: polygons }
  features.push({ type: 'Feature', properties: { name }, geometry })
}
const text = JSON.stringify({ type: 'FeatureCollection', features })
writeFileSync(target, text)
console.log(`${features.length} negara, ${Buffer.byteLength(text)} byte: ${target}`)
