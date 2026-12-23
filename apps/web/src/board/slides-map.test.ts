import type { BundleWorksheet, QueryResult } from '@dashboard/shared'
import JSZip from 'jszip'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { REGENCY_FILE } from '../charts/geo'
import { MemberColors } from '../charts/palette'
import { createI18n } from '../i18n'
import { regencyFile } from '../test/regencies'
import { boardOf, DOT, place, sheets, words } from '../test/slides'
import { browserPictures, buildDeck } from './save-slides'

/**
 * A regency map on a slide is drawn as a picture, as in the PNG and PDF files. jsdom draws
 * nothing, so a stand-in canvas writes down what is drawn; the borders are made up.
 */

const DRAWING = new Set([
  'arc',
  'arcTo',
  'beginPath',
  'bezierCurveTo',
  'clearRect',
  'clip',
  'closePath',
  'ellipse',
  'fill',
  'fillRect',
  'lineTo',
  'moveTo',
  'quadraticCurveTo',
  'rect',
  'resetTransform',
  'restore',
  'rotate',
  'roundRect',
  'save',
  'scale',
  'setLineDash',
  'setTransform',
  'stroke',
  'strokeRect',
  'strokeText',
  'transform',
  'translate',
])

/** Every text written and every picture laid on any canvas. */
function recorder() {
  const texts: string[] = []
  let pictures = 0
  const contextOf = (canvas: HTMLCanvasElement) => {
    const methods: Record<string, unknown> = {
      fillText: (text: string) => {
        texts.push(text)
      },
      drawImage: () => {
        pictures += 1
      },
      measureText: (text: string) => ({ width: text.length * 6 }),
      getLineDash: () => [],
      createLinearGradient: () => ({ addColorStop: () => undefined }),
      createRadialGradient: () => ({ addColorStop: () => undefined }),
      createPattern: () => null,
    }
    return new Proxy<Record<string, unknown>>(
      { canvas },
      {
        get: (state, key) => {
          if (typeof key !== 'string') return undefined
          if (Object.hasOwn(methods, key)) return methods[key]
          if (DRAWING.has(key)) return () => undefined
          return state[key]
        },
        set: (state, key, value) => {
          if (typeof key === 'string') state[key] = value
          return true
        },
      },
    )
  }
  return { texts, pictures: () => pictures, contextOf }
}

/** Made-up vacancies by regency and city, named as data often names them. */
const result = {
  dims: [
    { field: 'kabupaten', label: 'Kabupaten/Kota', label_en: null, type: 'TEXT', grain: null },
  ],
  has_series: false,
  measures: [
    {
      label: 'Lowongan',
      label_en: null,
      agg: 'SUM',
      field: '12',
      calc: null,
      format: {},
      additive: true,
    },
  ],
  rows: [
    { d: ['KAB. BANDUNG'], m: [100] },
    { d: ['Kota Bandung'], m: [300] },
    { d: ['Kabupaten Sleman'], m: [40] },
    { d: ['Kota Yogyakarta'], m: [70] },
  ],
  totals: [510],
  members: 4,
  masked: 0,
  truncated: false,
  source_rows: 4,
  stamp: { as_of: '2026-11-30', refreshed_at: '2026-12-01T02:00:00.000Z' },
} satisfies QueryResult

const sheet: BundleWorksheet = {
  ...(sheets['23'] as BundleWorksheet),
  id: '30',
  title: 'Lowongan per Kabupaten/Kota',
}

let record = recorder()
let asked: string[] = []

beforeEach(() => {
  record = recorder()
  asked = []
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
    this: HTMLCanvasElement,
  ) {
    return record.contextOf(this)
  } as unknown as HTMLCanvasElement['getContext'])
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(`data:${DOT}`)
  // Only the made-up regency file is there; every other file is missing.
  vi.stubGlobal('fetch', (path: string) => {
    const file = path.replace(import.meta.env.BASE_URL, '')
    asked.push(file)
    const body = file === REGENCY_FILE ? regencyFile : null
    return Promise.resolve({
      ok: body !== null,
      status: body === null ? 404 : 200,
      headers: { get: () => 'application/json' },
      json: () => Promise.resolve(body),
    })
  })
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('a regency map on a slide', () => {
  it('waits for the regency borders its answer asks for, then draws them', async () => {
    const t = createI18n('id').t
    const item = place('WORKSHEET', 'peta-kabupaten', 0, '30')
    const browser = browserPictures({
      locale: 'id',
      words,
      t,
      palette: 'PASKER',
      colors: new MemberColors(),
      fieldName: (id) => id,
    })
    const bytes = await buildDeck(
      {
        board: boardOf(false),
        pages: [
          {
            page: { key: 'ringkasan', title: 'Ringkasan', title_en: null, items: [item] },
            answers: new Map([
              ['peta-kabupaten', { title: sheet.title, subtitle: null, worksheet: sheet, result }],
            ]),
          },
        ],
        locale: 'id',
        words,
        t,
        cover: false,
      },
      { chart: browser.chart, plate: () => Promise.resolve(null) },
    )

    // The style leaves the level to the names, and the names are regencies and cities.
    expect(asked).toContain(REGENCY_FILE)
    const drawn = record.texts.join(' ')
    expect(drawn).not.toContain(t('chart.map.failed'))
    expect(drawn).toContain('Badan Informasi Geospasial')
    expect(record.pictures()).toBeGreaterThan(0)

    const zip = await JSZip.loadAsync(bytes)
    const slide = (await zip.file('ppt/slides/slide1.xml')?.async('string')) ?? ''
    expect(slide).toMatch(/<p:pic>[\s\S]*?descr="Lowongan per Kabupaten\/Kota"/)
    expect(Object.keys(zip.files).filter((name) => /^ppt\/media\/.+/.test(name))).toHaveLength(1)
  })
})
