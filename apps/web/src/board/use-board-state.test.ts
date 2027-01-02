import type { BundleWorksheet, CanvasItem, DashboardBundle } from '@dashboard/shared'
import { EMPTY_STATE } from '@dashboard/shared'
import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useBoardState } from './use-board-state'

const item = (
  key: string,
  type: CanvasItem['type'],
  config: Partial<CanvasItem['config']>,
  worksheet_id: string | null = null,
): CanvasItem => ({
  type,
  worksheet_id,
  file_id: null,
  config: { key, ...config },
  layout: { lg: { x: 0, y: 0, w: 6, h: 6 } },
})

const worksheet = (id: string, field: string): BundleWorksheet => ({
  id,
  dataset_id: '1',
  title: `Grafik ${id}`,
  title_en: null,
  subtitle: null,
  subtitle_en: null,
  note: null,
  note_en: null,
  chart_type: 'BAR',
  query: { dims: [{ field }], measures: [{ field: null, agg: 'COUNT' }], filters: [] },
  style: {},
})

const field = (id: string, key: string) => ({
  id,
  dataset_id: '1',
  key,
  label: key,
  label_en: null,
  type: 'TEXT' as const,
  role: 'DIMENSION' as const,
  aggregation: 'NONE' as const,
  format: {},
  description: null,
  description_en: null,
})

/** Vacancies per province (with a filter at the top) and per sector (without one). */
const bundle: DashboardBundle = {
  kind: 'DASHBOARD',
  title: 'Contoh',
  title_en: null,
  description: null,
  description_en: null,
  banner_file_id: null,
  theme: {},
  interaction: {},
  pages: [
    {
      key: 'satu',
      title: 'Satu',
      title_en: null,
      items: [
        item('provinsi', 'FILTER', { targets: [{ dataset: '1', field: '11' }], multiple: true }),
        item('per-provinsi', 'WORKSHEET', {}, '7'),
        item('per-sektor', 'WORKSHEET', {}, '8'),
      ],
    },
  ],
  worksheets: { '7': worksheet('7', '11'), '8': worksheet('8', '12') },
  datasets: {
    '1': {
      id: '1',
      name: 'Lowongan',
      name_en: null,
      source_label: 'Contoh',
      source_label_en: null,
      classification: 'TERBUKA',
      fields: { '11': field('11', 'provinsi'), '12': field('12', 'sektor') },
    },
  },
}

const board = () => renderHook(() => useBoardState(bundle, EMPTY_STATE))

describe('a click and the filter at the top', () => {
  it('shows the clicked member in the filter of that column', () => {
    const { result } = board()
    act(() => result.current.controls.pick('per-provinsi', '11', null, 'DKI JAKARTA'))
    expect(result.current.state.filters).toEqual({ provinsi: { values: ['DKI JAKARTA'] } })
    expect(result.current.state.clicks).toEqual({
      'per-provinsi': { field: '11', values: ['DKI JAKARTA'] },
    })
  })

  it('lets another choice at the top replace the click', () => {
    const { result } = board()
    act(() => result.current.controls.pick('per-provinsi', '11', null, 'DKI JAKARTA'))
    act(() => result.current.controls.setFilter('provinsi', { values: ['ACEH'] }))
    expect(result.current.state.filters).toEqual({ provinsi: { values: ['ACEH'] } })
    expect(result.current.state.clicks).toEqual({})
  })

  it('takes the choice away again when the same bar is clicked twice', () => {
    const { result } = board()
    act(() => result.current.controls.pick('per-provinsi', '11', null, 'DKI JAKARTA'))
    act(() => result.current.controls.pick('per-provinsi', '11', null, 'DKI JAKARTA'))
    expect(result.current.state).toEqual(EMPTY_STATE)
    // One step back brings the click and its filter back together.
    act(() => result.current.controls.undo())
    expect(result.current.state.filters).toEqual({ provinsi: { values: ['DKI JAKARTA'] } })
  })

  it('leaves the filter alone for a column it does not cover', () => {
    const { result } = board()
    act(() => result.current.controls.setFilter('provinsi', { values: ['ACEH'] }))
    act(() => result.current.controls.pick('per-sektor', '12', null, 'Industri'))
    expect(result.current.state.filters).toEqual({ provinsi: { values: ['ACEH'] } })
    expect(result.current.state.clicks).toEqual({
      'per-sektor': { field: '12', values: ['Industri'] },
    })
  })

  it('keeps a choice the reader made at the top when a click is taken away', () => {
    const { result } = board()
    act(() => result.current.controls.pick('per-provinsi', '11', null, 'DKI JAKARTA'))
    act(() => result.current.controls.setFilter('provinsi', { values: ['ACEH', 'BALI'] }))
    act(() => result.current.controls.clearPick('per-provinsi'))
    expect(result.current.state.filters).toEqual({ provinsi: { values: ['ACEH', 'BALI'] } })
  })
})

describe('the way back', () => {
  it('leads to the choices a part of a story was prepared with', () => {
    const prepared = { filters: { provinsi: { values: ['ACEH'] } }, clicks: {} }
    const { result } = renderHook(() => useBoardState(bundle, prepared, undefined, prepared))
    expect(result.current.controls.canReset).toBe(false)
    act(() => result.current.controls.setFilter('provinsi', null))
    expect(result.current.state).toEqual(EMPTY_STATE)
    expect(result.current.controls.canReset).toBe(true)
    act(() => result.current.controls.reset())
    expect(result.current.state).toEqual(prepared)
    expect(result.current.controls.original).toEqual(prepared)
  })

  it("leads past a view of one's own, to the dashboard as its editor made it", () => {
    const own = { filters: { provinsi: { values: ['ACEH'] } }, clicks: {} }
    const { result } = renderHook(() => useBoardState(bundle, own))
    expect(result.current.controls.canReset).toBe(true)
    act(() => result.current.controls.reset())
    expect(result.current.state).toEqual(EMPTY_STATE)
  })
})

describe('the reference date of the page', () => {
  const offering: DashboardBundle = {
    ...bundle,
    pages: bundle.pages.map((page) => ({
      ...page,
      items: page.items.map((i) =>
        i.config.key === 'provinsi' ? { ...i, config: { ...i.config, reference_choice: true } } : i,
      ),
    })),
  }

  it('moves to today and back, one step each', () => {
    const { result } = renderHook(() => useBoardState(offering, EMPTY_STATE))
    act(() => result.current.controls.setReference('TODAY'))
    expect(result.current.state.reference).toBe('TODAY')
    expect(result.current.controls.canReset).toBe(true)
    act(() => result.current.controls.undo())
    expect(result.current.state).toEqual(EMPTY_STATE)
    act(() => result.current.controls.redo())
    act(() => result.current.controls.setReference(null))
    expect(result.current.state).toEqual(EMPTY_STATE)
  })

  it('stays the date of the data on a dashboard that does not offer the choice', () => {
    const { result } = board()
    act(() => result.current.controls.setReference('TODAY'))
    expect(result.current.state).toEqual(EMPTY_STATE)
  })
})
