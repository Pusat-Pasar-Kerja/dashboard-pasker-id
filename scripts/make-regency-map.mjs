#!/usr/bin/env node
/**
 * Makes apps/web/public/geo/indonesia-kabupaten-kota.json, the borders of the regency and city
 * map, from Badan Informasi Geospasial (BIG): "Batas Wilayah Administrasi Kabupaten/Kota",
 * edition June 2026, with 38 provinces, 514 regencies and cities and their Kemendagri codes.
 * The data is free and listed as open on data.go.id; it carries no CC BY licence, so the map
 * names BIG under itself and says the borders are indicative, not a legal reference.
 *
 *   node scripts/make-regency-map.mjs path/to/kabkota.geojson
 *
 * The source file is not kept in the repo. It is one answer of BIG's map service (541 shapes,
 * below the 1,000 the service gives at once):
 *
 *   https://geoservices.big.go.id/rbi/rest/services/BATASWILAYAH/BATAS_KABKOTA_AR/MapServer/0/query
 *     ?where=1%3D1&outFields=NAMOBJ,WADMKK,WADMPR,KDPPUM,KDPKAB,TIPADM,REMARK
 *     &maxAllowableOffset=0.002&geometryPrecision=5&outSR=4326&f=geojson
 *
 * What happens to it:
 *  1. Shapes without a regency name (islands assigned only to a province, and Danau Moat, a
 *     disputed lake) are left out. Shapes under one code become one unit.
 *  2. Rings are read by their direction, not by how the answer groups them: the service puts
 *     some islands in as holes.
 *  3. The service simplified every shape on its own, so two neighbours do not always share the
 *     same points. Points of two units very close together become one, and each point is
 *     copied into the border of the neighbour it lies on, so every border is one line again,
 *     used by both sides.
 *  4. Islands smaller than SMALLEST go. Each unit keeps its largest piece, its islands of at
 *     least 1/RELATIVE of that piece (Kepulauan Seribu is all small islands), and every piece
 *     that borders another unit, so no hole opens between neighbours.
 *  5. Every border between two junctions is simplified once (Douglas-Peucker), so neighbours
 *     keep meeting without gaps, then rounded to GRID.
 *  6. The file keeps each border once, as a string of whole steps of GRID: the first point from
 *     the origin, then the step to each next point, each number zigzag-coded in groups of five
 *     bits (base64url digits, 32 = more to come). Units name their rings as lists of borders; a
 *     border written ~i (that is -1 - i) is border i walked backwards. apps/web/src/charts/
 *     regency-file.ts reads it.
 *
 * Options, for trying other sizes: --tolerance=degrees --smallest=square-degrees --grid=degrees
 * --out=file.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const options = Object.fromEntries(
  process.argv
    .slice(3)
    .map((arg) => /^--(\w+)=(.+)$/.exec(arg))
    .filter(Boolean)
    .map(([, name, value]) => [name, value]),
)

/** The service rounded to five decimals; everything below counts in these steps. */
const SOURCE = 1e5
/** The service let each copy of a border stray this far (0.002 degree), plus its rounding. */
const SNAP = 205
/** Points of two units closer than this (0.0002 degree, about 22 m) become one point. */
const SAME_POINT = 20
/** Degrees: about 280 m, some two pixels when the map is zoomed in all the way. */
const TOLERANCE = Number(options.tolerance ?? 0.0025)
/** Square degrees, about 0.4 km²: smaller islands are left out, except a unit's largest piece. */
const SMALLEST = Number(options.smallest ?? 0.00003)
/** A unit keeps its islands of at least this share of its largest, even below SMALLEST. */
const RELATIVE = 20
/** Degrees per step of the file: about 44 m, under half a pixel at the closest zoom. */
const GRID = Number(options.grid ?? 0.0004)
const EDITION = 'Juni 2026'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const target = resolve(
  options.out ?? resolve(root, 'apps/web/public/geo/indonesia-kabupaten-kota.json'),
)

