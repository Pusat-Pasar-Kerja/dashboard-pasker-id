import type { Locale, QueryResult } from '@dashboard/shared'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createI18n } from '../i18n'
import { onALaptop } from '../test/sized'
import type * as Geo from './geo'
import { joinShapes, type MapShapes } from './geo'
import RegionMap from './RegionMap'
import { shapeOf, type ChartWords } from './shape'
import { chartTheme } from './theme'

/** The drawing itself is ECharts' work; here it only has to receive the right settings. */
const fake = vi.hoisted(() => {
  const handlers = new Map<string, (params: unknown) => void>()
  const options: unknown[] = []
  const actions: Record<string, unknown>[] = []
  const zr = { handlers: new Map<string, (event: unknown) => void>(), cursor: '' }
  const pixelOf = vi.fn(() => [700, 300])
  // The box ECharts draws its picture in; a glide moves the box.
  const holder = document.createElement('div')
  const box = holder.appendChild(document.createElement('div'))
  box.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'svg'))
  const instance = {
    getDom: () => holder,
    on: (name: string, handler: (params: unknown) => void) => handlers.set(name, handler),
    off: (name: string) => handlers.delete(name),
    setOption: (option: unknown) => options.push(option),
    dispatchAction: (payload: Record<string, unknown>) => actions.push(payload),
    convertToPixel: pixelOf,
    getZr: () => ({
      on: (name: string, handler: (event: unknown) => void) => zr.handlers.set(name, handler),
      setCursorStyle: (cursor: string) => {
        zr.cursor = cursor
      },
    }),
    resize: () => undefined,
    dispose: () => undefined,
    isDisposed: () => false,
    getOption: () => ({ series: [{ center: [110, -7] }] }),
  }
  return {
    handlers,
    options,
    actions,
    zr,
    pixelOf,
    box,
    instance,
    load: vi.fn(),
    now: vi.fn(),
  }
})

vi.mock('./echarts', () => ({
  echarts: {
    init: () => fake.instance,
    registerMap: () => undefined,
    zrUtil: { setAsPrimitive: () => undefined },
  },
}))
vi.mock('./geo', async (importOriginal) => ({
  ...(await importOriginal<typeof Geo>()),
  loadMapShapes: fake.load,
  mapShapesNow: fake.now,
}))

onALaptop()

const square = (x: number, y: number) => [
  [
    [x, y],
    [x + 1, y],
    [x + 1, y + 1],
    [x, y + 1],
    [x, y],
  ],
]
const provinceFeatures = [
  {
    type: 'Feature',
    properties: { name: 'Jawa Barat' },
    geometry: { type: 'Polygon', coordinates: square(106, -7) },
  },
  {
    type: 'Feature',
    properties: { name: 'DI Yogyakarta' },
    geometry: { type: 'Polygon', coordinates: square(110, -8) },
  },
]
const shapes: MapShapes = joinShapes(
  { type: 'FeatureCollection', features: provinceFeatures },
  null,
)

const words: ChartWords = {
  none: 'Tanpa Keterangan',
  other: 'Lainnya',
  hidden: 'Tidak Ditampilkan',
  yes: 'Ya',
  no: 'Tidak',
  rows: 'Jumlah Baris',
  total: 'Total',
}

/** Made-up figures for two provinces. */
const answer = {
  dims: [{ field: 'provinsi', label: 'Provinsi', label_en: null, type: 'TEXT', grain: null }],
  has_series: false,
  measures: [
    {
      label: 'Lowongan',
      label_en: null,
      agg: 'SUM',
      field: null,
      calc: null,
      format: {},
      additive: true,
    },
  ],
  rows: [
    { d: ['Jawa Barat'], m: [100] },
    { d: ['DI Yogyakarta'], m: [300] },
  ],
  totals: [],
  members: 2,
  masked: 0,
  truncated: false,
  source_rows: 2,
  stamp: { as_of: null, refreshed_at: null },
} as unknown as QueryResult

function show({ locale = 'id' as Locale, onPick = vi.fn(), motion = false } = {}) {
  render(
    <I18nextProvider i18n={createI18n(locale)}>
      <RegionMap
        result={answer}
        shape={shapeOf(answer, locale, words, { fillTime: false })}
        palette="PASKER"
        theme={chartTheme(null, { size: 12, motion })}
        locale={locale}
        words={words}
        width={1200}
        height={400}
        label="Peta Lowongan Kerja. Peta Provinsi."
        onPick={onPick}
        selected={null}
      />
    </I18nextProvider>,
  )
  return { onPick }
}

const lastSeries = () =>
  (fake.options.at(-1) as { series: { zoom: number; roam: boolean | string; center?: number[] }[] })
    .series[0]

beforeEach(() => {
  fake.options.length = 0
  fake.actions.length = 0
  fake.handlers.clear()
  fake.zr.handlers.clear()
  fake.load.mockReset()
  fake.now.mockReset()
  fake.box.removeAttribute('style')
})

