import { PROVINCES, regencyFinder, regencyKind, regencyName } from '@dashboard/shared'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { regencyFile, writeLine, writeNumber } from '../test/regencies'
import { boundsOf, REGENCY_FILE, type GeoFeature } from './geo'
import { readNumbers, readRegencyFile } from './regency-file'

const text = readFileSync(resolve(process.cwd(), 'public', REGENCY_FILE), 'utf8')
const json = JSON.parse(text) as { source: string; edition: string; made: string }
const { regencies, features } = readRegencyFile(json)
const find = regencyFinder(regencies)

const ringsOf = (feature: GeoFeature) =>
  feature.geometry.type === 'MultiPolygon'
    ? feature.geometry.coordinates.flat()
    : feature.geometry.coordinates

describe('the regency and city borders that come with the site', () => {
  it('say where they are from', () => {
    expect(json.source).toBe(
      'Badan Informasi Geospasial, Batas Wilayah Administrasi Kabupaten/Kota',
    )
    expect(json.edition).toBe('Juni 2026')
    expect(json.made).toBe('scripts/make-regency-map.mjs')
  })

  it('stay under 1 MB, so a regency map loads quickly on a phone', () => {
    expect(new TextEncoder().encode(text).length).toBeLessThan(1_000_000)
  })

  it('hold all 514: 416 regencies and 98 cities, each once, in the 38 provinces', () => {
    expect(regencies).toHaveLength(514)
    expect(new Set(regencies.map((regency) => regency.code)).size).toBe(514)
    const cities = regencies.filter((regency) => regencyKind(regency) === 'CITY')
    expect(cities).toHaveLength(98)
    const provinces = new Set(regencies.map((regency) => regency.province))
    expect([...provinces].sort()).toEqual(PROVINCES.map((province) => province.code).sort())
  })

  it('give every unit its Kemendagri code, its name and its province', () => {
    for (const regency of regencies) {
      expect(regency.code).toMatch(/^\d{2}\.\d{2}$/)
      expect(regency.code.startsWith(`${regency.province}.`)).toBe(true)
      expect(regency.name.trim()).toBe(regency.name)
      expect(regency.name.length).toBeGreaterThan(2)
    }
    expect(features.map((feature) => feature.properties.name)).toEqual(
      regencies.map((regency) => regency.code),
    )
  })

  it('join the pieces that the source gives apart', () => {
    // Southeast Sulawesi: these units come in several parts in the source, one unit each here.
    for (const code of ['74.02', '74.03', '74.04', '74.05', '74.07', '74.13']) {
      const at = regencies.findIndex((regency) => regency.code === code)
      expect(at).toBeGreaterThanOrEqual(0)
      expect(features.filter((feature) => feature.properties.name === code)).toHaveLength(1)
      expect(features[at]?.geometry.type).toBe('MultiPolygon')
    }
  })

  it('close every ring, and cover Indonesia from Sabang to Merauke', () => {
    for (const feature of features) {
      for (const ring of ringsOf(feature)) {
        expect(ring.length).toBeGreaterThanOrEqual(4)
        expect(ring[0]).toEqual(ring.at(-1))
      }
    }
    const bounds = boundsOf(features)
    expect(bounds.west).toBeGreaterThan(94)
    expect(bounds.west).toBeLessThan(96)
    expect(bounds.east).toBeGreaterThan(140)
    expect(bounds.east).toBeLessThan(142)
    expect(bounds.south).toBeLessThan(-10)
    expect(bounds.north).toBeGreaterThan(5)
  })

  it('find every unit by its own name, its full name and its code', () => {
    for (const regency of regencies) {
      expect(find(regency.name)?.code).toBe(regency.code)
      expect(find(regencyName(regency))?.code).toBe(regency.code)
      expect(find(regencyName(regency).toUpperCase())?.code).toBe(regency.code)
      expect(find(regency.code)?.code).toBe(regency.code)
      expect(find(regency.code.replace('.', ''))?.code).toBe(regency.code)
    }
  })

  it('take a bare name as the regency, and "Kota" as the city, wherever both exist', () => {
    const pairs = regencies.filter(
      (city) =>
        regencyKind(city) === 'CITY' &&
        regencies.some((other) => other.name === city.name.replace(/^Kota /, '')),
    )
    // Bogor, Bandung, Malang, Kediri and more: each name is both a regency and a city.
    expect(pairs.length).toBeGreaterThan(20)
    for (const city of pairs) {
      const bare = city.name.replace(/^Kota /, '')
      const regency = regencies.find((other) => other.name === bare)
      expect(find(bare)?.code).toBe(regency?.code)
      expect(find(`Kab. ${bare}`)?.code).toBe(regency?.code)
      expect(find(`Kabupaten ${bare}`)?.code).toBe(regency?.code)
      expect(find(`Kota ${bare}`)?.code).toBe(city.code)
      expect(find(`KOTA ${bare.toUpperCase()}`)?.code).toBe(city.code)
    }
  })

  it('know the cities of Jakarta and Kepulauan Seribu however they are written', () => {
    expect(find('Kota Adm. Jakarta Selatan')?.code).toBe('31.74')
    expect(find('Kota Administrasi Jakarta Selatan')?.code).toBe('31.74')
    expect(find('Jakarta Selatan')?.code).toBe('31.74')
    expect(find('Kab. Adm. Kepulauan Seribu')?.code).toBe('31.01')
    expect(find('Kabupaten Kepulauan Seribu')?.code).toBe('31.01')
    expect(find('Kepulauan Seribu')?.code).toBe('31.01')
  })
})