const source = process.argv[2]
if (!source) {
  console.error('Pakai: node scripts/make-regency-map.mjs kabkota.geojson')
  process.exit(1)
}

// ------------------------------------------------------------------------------ reading

const textOf = (value) => (typeof value === 'string' ? value.trim() : '')
const polygonsOf = (geometry) =>
  geometry?.type === 'Polygon'
    ? [geometry.coordinates]
    : geometry?.type === 'MultiPolygon'
      ? geometry.coordinates
      : []

/** A ring in whole steps of the source, without repeated points or its closing point. */
function toSteps(ring) {
  const out = []
  for (const point of ring) {
    const p = [Math.round(point[0] * SOURCE), Math.round(point[1] * SOURCE)]
    const prev = out.at(-1)
    if (!prev || prev[0] !== p[0] || prev[1] !== p[1]) out.push(p)
  }
  while (out.length > 1 && out[0][0] === out.at(-1)[0] && out[0][1] === out.at(-1)[1]) out.pop()
  return out.length >= 3 ? out : null
}

/** The area of a ring: positive when it runs counter-clockwise (an outer ring in GeoJSON). */
function areaOf(ring) {
  const [x0, y0] = ring[0]
  let sum = 0
  for (let i = 1; i + 1 < ring.length; i += 1) {
    sum += (ring[i][0] - x0) * (ring[i + 1][1] - y0) - (ring[i + 1][0] - x0) * (ring[i][1] - y0)
  }
  return sum / 2
}

function inside([x, y], ring) {
  let within = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) within = !within
  }
  return within
}

const answer = JSON.parse(readFileSync(source, 'utf8'))
const units = new Map()
let leftOut = 0
for (const feature of answer.features ?? []) {
  const props = feature.properties ?? {}
  const name = textOf(props.WADMKK)
  if (!name) {
    leftOut += 1
    continue
  }
  const code = textOf(props.KDPKAB)
  const province = textOf(props.KDPPUM)
  if (!/^\d{2}\.\d{2}$/.test(code) || !code.startsWith(`${province}.`)) {
    throw new Error(`Kode tidak dikenal: "${code}" (${name}, provinsi "${province}")`)
  }
  // TIPADM 5 is a city, 4 a regency; the name of a city always starts with "Kota".
  const city = Number(props.TIPADM) === 5
  if (city !== name.startsWith('Kota ')) throw new Error(`${code} ${name}: TIPADM ${props.TIPADM}`)
  let unit = units.get(code)
  if (!unit) {
    unit = { code, name, province, city, rings: [], parts: 0 }
    units.set(code, unit)
  } else if (unit.name !== name || unit.province !== province || unit.city !== city) {
    throw new Error(`${code}: "${unit.name}" dan "${name}" berbeda`)
  }
  unit.parts += 1
  for (const polygon of polygonsOf(feature.geometry)) {
    for (const ring of polygon) {
      const steps = toSteps(ring)
      if (steps) unit.rings.push(steps)
    }
  }
}

// ------------------------------------------------------------------------------ pieces

let piecesIn = 0
for (const unit of units.values()) {
  const outers = []
  const holes = []
  for (const ring of unit.rings) {
    const area = areaOf(ring)
    if (area > 0) outers.push({ ring, area, holes: [] })
    else if (area < 0) holes.push({ ring, area: -area })
  }
  piecesIn += outers.length
  outers.sort((a, b) => b.area - a.area)
  // A hole belongs to the smallest outer ring around it; holes around nothing are slivers.
  for (const hole of holes) {
    const host = outers
      .filter((outer) => outer.area > hole.area && inside(hole.ring[0], outer.ring))
      .at(-1)
    host?.holes.push(hole)
  }
  if (!outers.length) throw new Error(`${unit.code} ${unit.name} tidak punya bentuk`)
  unit.outers = outers
}

const ringsOf = (unit) => unit.outers.flatMap((outer) => [outer, ...outer.holes])

