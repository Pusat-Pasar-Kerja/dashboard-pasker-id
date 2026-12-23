import { afterEach, describe, expect, it, vi } from 'vitest'
import { echarts, type EChartsType } from './echarts'
import {
  dragToMove,
  drawnCenter,
  GLIDE_MS,
  MOST_PER_FRAME,
  settle,
  shareStripes,
  zoomDrawn,
} from './map-roam'
import { UPDATE_MS } from './option'

/** Frames as the browser gives them, one at a time, at the moment a test names. */
function fakeFrames() {
  const waiting = new Map<number, FrameRequestCallback>()
  let made = 0
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    made += 1
    waiting.set(made, callback)
    return made
  })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => waiting.delete(id))
  return {
    show: (time: number) => {
      const due = [...waiting.values()]
      waiting.clear()
      for (const callback of due) callback(time)
    },
    waiting: () => waiting.size,
  }
}

/** Only what these steps use of an ECharts instance; the drawing itself is ECharts' work. */
function fakeChart(option?: unknown) {
  const actions: Record<string, unknown>[] = []
  const sent: unknown[] = []
  const handlers = new Map<string, (event: unknown) => void>()
  const pixelOf = vi.fn(() => [700, 300])
  // As ECharts lays it out: the box it is given, a box of its own that crops, and the picture.
  const holder = document.createElement('div')
  const box = holder.appendChild(document.createElement('div'))
  box.style.overflow = 'hidden'
  const picture = box.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'svg'))
  const instance = {
    dispatchAction: (payload: Record<string, unknown>, options?: unknown) => {
      actions.push(payload)
      sent.push(options)
    },
    convertToPixel: pixelOf,
    getOption: () => option,
    getDom: () => holder,
    getZr: () => ({
      on: (name: string, handler: (event: unknown) => void) => handlers.set(name, handler),
      setCursorStyle: () => undefined,
    }),
  }
  return {
    actions,
    sent,
    handlers,
    pixelOf,
    box,
    picture,
    instance: instance as unknown as EChartsType,
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('a press of a zoom button', () => {
  it('scales what is drawn around the middle of the box, on screen at once', () => {
    const frames = fakeFrames()
    const { actions, sent, pixelOf, box, instance } = fakeChart()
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
    expect(sent).toEqual([{ flush: true }])
    expect(pixelOf).not.toHaveBeenCalled()
    // Without a glide, as with "Kurangi Gerakan" on, the map stands there at once.
    expect(box.style.transform).toBe('')
    expect(frames.waiting()).toBe(0)
  })

  it('brings the middle of where the map opened back to the middle at the least zoom', () => {
    const { actions, pixelOf, instance } = fakeChart()
    zoomDrawn(instance, { from: 4, to: 1, middle: [500, 200], home: [110, -7] })
    expect(pixelOf).toHaveBeenCalledWith({ seriesId: 'map' }, [110, -7])
    // That point stands at 700, 300 now: moved to 500, 200 first, then scaled around it.
    expect(actions[0]).toMatchObject({ dx: -200, dy: -100, zoom: 0.25, originX: 500 })
  })
})

describe('the glide of a zoom', () => {
  const step = { from: 2, to: 4, middle: [500, 200] as [number, number], home: null }

  /** Frames every 16 ms from `start` up to `end`, as a screen shows them. */
  const run = (frames: ReturnType<typeof fakeFrames>, start: number, end: number) => {
    for (let time = start; time <= end; time += 16) frames.show(time)
  }

  it('starts the new drawing where the old one stood, then eases it into place', () => {
    const frames = fakeFrames()
    const { actions, box, instance } = fakeChart()
    zoomDrawn(instance, step, true)
    expect(actions).toHaveLength(1)
    // Twice as large now, so half as large at first, around the middle of the box.
    expect(box.style.transform).toBe('translate(0px, 0px) scale(0.5)')
    expect(box.style.transformOrigin).toBe('500px 200px')
    // A layer of its own: the browser moves what it drew, without drawing it again.
    expect(box.style.willChange).toBe('transform')
    run(frames, 1000, 1160)
    // Half the time, half the way, as ECharts eased a zoom.
    expect(box.style.transform).toBe('translate(0px, 0px) scale(0.75)')
    run(frames, 1176, 1336)
    expect(box.style.transform).toBe('')
    expect(box.style.transformOrigin).toBe('')
    expect(frames.waiting()).toBe(0)
    // As long as every drawing takes to move.
    expect(GLIDE_MS).toBe(UPDATE_MS)
  })

  it('shows what lies past the edge while the picture is smaller than its box', () => {
    const frames = fakeFrames()
    const { box, picture, instance } = fakeChart()
    zoomDrawn(instance, step, true)
    expect(box.style.overflow).toBe('visible')
    expect(picture.style.overflow).toBe('visible')
    run(frames, 0, 400)
    // ECharts' box crops again, as ECharts set it.
    expect(box.style.overflow).toBe('hidden')
    expect(picture.style.overflow).toBe('')
    // Larger than its box at first, the picture covers it: nothing past the edge is needed.
    zoomDrawn(instance, { ...step, from: 4, to: 2 }, true)
    expect(box.style.transform).toBe('translate(0px, 0px) scale(2)')
    expect(box.style.overflow).toBe('hidden')
  })

  it('brings the map home along the way it went', () => {
    fakeFrames()
    const { box, instance } = fakeChart()
    zoomDrawn(instance, { from: 4, to: 1, middle: [500, 200], home: [110, -7] }, true)
    // ECharts moved the middle of home from 700, 300 to 500, 200, and made the map four
    // times smaller: at first the new drawing stands four times larger, home back at 700, 300.
    expect(box.style.transform).toBe('translate(200px, 100px) scale(4)')
  })

  it('goes on from where a glide on its way stands', () => {
    const frames = fakeFrames()
    const { box, instance } = fakeChart()
    zoomDrawn(instance, { from: 4, to: 1, middle: [500, 200], home: [110, -7] }, true)
    run(frames, 0, 160)
    // Half way home: two and a half times as large, half the shift.
    expect(box.style.transform).toBe('translate(100px, 50px) scale(2.5)')
    zoomDrawn(instance, { ...step, from: 1, to: 2 }, true)
    expect(box.style.transform).toBe('translate(100px, 50px) scale(1.25)')
    // The first glide is over; only the second one asks for frames.
    expect(frames.waiting()).toBe(1)
  })

  it('waits while the new drawing holds the screen, instead of leaping on', () => {
    const frames = fakeFrames()
    const { box, instance } = fakeChart()
    zoomDrawn(instance, step, true)
    frames.show(0)
    // The first frame of the new drawing took a quarter of a second to show.
    frames.show(250)
    const k = MOST_PER_FRAME / GLIDE_MS
    expect(box.style.transform).toBe(`translate(0px, 0px) scale(${0.5 + 0.5 * 4 * k ** 3})`)
  })

  it('ends at once when a drag takes the map, or a new drawing comes', () => {
    const frames = fakeFrames()
    const { handlers, box, picture, instance } = fakeChart()
    dragToMove(instance, () => true)
    zoomDrawn(instance, step, true)
    handlers.get('mousedown')?.({ offsetX: 10, offsetY: 10, event: {} })
    expect(box.style.transform).toBe('')
    expect(box.style.overflow).toBe('hidden')
    expect(picture.style.overflow).toBe('')
    expect(frames.waiting()).toBe(0)
    zoomDrawn(instance, { ...step, from: 4, to: 8 }, true)
    settle(instance)
    expect(box.style.transform).toBe('')
    expect(frames.waiting()).toBe(0)
    // Nothing on its way: nothing to end.
    expect(() => settle(fakeChart().instance)).not.toThrow()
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