describe('reading a regency file', () => {
  it('reads the numbers as the script writes them', () => {
    const numbers = [0, -1, 1, 15, -16, 16, 31, -32, 1000, -1000, 123_456]
    expect(readNumbers(numbers.map(writeNumber).join(''))).toEqual(numbers)
    expect(readNumbers('')).toEqual([])
  })

  it('walks shared borders forwards and backwards, and closes the rings', () => {
    const read = readRegencyFile(regencyFile)
    expect(read.regencies).toEqual([
      { code: '32.04', name: 'Bandung', province: '32' },
      { code: '32.73', name: 'Kota Bandung', province: '32' },
      { code: '34.04', name: 'Sleman', province: '34' },
      { code: '34.71', name: 'Kota Yogyakarta', province: '34' },
    ])
    const steps = (feature: GeoFeature | undefined) =>
      feature?.geometry.type === 'MultiPolygon'
        ? feature.geometry.coordinates.map((piece) =>
            piece.map((ring) =>
              ring.map(([x, y]) => [Math.round((x - 106) * 10), Math.round((y + 8) * 10)]),
            ),
          )
        : null
    expect(steps(read.features[0])).toEqual([
      [
        [
          [2, 2],
          [0, 2],
          [0, 0],
          [2, 0],
          [2, 2],
        ],
      ],
    ])
    // Kota Bandung walks the border with Bandung the other way round.
    expect(steps(read.features[1])).toEqual([
      [
        [
          [2, 0],
          [4, 0],
          [4, 2],
          [2, 2],
          [2, 0],
        ],
      ],
    ])
    // Sleman has two pieces: the land and an island.
    expect(steps(read.features[2])).toHaveLength(2)
  })

  it('refuses a file that is not one', () => {
    const broken = (change: Record<string, unknown>) => ({ ...regencyFile, ...change })
    const square = writeLine([
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
    ])
    for (const json of [
      null,
      'text',
      [],
      broken({ grid: 0 }),
      broken({ origin: [106] }),
      broken({ arcs: [1] }),
      broken({ units: [] }),
      // A digit that is none, a number left open, a point without its second half.
      broken({ arcs: ['!!'], units: [['32.04', 'Bandung', '32', [[[0]]]]] }),
      broken({ arcs: ['g'], units: [['32.04', 'Bandung', '32', [[[0]]]]] }),
      broken({ arcs: ['AAA'], units: [['32.04', 'Bandung', '32', [[[0]]]]] }),
      // A border that is not there, and a ring of three points.
      broken({ arcs: [square], units: [['32.04', 'Bandung', '32', [[[1]]]]] }),
      broken({
        arcs: [
          writeLine([
            [0, 0],
            [1, 0],
            [0, 0],
          ]),
        ],
        units: [['32.04', 'Bandung', '32', [[[0]]]]],
      }),
      // A code twice, a code of another province, no name, no shape.
      broken({
        arcs: [square],
        units: [
          ['32.04', 'Bandung', '32', [[[0]]]],
          ['32.04', 'Bandung', '32', [[[0]]]],
        ],
      }),
      broken({ arcs: [square], units: [['32.04', 'Bandung', '33', [[[0]]]]] }),
      broken({ arcs: [square], units: [['3204', 'Bandung', '32', [[[0]]]]] }),
      broken({ arcs: [square], units: [['32.04', ' ', '32', [[[0]]]]] }),
      broken({ arcs: [square], units: [['32.04', 'Bandung', '32', []]] }),
    ]) {
      expect(() => readRegencyFile(json)).toThrow('MAP_FILE')
    }
  })
})