// ------------------------------------------------------------------------------ one border

const CELL = 1000
const cellKey = (cx, cy) => cx * 100_000 + cy
const pointKey = (p) => p[0] * 2 ** 25 + (p[1] + 2 ** 24)

/** Every point of every unit in a grid of CELL steps. */
function pointGrid() {
  const grid = new Map()
  for (const unit of units.values()) {
    for (const { ring } of ringsOf(unit)) {
      for (const p of ring) {
        const at = cellKey(Math.floor(p[0] / CELL), Math.floor(p[1] / CELL))
        let list = grid.get(at)
        if (!list) grid.set(at, (list = []))
        list.push({ p, unit })
      }
    }
  }
  return grid
}

/** Without repeated points, as moving points can leave them. */
function tidy(ring) {
  const out = ring.filter((p, i) => {
    const next = ring[(i + 1) % ring.length]
    return p[0] !== next[0] || p[1] !== next[1]
  })
  return out.length >= 3 ? out : null
}

// Points of two units this close are one point: the same corner, rounded apart.
let moved = 0
{
  const grid = pointGrid()
  const settled = new Set()
  for (const unit of [...units.values()].sort((a, b) => (a.code < b.code ? -1 : 1))) {
    for (const { ring } of ringsOf(unit)) {
      for (const p of ring) {
        if (settled.has(p)) continue
        settled.add(p)
        const cx = Math.floor(p[0] / CELL)
        const cy = Math.floor(p[1] / CELL)
        for (let x = cx - 1; x <= cx + 1; x += 1) {
          for (let y = cy - 1; y <= cy + 1; y += 1) {
            for (const near of grid.get(cellKey(x, y)) ?? []) {
              const q = near.p
              if (near.unit === unit || settled.has(q)) continue
              if (Math.hypot(q[0] - p[0], q[1] - p[1]) > SAME_POINT) continue
              if (q[0] !== p[0] || q[1] !== p[1]) moved += 1
              q[0] = p[0]
              q[1] = p[1]
              settled.add(q)
            }
          }
        }
      }
    }
  }
  for (const unit of units.values()) {
    unit.outers = unit.outers.flatMap((outer) => {
      const ring = tidy(outer.ring)
      if (!ring) return []
      const holes = outer.holes.flatMap((hole) => {
        const tidied = tidy(hole.ring)
        return tidied ? [{ ...hole, ring: tidied }] : []
      })
      return [{ ...outer, ring, holes }]
    })
    if (!unit.outers.length) throw new Error(`${unit.code} ${unit.name} tidak punya bentuk`)
  }
}

/** Every point of every unit, to find the points that lie on a neighbour's border. */
const points = pointGrid()

/** How far a point is from a segment, and where along it (0 at a, 1 at b). */
function along(p, a, b) {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const length = dx * dx + dy * dy
  if (length === 0) return { distance: Math.hypot(p[0] - a[0], p[1] - a[1]), t: 0 }
  const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length
  const x = a[0] + t * dx
  const y = a[1] + t * dy
  return { distance: Math.hypot(p[0] - x, p[1] - y), t }
}

