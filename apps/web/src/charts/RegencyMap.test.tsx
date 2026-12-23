import type { Locale, QueryResult } from '@dashboard/shared'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createI18n } from '../i18n'
import { regencyFile } from '../test/regencies'
import { onALaptop } from '../test/sized'
import { ChartView } from './ChartView'
import type * as Geo from './geo'
import { joinRegencies } from './geo'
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
  const instance = {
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
    getOption: () => ({ series: [{ center: [110.3, -6.5] }] }),
  }
  return {
    handlers,
    options,
    actions,
    zr,
    pixelOf,
    instance,
    load: vi.fn(),
    now: vi.fn(),
    provinces: vi.fn(),
    registered: [] as string[],
  }
})

vi.mock('./echarts', () => ({
  echarts: {
    init: () => fake.instance,
    registerMap: (name: string) => fake.registered.push(name),
    zrUtil: { setAsPrimitive: () => undefined },
  },
}))
vi.mock('./geo', async (importOriginal) => ({
  ...(await importOriginal<typeof Geo>()),
  loadRegencyShapes: fake.load,
  regencyShapesNow: fake.now,
  loadMapShapes: fake.provinces,
  mapShapesNow: () => null,
}))

onALaptop()

const shapes = joinRegencies(regencyFile, null)

const words: ChartWords = {
  none: 'Tanpa Keterangan',
  other: 'Lainnya',
  hidden: 'Tidak Ditampilkan',
  yes: 'Ya',
  no: 'Tidak',
  rows: 'Jumlah Baris',
  total: 'Total',
}

/** Made-up vacancies in two units of one province, so the map opens around it. */
const answer = {
  dims: [
    { field: 'kabupaten', label: 'Kabupaten/Kota', label_en: null, type: 'TEXT', grain: null },
  ],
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
    { d: ['Kab. Sleman'], m: [100] },
    { d: ['Kota Yogyakarta'], m: [300] },
  ],
  totals: [],
  members: 2,
  masked: 0,
  truncated: false,
  source_rows: 2,
  stamp: { as_of: null, refreshed_at: null },
} as unknown as QueryResult

/** Figures in both provinces: the map opens on all of its land. */
const spread = {
  ...answer,
  rows: [...answer.rows, { d: ['Kota Bandung'], m: [200] }],
  members: 3,
} as unknown as QueryResult

function show({ locale = 'id' as Locale, onPick = vi.fn(), result = answer } = {}) {
  const page = (selected: ReadonlySet<string | null> | null) => (
    <I18nextProvider i18n={createI18n(locale)}>
      <RegionMap
        result={result}
        shape={shapeOf(result, locale, words, { fillTime: false })}
        palette="PASKER"
        theme={chartTheme(null, { size: 12, motion: false })}
        locale={locale}
        words={words}
        width={1200}
        height={400}
        label="Peta Lowongan Kerja. Peta Kabupaten/Kota."
        onPick={onPick}
        selected={selected}
        level="REGENCY"
      />
    </I18nextProvider>
  )
  const view = render(page(null))
  return { onPick, choose: (selected: ReadonlySet<string | null>) => view.rerender(page(selected)) }
}

/** What the drawing surface of ECharts hears: a press, a move, a release. */
function drag(button = 0) {
  const move = { preventDefault: vi.fn() }
  const send = (name: string, event: object) => fake.zr.handlers.get(name)?.(event)
  send('mousedown', { offsetX: 100, offsetY: 100, event: { button } })
  send('mousemove', { offsetX: 130, offsetY: 110, event: move })
  const during = fake.zr.cursor
  send('mouseup', { offsetX: 130, offsetY: 110, event: {} })
  return { move, during }
}

const lastSeries = () =>
  (
    fake.options.at(-1) as {
      series: {
        map: string
        zoom: number
        roam: boolean | string
        center?: number[]
        boundingCoords: number[][]
      }[]
    }
  ).series[0]

/** The credit line as one text, although the name of the maker in it is a link. */
const credit = (text: string) =>
  screen.getByText((_, node) => node?.tagName === 'P' && node.textContent === text)

beforeEach(() => {
  fake.options.length = 0
  fake.actions.length = 0
  fake.handlers.clear()
  fake.zr.handlers.clear()
  fake.zr.cursor = ''
  fake.load.mockReset()
  fake.now.mockReset()
  fake.provinces.mockReset()
})

