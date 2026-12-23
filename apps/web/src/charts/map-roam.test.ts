import { describe, expect, it, vi } from 'vitest'
import { echarts, type EChartsType } from './echarts'
import { dragToMove, drawnCenter, shareStripes, zoomDrawn } from './map-roam'

/** Only what these steps use of an ECharts instance; the drawing itself is ECharts' work. */
function fakeChart(option?: unknown) {
  const actions: Record<string, unknown>[] = []
  const handlers = new Map<string, (event: unknown) => void>()
  const pixelOf = vi.fn(() => [700, 300])
  const instance = {
    dispatchAction: (payload: Record<string, unknown>) => actions.push(payload),
    convertToPixel: pixelOf,
    getOption: () => option,
    getZr: () => ({
      on: (name: string, handler: (event: unknown) => void) => handlers.set(name, handler),
      setCursorStyle: () => undefined,
    }),
  }
  return { actions, handlers, pixelOf, instance: instance as unknown as EChartsType }
}

describe('a press of a zoom button', () => {
  it('scales what is drawn around the middle of the box', () => {
    const { actions, pixelOf, instance } = fakeChart()
    zoomDrawn(instance, { from: 2, to: 4, middle: [500, 200], home: null })
    expect(actions).toEqual([
      {
        type: 'geoRoam',
        componentType: 'series',
        seriesId: 'map',
        dx: 0,
        dy: 0,
        zoom: 2,
        originX: 500,
        originY: 200,
      },
    ])
    expect(pixelOf).not.toHaveBeenCalled()
  })

  it('brings the middle of where the map opened back to the middle at the least zoom', () => {
    const { actions, pixelOf, instance } = fakeChart()
    zoomDrawn(instance, { from: 4, to: 1, middle: [500, 200], home: [110, -7] })
    expect(pixelOf).toHaveBeenCalledWith({ seriesId: 'map' }, [110, -7])
    // That point stands at 700, 300 now: moved to 500, 200 first, then scaled around it.
    expect(actions[0]).toMatchObject({ dx: -200, dy: -100, zoom: 0.25, originX: 500 })
  })
})

describe('where a drag left the map', () => {
  it('is read from ECharts, and is nothing before the first drawing', () => {
    expect(drawnCenter(fakeChart({ series: [{ center: [110.3, -6.5] }] }).instance)).toEqual([
      110.3, -6.5,
    ])
    expect(drawnCenter(fakeChart(undefined).instance)).toBeUndefined()
  })
})

describe('a drag on the map', () => {
  it('leaves two fingers to the page, which zooms itself', () => {
    const { actions, handlers, instance } = fakeChart()
    dragToMove(instance, () => true)
    const move = { preventDefault: vi.fn() }
    handlers.get('mousedown')?.({ offsetX: 10, offsetY: 10, event: {} })
    handlers.get('mousemove')?.({ offsetX: 40, offsetY: 20, event: move, gestureEvent: 'pinch' })
    expect(move.preventDefault).not.toHaveBeenCalled()
    expect(actions).toHaveLength(0)
    // One finger, which has no button, moves the map.
    handlers.get('mousemove')?.({ offsetX: 40, offsetY: 20, event: move })
    expect(actions).toEqual([
      { type: 'geoRoam', componentType: 'series', seriesId: 'map', dx: 30, dy: 10 },
    ])
  })
})

describe('the stripes of the regions without figures', () => {
  const settings = () => {
    const stripes = { color: '#c3d0df' }
    const option = {
      series: [{ data: [{ itemStyle: { decal: stripes } }, { itemStyle: { decal: stripes } }] }],
    }
    return { stripes, option }
  }
  const decals = (option: ReturnType<typeof settings>['option']) =>
    option.series[0]?.data.map((item) => item.itemStyle.decal)

  it('stay one object through the copy ECharts makes of the settings', () => {
    // As they are, the copy gives each region stripes of its own, made again at every move.
    const [first, second] = decals(echarts.zrUtil.clone(settings().option)) ?? []
    expect(first).not.toBe(second)
    const shared = settings()
    shareStripes(shared.stripes)
    expect(decals(echarts.zrUtil.clone(shared.option))).toEqual([shared.stripes, shared.stripes])
    expect(decals(echarts.zrUtil.clone(shared.option))?.[1]).toBe(shared.stripes)
  })
})