/** The ring with the neighbours' points that lie on its edges, each on its nearest edge. */
function withNeighbourPoints(ring, unit) {
  const own = new Set(ring.map(pointKey))
  const best = new Map()
  for (let i = 0; i < ring.length; i += 1) {
    const a = ring[i]
    const b = ring[(i + 1) % ring.length]
    const x0 = Math.floor((Math.min(a[0], b[0]) - SNAP) / CELL)
    const x1 = Math.floor((Math.max(a[0], b[0]) + SNAP) / CELL)
    const y0 = Math.floor((Math.min(a[1], b[1]) - SNAP) / CELL)
    const y1 = Math.floor((Math.max(a[1], b[1]) + SNAP) / CELL)
    for (let cx = x0; cx <= x1; cx += 1) {
      for (let cy = y0; cy <= y1; cy += 1) {
        for (const { p, unit: other } of points.get(cellKey(cx, cy)) ?? []) {
          if (other === unit) continue
          const key = pointKey(p)
          if (own.has(key)) continue
          const { distance, t } = along(p, a, b)
          if (distance > SNAP || t <= 0 || t >= 1) continue
          const known = best.get(key)
          if (!known || distance < known.distance) best.set(key, { p, edge: i, t, distance })
        }
      }
    }
  }
  if (!best.size) return { ring, added: 0 }
  const byEdge = new Map()
  for (const found of best.values()) {
    let list = byEdge.get(found.edge)
    if (!list) byEdge.set(found.edge, (list = []))
    list.push(found)
  }
  const out = []
  ring.forEach((p, i) => {
    out.push(p)
    for (const found of (byEdge.get(i) ?? []).sort((m, n) => m.t - n.t)) out.push(found.p)
  })
  return { ring: out, added: best.size }
}

let shared = 0
for (const unit of units.values()) {
  for (const part of ringsOf(unit)) {
    const done = withNeighbourPoints(part.ring, unit)
    shared += done.added
    part.ring = done.ring
  }
}

// ------------------------------------------------------------------------------ pieces

/** The units along each edge, to tell a piece on land from an island. */
const edgeKey = (a, b) => {
  const [m, n] = [pointKey(a), pointKey(b)]
  return m < n ? `${m}:${n}` : `${n}:${m}`
}
const edges = new Map()
for (const unit of units.values()) {
  for (const { ring } of ringsOf(unit)) {
    ring.forEach((p, i) => {
      const key = edgeKey(p, ring[(i + 1) % ring.length])
      const known = edges.get(key)
      if (known === undefined) edges.set(key, unit)
      else if (known !== unit) edges.set(key, null)
    })
  }
}
const onLand = (ring) =>
  ring.some((p, i) => edges.get(edgeKey(p, ring[(i + 1) % ring.length])) === null)

// Small islands go, but a small piece between neighbours stays: without it they would
// show a hole. Each unit keeps its largest piece, and a unit of small islands only
// (Kepulauan Seribu) keeps the islands at least 1/RELATIVE of its largest.
const smallest = SMALLEST * SOURCE * SOURCE
let piecesKept = 0
for (const unit of units.values()) {
  const least = Math.min(smallest, unit.outers[0].area / RELATIVE)
  const kept = unit.outers.filter(
    (outer, i) => i === 0 || outer.area >= least || onLand(outer.ring),
  )
  piecesKept += kept.length
  unit.pieces = kept.map((outer) => [
    outer.ring,
    ...outer.holes
      .filter((hole) => hole.area >= smallest || onLand(hole.ring))
      .map((hole) => hole.ring),
  ])
}

// ------------------------------------------------------------------------------ borders

/** A point is a junction where the rings through it stop sharing their neighbours. */
const neighbours = new Map()
const junctions = new Set()
for (const unit of units.values()) {
  for (const piece of unit.pieces) {
    for (const ring of piece) {
      ring.forEach((p, i) => {
        const key = pointKey(p)
        const prev = pointKey(ring[(i + ring.length - 1) % ring.length])
        const next = pointKey(ring[(i + 1) % ring.length])
        const pair = prev < next ? `${prev}:${next}` : `${next}:${prev}`
        const known = neighbours.get(key)
        if (known === undefined) neighbours.set(key, pair)
        else if (known !== pair) junctions.add(key)
      })
    }
  }
}

const arcs = []
const arcByKey = new Map()

/** The number of a border, ~number when it is walked the other way; new borders are added. */
function arcRef(line) {
  const forward = line.map(pointKey).join(',')
  const known = arcByKey.get(forward)
  if (known !== undefined) return known
  const backward = line.map(pointKey).reverse().join(',')
  const back = arcByKey.get(backward)
  if (back !== undefined) return ~back
  arcs.push(line)
  arcByKey.set(forward, arcs.length - 1)
  return arcs.length - 1
}