describe('the regency map on a page', () => {
  it('loads the regency borders, never the province ones', async () => {
    fake.now.mockReturnValue(null)
    fake.load.mockResolvedValue(shapes)
    show()
    expect(screen.getByRole('status')).toHaveTextContent('Memuat peta…')
    expect(await screen.findByRole('img', { name: /Peta Lowongan Kerja/ })).toBeInTheDocument()
    // The drawing follows the first paint of the box.
    await waitFor(() => expect(lastSeries()?.map).toBe('dashboard-kabupaten-kota'))
    expect(fake.registered).toContain('dashboard-kabupaten-kota')
    expect(fake.load).toHaveBeenCalledTimes(1)
    expect(fake.provinces).not.toHaveBeenCalled()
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

  it('names Badan Informasi Geospasial under the map, with a link, and says the borders are indicative', () => {
    fake.now.mockReturnValue(shapes)
    show()
    expect(
      credit(
        'Batas kabupaten/kota: Badan Informasi Geospasial, Juni 2026, disederhanakan. Batas indikatif, bukan rujukan hukum.',
      ),
    ).toBeInTheDocument()
    const link = screen.getByRole('link', { name: 'Badan Informasi Geospasial' })
    expect(link).toHaveAttribute('href', 'https://tanahair.indonesia.go.id/')
    expect(link).toHaveAttribute('target', '_blank')
    expect(screen.queryByRole('link', { name: 'CC BY 4.0' })).not.toBeInTheDocument()
    expect(screen.getByText('< 300')).toBeInTheDocument()
    expect(screen.getByText('≥ 300')).toBeInTheDocument()
    expect(screen.getByText('Tidak Ada Data')).toBeInTheDocument()
  })

  it('writes them in English too', () => {
    fake.now.mockReturnValue(shapes)
    show({ locale: 'en' })
    expect(
      credit(
        'Regency and city borders: Badan Informasi Geospasial, June 2026, simplified. Indicative borders, not a legal reference.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Badan Informasi Geospasial' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Back to the Starting View' })).toBeInTheDocument()
  })

  it('opens around the province with figures, and its button goes back there', () => {
    fake.now.mockReturnValue(shapes)
    show()
    const around = shapes.provinceBounds.get('34')
    expect(lastSeries()?.boundingCoords).toEqual([
      [around?.west, around?.north],
      [around?.east, around?.south],
    ])
    const back = screen.getByRole('button', { name: 'Kembali ke Tampilan Awal' })
    expect(screen.queryByRole('button', { name: 'Tampilkan Seluruh Indonesia' })).toBeNull()
    expect(back).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Perbesar Peta' }))
    expect(fake.actions.at(-1)).toMatchObject({ type: 'geoRoam', seriesId: 'map', zoom: 2 })
    fireEvent.click(back)
    // The middle of that province goes back to the middle of the box.
    expect(fake.actions.at(-1)).toMatchObject({ zoom: 0.5 })
    expect(fake.pixelOf).toHaveBeenLastCalledWith({ seriesId: 'map' }, [
      ((around?.west ?? 0) + (around?.east ?? 0)) / 2,
      ((around?.south ?? 0) + (around?.north ?? 0)) / 2,
    ])
    expect(back).toBeDisabled()
  })

  it('zooms in doubles up to its limit, moving what is drawn instead of drawing it again', () => {
    fake.now.mockReturnValue(shapes)
    show({ result: spread })
    const zoomIn = screen.getByRole('button', { name: 'Perbesar Peta' })
    const zoomOut = screen.getByRole('button', { name: 'Perkecil Peta' })
    // Figures all over the map: the button shows all of it again.
    const whole = screen.getByRole('button', { name: 'Tampilkan Seluruh Indonesia' })
    expect(lastSeries()).toMatchObject({ zoom: 1, roam: false })
    expect(zoomOut).toBeDisabled()
    const drawings = fake.options.length

    fireEvent.click(zoomIn)
    fireEvent.click(zoomIn)
    expect(fake.actions.map((action) => action.zoom)).toEqual([2, 2])
    // About 175 pixels per degree on this box: four times is already close enough.
    expect(zoomIn).toBeDisabled()

    fireEvent.click(zoomOut)
    expect(fake.actions.at(-1)).toMatchObject({ zoom: 0.5, dx: 0, dy: 0 })
    fireEvent.click(whole)
    expect(fake.actions.at(-1)).toMatchObject({ zoom: 0.5 })
    expect(whole).toBeDisabled()
    expect(fake.options).toHaveLength(drawings)
  })

  it('moves under a drag only once zoomed in, so a finger can still scroll the page past it', () => {
    fake.now.mockReturnValue(shapes)
    show({ result: spread })
    const still = drag()
    expect(still.move.preventDefault).not.toHaveBeenCalled()
    expect(fake.actions).toHaveLength(0)

    fireEvent.click(screen.getByRole('button', { name: 'Perbesar Peta' }))
    const moved = drag()
    expect(moved.move.preventDefault).toHaveBeenCalled()
    expect(fake.actions.at(-1)).toEqual({
      type: 'geoRoam',
      componentType: 'series',
      seriesId: 'map',
      dx: 30,
      dy: 10,
    })
    // The closed hand while dragging, the open one on the sea after it.
    expect(moved.during).toBe('grabbing')
    expect(fake.zr.cursor).toBe('grab')
    // Only the main button moves it.
    drag(2)
    expect(fake.actions).toHaveLength(2)
  })

  it('keeps the zoom and the place a drag left when it draws again', () => {
    fake.now.mockReturnValue(shapes)
    const { choose } = show({ result: spread })
    fireEvent.click(screen.getByRole('button', { name: 'Perbesar Peta' }))
    fireEvent.click(screen.getByRole('button', { name: 'Perbesar Peta' }))
    const drawings = fake.options.length
    // A chosen unit draws the map again; ECharts knows where the reader left it.
    choose(new Set(['Kota Bandung']))
    expect(fake.options.length).toBeGreaterThan(drawings)
    expect(lastSeries()).toMatchObject({ zoom: 4, center: [110.3, -6.5], roam: false })
  })

  it('chooses the unit that is clicked, as a filter, by the name the data wrote', () => {
    fake.now.mockReturnValue(shapes)
    const { onPick } = show()
    // 0 and 1 are the regencies of Bandung, without figures; 2 is Sleman.
    act(() => fake.handlers.get('click')?.({ dataIndex: 2 }))
    expect(onPick).toHaveBeenCalledWith(
      { key: 'Kab. Sleman', other: false, label: 'Kabupaten Sleman' },
      answer.dims[0],
    )
    act(() => fake.handlers.get('click')?.({ dataIndex: 0 }))
    expect(onPick).toHaveBeenCalledTimes(1)
  })
})

describe('a regency map in a chart card', () => {
  const card = (result: QueryResult, locale: Locale = 'id', asTable = false) =>
    render(
      <I18nextProvider i18n={createI18n(locale)}>
        <ChartView
          type="MAP"
          result={result}
          query={{ measures: [] }}
          style={{}}
          palette="PASKER"
          title="Peta Lowongan"
          asTable={asTable}
        />
      </I18nextProvider>,
    )
  const odd = {
    ...answer,
    rows: [...answer.rows, { d: ['Kota Antah Berantah'], m: [5] }],
    members: 3,
  } as unknown as QueryResult

  it('is a regency map by its names, and says which names it does not know', async () => {
    fake.now.mockReturnValue(shapes)
    card(odd)
    expect(
      await screen.findByRole('img', { name: /^Peta Lowongan\. Peta Kabupaten\/Kota\./ }),
    ).toBeInTheDocument()
    expect(
      screen.getByText('1 nama tidak dikenali sebagai kabupaten/kota: Kota Antah Berantah.'),
    ).toBeInTheDocument()
    expect(screen.queryByText(/tidak dikenali sebagai provinsi/)).toBeNull()
    expect(fake.provinces).not.toHaveBeenCalled()
  })

  it('says it in English too', async () => {
    fake.now.mockReturnValue(shapes)
    card(odd, 'en')
    expect(
      await screen.findByRole('img', { name: /^Peta Lowongan\. Regency and City Map\./ }),
    ).toBeInTheDocument()
    expect(
      screen.getByText('1 name is not a known regency or city: Kota Antah Berantah.'),
    ).toBeInTheDocument()
  })

  it('colours the rows of its table once the list of units is there', () => {
    const swatches = () => document.querySelectorAll('span.rounded-sm[aria-hidden="true"]').length
    fake.now.mockReturnValue(null)
    fake.load.mockReturnValue(new Promise(() => undefined))
    const { unmount } = card(answer, 'id', true)
    expect(screen.getAllByText('Kab. Sleman').length).toBeGreaterThan(0)
    // Without the list, no colours rather than wrong ones.
    expect(swatches()).toBe(0)
    unmount()
    fake.now.mockReturnValue(shapes)
    card(answer, 'id', true)
    // Both rows have a figure, so both have the colour of their class.
    expect(swatches()).toBeGreaterThan(0)
    expect(swatches() % 2).toBe(0)
  })
})
