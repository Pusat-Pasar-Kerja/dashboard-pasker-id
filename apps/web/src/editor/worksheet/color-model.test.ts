import { chartStyleSchema, MOST_MEMBER_COLORS, type ChartQuery } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import {
  colorPlan,
  followFigures,
  weakSpots,
  withFigureColor,
  withFigureLabels,
  withMemberColor,
} from './color-model'

const query = (more: Partial<ChartQuery> = {}): ChartQuery => ({
  dims: [{ field: '1' }],
  measures: [{ field: null, agg: 'COUNT' }],
  filters: [],
  ...more,
})
const two = query({
  measures: [
    { field: '2', agg: 'SUM' },
    { field: '3', agg: 'SUM' },
  ],
})
const NONE = { main: false, figures: false, members: null }

describe('the colours a chart offers', () => {
  it('follow what the chart colours by', () => {
    expect(colorPlan({ chart_type: 'BAR', query: query(), style: {} })).toEqual({
      main: true,
      figures: false,
      members: 'bars',
    })
    expect(colorPlan({ chart_type: 'LINE', query: query(), style: {} })).toEqual({
      ...NONE,
      main: true,
    })
    expect(colorPlan({ chart_type: 'AREA', query: two, style: {} })).toEqual({
      ...NONE,
      figures: true,
    })
    const split = query({ series: { field: '4' } })
    expect(colorPlan({ chart_type: 'BAR_HORIZONTAL', query: split, style: {} })).toEqual({
      ...NONE,
      members: 'series',
    })
    expect(colorPlan({ chart_type: 'DONUT', query: query(), style: {} }).members).toBe('slices')
    expect(colorPlan({ chart_type: 'TREEMAP', query: query(), style: {} }).members).toBe('boxes')
    expect(colorPlan({ chart_type: 'SCATTER', query: two, style: {} })).toEqual({
      ...NONE,
      main: true,
    })
    expect(colorPlan({ chart_type: 'TABLE', query: query(), style: {} })).toEqual(NONE)
    const bars = { table: { bars: true } }
    expect(colorPlan({ chart_type: 'TABLE', query: two, style: bars }).figures).toBe(true)
  })

  it('leave shades of one colour and key figures alone', () => {
    for (const type of ['KPI', 'HEATMAP', 'MAP'] as const) {
      expect(colorPlan({ chart_type: type, query: query(), style: {} }), type).toEqual(NONE)
    }
  })
})

describe('a contrast warning', () => {
  it('names the background a colour is too faint on, with its contrast there', () => {
    expect(weakSpots('#1f6cbc')).toEqual([])
    // Colours on offer are drawn with their own step on dark charts.
    expect(weakSpots('#1e3a8a')).toEqual([])
    const yellow = weakSpots('#ffee00')
    expect(yellow.map((spot) => spot.theme)).toEqual(['light'])
    expect(yellow[0]?.ratio).toBeLessThan(3)
    expect(weakSpots('#0b1220').map((spot) => spot.theme)).toEqual(['dark'])
    // Amber of the palette itself is faint on white.
    expect(weakSpots('#eda100').map((spot) => spot.theme)).toEqual(['light'])
  })
})

describe('choosing colours', () => {
  it('keeps the colour of a figure alone as the main colour, as before', () => {
    expect(withFigureColor({}, 0, 1, '#be123c')).toEqual({ color: '#be123c' })
    expect(withFigureColor({ color: '#be123c', measure_colors: ['#047857'] }, 0, 1, null)).toEqual(
      {},
    )
  })

  it('gives figures side by side colours of their own, and takes them back', () => {
    const second = withFigureColor({}, 1, 3, '#047857')
    expect(second).toEqual({ measure_colors: [null, '#047857'] })
    const both = withFigureColor(second, 0, 3, '#be123c')
    expect(both).toEqual({ measure_colors: ['#be123c', '#047857'] })
    expect(chartStyleSchema.safeParse(both).success).toBe(true)
    expect(withFigureColor(withFigureColor(both, 1, 3, null), 0, 3, null)).toEqual({})
  })

  it('lets the colours go along when figures move, leave or arrive', () => {
    const style = { measure_colors: ['#be123c', '#047857'] }
    expect(followFigures(style, [1, 0], 2)).toEqual({ measure_colors: ['#047857', '#be123c'] })
    expect(followFigures(style, [0, 1, null], 2)).toEqual(style)
    // The one that is left brings its own colour.
    expect(followFigures(style, [1], 2)).toEqual({ measure_colors: ['#047857'] })
    // A figure in the main colour keeps it when a second one arrives.
    expect(followFigures({ color: '#be123c' }, [0, null], 1)).toEqual({
      color: '#be123c',
      measure_colors: ['#be123c'],
    })
    expect(followFigures({ color: '#be123c' }, [0], 1)).toEqual({ color: '#be123c' })
  })

  it('keeps the figures a maker chose to write, and only where they differ from the chart', () => {
    const bar = withFigureLabels({}, 0, 2, true, false)
    expect(bar).toEqual({ measure_labels: [true] })
    const both = withFigureLabels(bar, 1, 2, false, true)
    expect(both).toEqual({ measure_labels: [true, false] })
    expect(chartStyleSchema.safeParse(both).success).toBe(true)
    expect(chartStyleSchema.safeParse({ measure_labels: ['ya'] }).success).toBe(false)
    // Back to what the chart does by itself: nothing is kept.
    expect(withFigureLabels(withFigureLabels(both, 1, 2, true, true), 0, 2, false, false)).toEqual(
      {},
    )
    // The choices go along with their figures; a figure alone has the chart's switch only.
    expect(followFigures(both, [1, 0], 2)).toEqual({ measure_labels: [false, true] })
    expect(followFigures(both, [0, 1, null], 2)).toEqual(both)
    expect(followFigures(both, [0], 2)).toEqual({})
  })

  it('keeps a colour per member, and makes room with members no longer shown', () => {
    const shown = ['Bali', 'Riau']
    const bali = withMemberColor({}, 'Bali', '#be123c', shown)
    expect(bali).toEqual({ colors: { Bali: '#be123c' } })
    expect(withMemberColor(bali, 'Bali', null, shown)).toEqual({})
    const full = {
      colors: Object.fromEntries(
        Array.from({ length: MOST_MEMBER_COLORS }, (_, i) => [`Lama ${i}`, '#047857']),
      ),
    }
    const next = withMemberColor(full, 'Riau', '#be123c', shown)
    expect(Object.keys(next.colors ?? {})).toHaveLength(MOST_MEMBER_COLORS)
    expect(next.colors?.Riau).toBe('#be123c')
    expect(next.colors?.['Lama 0']).toBeUndefined()
    expect(chartStyleSchema.safeParse(next).success).toBe(true)
  })
})