/** A ring without junctions is one closed border, started at its lowest point, one way round. */
function closedRef(ring) {
  let low = 0
  ring.forEach((p, i) => {
    if (pointKey(p) < pointKey(ring[low])) low = i
  })
  const turned = [...ring.slice(low), ...ring.slice(0, low)]
  const next = pointKey(turned[1])
  const prev = pointKey(turned.at(-1))
  if (next < prev) return arcRef([...turned, turned[0]])
  const back = [turned[0], ...turned.slice(1).reverse()]
  return ~arcRef([...back, back[0]])
}

function ringRefs(ring) {
  const cuts = []
  ring.forEach((p, i) => {
    if (junctions.has(pointKey(p))) cuts.push(i)
  })
  if (!cuts.length) return [closedRef(ring)]
  const start = cuts[0]
  const turned = [...ring.slice(start), ...ring.slice(0, start)]
  const at = cuts.map((i) => i - start)
  return at.map((from, k) => {
    const to = k + 1 < at.length ? at[k + 1] : turned.length
    return arcRef([...turned.slice(from, to), turned[to % turned.length]])
  })
}

for (const unit of units.values()) {
  unit.shape = unit.pieces.map((piece) => piece.map(ringRefs))
}

// ------------------------------------------------------------------------------ simplifying

function distance(p, a, b) {
  return along(p, a, b).distance
}

function douglasPeucker(line, tolerance) {
  if (line.length < 3) return line.slice()
  const keep = new Uint8Array(line.length)
  keep[0] = keep[line.length - 1] = 1
  const stack = [[0, line.length - 1]]
  while (stack.length) {
    const [start, end] = stack.pop()
    let far = 0
    let at = -1
    for (let i = start + 1; i < end; i += 1) {
      const d = distance(line[i], line[start], line[end])
      if (d > far) [far, at] = [d, i]
    }
    if (at >= 0 && far > tolerance) {
      keep[at] = 1
      stack.push([start, at], [at, end])
    }
  }
  return line.filter((_, i) => keep[i])
}

/** A closed border is split at its farthest point, so both halves keep their shape. */
function simplifyArc(line, tolerance) {
  const first = line[0]
  const last = line.at(-1)
  if (first[0] !== last[0] || first[1] !== last[1] || line.length < 5) {
    return douglasPeucker(line, tolerance)
  }
  let far = 0
  line.forEach(([x, y], i) => {
    const [fx, fy] = line[far]
    if ((x - first[0]) ** 2 + (y - first[1]) ** 2 > (fx - first[0]) ** 2 + (fy - first[1]) ** 2)
      far = i
  })
  const one = douglasPeucker(line.slice(0, far + 1), tolerance)
  const two = douglasPeucker(line.slice(far), tolerance)
  return [...one, ...two.slice(1)]
}

const step = GRID * SOURCE
const onGrid = (line) => {
  const out = []
  for (const [x, y] of line) {
    const p = [Math.round(x / step), Math.round(y / step)]
    const prev = out.at(-1)
    if (!prev || prev[0] !== p[0] || prev[1] !== p[1]) out.push(p)
  }
  return out
}

const walk = (ref, lines) => (ref >= 0 ? lines[ref] : lines[~ref].slice().reverse())

/** The points of a ring from its borders, without the point two borders share. */
function ringPoints(refs, lines) {
  const out = []
  for (const ref of refs) {
    const line = walk(ref, lines)
    for (const p of out.length ? line.slice(1) : line) out.push(p)
  }
  if (out.length > 1 && out[0][0] === out.at(-1)[0] && out[0][1] === out.at(-1)[1]) out.pop()
  return out
}

const isRing = (ring) => new Set(ring.map(pointKey)).size >= 3 && areaOf(ring) !== 0