describe('the province map on a page', () => {
  it('shows the sea while the borders load', () => {
    fake.now.mockReturnValue(null)
    fake.load.mockReturnValue(new Promise(() => undefined))
    show()
    expect(screen.getByRole('status')).toHaveTextContent('Memuat peta…')
  })

  it('says so when the borders cannot be loaded, and tries again', async () => {
    fake.now.mockReturnValue(null)
    fake.load.mockRejectedValueOnce(new Error('MAP_FILE')).mockResolvedValueOnce(shapes)
    show()
    expect(await screen.findByRole('alert')).toHaveTextContent('Peta belum bisa dimuat.')
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Coba Lagi' }))
    })
    expect(fake.load).toHaveBeenCalledTimes(2)
    expect(await screen.findByRole('img', { name: /Peta Lowongan Kerja/ })).toBeInTheDocument()
  })

  /** The credit line as one text, although the name of the licence in it is a link. */
  const credit = (text: string) =>
    screen.getByText((_, node) => node?.tagName === 'P' && node.textContent === text)

  it('writes the source of the borders and the key of the colours under the map', () => {
    fake.now.mockReturnValue(shapes)
    show()
    expect(
      credit(
        'Batas provinsi: denyherianto, Indonesia GeoJSON & TopoJSON Maps (38 Provinces), CC BY 4.0, disederhanakan.',
      ),
    ).toBeInTheDocument()
    // The licence asks for a link to its text.
    expect(screen.getByRole('link', { name: 'CC BY 4.0' })).toHaveAttribute(
      'href',
      'https://creativecommons.org/licenses/by/4.0/',
    )
    expect(screen.getByText('< 300')).toBeInTheDocument()
    expect(screen.getByText('≥ 300')).toBeInTheDocument()
    expect(screen.getByText('Tidak Ada Data')).toBeInTheDocument()
  })

  it('names the source of the neighbouring countries once they are drawn', () => {
    const withNeighbours = joinShapes(
      { type: 'FeatureCollection', features: provinceFeatures },
      {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: { name: 'Malaysia' },
            geometry: { type: 'Polygon', coordinates: square(102, 3) },
          },
        ],
      },
    )
    fake.now.mockReturnValue(withNeighbours)
    show()
    expect(
      credit(
        'Batas provinsi: denyherianto, Indonesia GeoJSON & TopoJSON Maps (38 Provinces), CC BY 4.0, disederhanakan. Negara tetangga: Natural Earth.',
      ),
    ).toBeInTheDocument()
  })

  it('writes them in English too', () => {
    fake.now.mockReturnValue(shapes)
    show({ locale: 'en' })
    expect(
      credit(
        'Province borders: denyherianto, Indonesia GeoJSON & TopoJSON Maps (38 Provinces), CC BY 4.0, simplified.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Zoom In' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Show All of Indonesia' })).toBeInTheDocument()
  })

  it('zooms with its buttons by moving what is drawn, without drawing it again', () => {
    fake.now.mockReturnValue(shapes)
    show()
    const zoomIn = screen.getByRole('button', { name: 'Perbesar Peta' })
    const zoomOut = screen.getByRole('button', { name: 'Perkecil Peta' })
    const whole = screen.getByRole('button', { name: 'Tampilkan Seluruh Indonesia' })
    expect(screen.getByRole('group', { name: 'Perbesaran Peta' })).toBeInTheDocument()
    expect(lastSeries()).toMatchObject({ zoom: 1, roam: false })
    expect(zoomOut).toBeDisabled()
    expect(whole).toBeDisabled()
    const drawings = fake.options.length

    fireEvent.click(zoomIn)
    const first = fake.actions.at(-1)
    expect(first).toMatchObject({
      type: 'geoRoam',
      componentType: 'series',
      seriesId: 'map',
      dx: 0,
      dy: 0,
    })
    expect(first?.zoom).toBeCloseTo(1.6)
    fireEvent.click(zoomIn)
    expect(fake.actions.at(-1)?.zoom).toBeCloseTo(2.56 / 1.6)
    expect(zoomOut).toBeEnabled()

    // Back to the whole country, wherever a drag left the map: its middle in the middle.
    fireEvent.click(whole)
    const back = fake.actions.at(-1) ?? {}
    expect(back.zoom).toBeCloseTo(1 / 2.56)
    const { west, south, east, north } = shapes.bounds
    expect(fake.pixelOf).toHaveBeenLastCalledWith({ seriesId: 'map' }, [
      (west + east) / 2,
      (south + north) / 2,
    ])
    expect(back.dx).toBe(Number(back.originX) - 700)
    expect(back.dy).toBe(Number(back.originY) - 300)
    expect(whole).toBeDisabled()
    expect(fake.options).toHaveLength(drawings)
    // "Kurangi Gerakan" is on here: the map stands at once where each press takes it.
    expect(fake.box.style.transform).toBe('')
  })

  it('glides to each new zoom while motion is on', () => {
    fake.now.mockReturnValue(shapes)
    show({ motion: true })
    fireEvent.click(screen.getByRole('button', { name: 'Perbesar Peta' }))
    expect(fake.actions.at(-1)?.zoom).toBeCloseTo(1.6)
    // The new drawing first stands where the old one was: 1.6 times smaller.
    expect(fake.box.style.transform).toBe('translate(0px, 0px) scale(0.625)')
    fireEvent.click(screen.getByRole('button', { name: 'Tampilkan Seluruh Indonesia' }))
    const back = fake.actions.at(-1) ?? {}
    // On its way home from there: as large as the first glide had it, moved back by the shift.
    expect(fake.box.style.transform).toBe(
      `translate(${-0.625 * Number(back.dx)}px, ${-0.625 * Number(back.dy)}px) scale(1)`,
    )
  })

  it('chooses the province that is clicked, as a filter', () => {
    fake.now.mockReturnValue(shapes)
    const { onPick } = show()
    act(() => fake.handlers.get('click')?.({ dataIndex: 1 }))
    expect(onPick).toHaveBeenCalledWith(
      { key: 'DI Yogyakarta', other: false, label: 'DI Yogyakarta' },
      answer.dims[0],
    )
  })
})