// Borders of rings that would fall flat are simplified less, step by step.
const tolerances = arcs.map(() => TOLERANCE * SOURCE)
let finished = arcs.map(() => null)
for (let round = 0; round < 6; round += 1) {
  finished = arcs.map((line, i) => onGrid(simplifyArc(line, tolerances[i])))
  let flat = 0
  for (const unit of units.values()) {
    for (const piece of unit.shape) {
      for (const refs of piece) {
        if (isRing(ringPoints(refs, finished))) continue
        flat += 1
        for (const ref of refs) {
          const i = ref >= 0 ? ref : ~ref
          tolerances[i] = round < 4 ? tolerances[i] / 4 : 0
        }
      }
    }
  }
  if (!flat) break
}

// Rings still flat on the grid are too small to see: holes and extra pieces go.
let dropped = 0
for (const unit of units.values()) {
  if (!isRing(ringPoints(unit.shape[0][0], finished))) {
    throw new Error(`${unit.code} ${unit.name}: bagian terbesarnya hilang`)
  }
  unit.shape = unit.shape
    .map((piece) => [
      piece[0],
      ...piece.slice(1).filter((refs) => isRing(ringPoints(refs, finished))),
    ])
    .filter((piece) => {
      const ok = isRing(ringPoints(piece[0], finished))
      if (!ok) dropped += 1
      return ok
    })
}

// Only the borders still in use are written, numbered again in order. A border that shrank to
// one point adds nothing to its ring, as its neighbours meet at that point.
const used = new Map()
const renumber = (ref) => {
  const i = ref >= 0 ? ref : ~ref
  if (!used.has(i)) used.set(i, used.size)
  const now = used.get(i)
  return ref >= 0 ? now : ~now
}
const list = [...units.values()].sort((a, b) => (a.code < b.code ? -1 : 1))
const shapes = list.map((unit) =>
  unit.shape.map((piece) =>
    piece.map((refs) =>
      refs.filter((ref) => finished[ref >= 0 ? ref : ~ref].length > 1).map(renumber),
    ),
  ),
)
const lines = [...used.keys()].map((i) => finished[i])

// ------------------------------------------------------------------------------ writing

const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
function number(value) {
  let rest = value < 0 ? -2 * value - 1 : 2 * value
  let out = ''
  for (;;) {
    const low = rest % 32
    rest = Math.floor(rest / 32)
    out += DIGITS[rest > 0 ? low + 32 : low]
    if (rest === 0) return out
  }
}

let west = Infinity
let south = Infinity
for (const line of lines) {
  for (const [x, y] of line) {
    west = Math.min(west, x)
    south = Math.min(south, y)
  }
}
const encoded = lines.map((line) => {
  let text = ''
  let [px, py] = [west, south]
  for (const [x, y] of line) {
    text += number(x - px) + number(y - py)
    ;[px, py] = [x, y]
  }
  return text
})

const file = {
  source: 'Badan Informasi Geospasial, Batas Wilayah Administrasi Kabupaten/Kota',
  edition: EDITION,
  made: 'scripts/make-regency-map.mjs',
  grid: GRID,
  origin: [Number((west * GRID).toFixed(6)), Number((south * GRID).toFixed(6))],
  arcs: encoded,
  units: list.map((unit, i) => [unit.code, unit.name, unit.province, shapes[i]]),
}
const text = JSON.stringify(file)
writeFileSync(target, text)

const vertices = lines.reduce((sum, line) => sum + line.length, 0)
const joined = list.filter((unit) => unit.parts > 1).map((unit) => unit.code)
console.log(`${list.length} kabupaten/kota, ${leftOut} bentuk tanpa nama ditinggalkan`)
console.log(`gabungan: ${joined.join(', ') || '-'}`)
console.log(`${piecesKept} dari ${piecesIn} pulau dan bagian dipakai, ${dropped} terlalu kecil`)
console.log(`${moved} titik disatukan, ${shared} titik disalin ke batas tetangganya`)
console.log(`${lines.length} garis batas, ${vertices} titik`)
console.log(`${Buffer.byteLength(text)} byte: ${target}`)
