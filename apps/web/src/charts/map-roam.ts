import type { ElementEvent } from 'echarts/core'
import { echarts, type EChartsType } from './echarts'

/** The map series of every drawing (see `regionMapOption`); the moves below point at it. */
const MAP = { componentType: 'series', seriesId: 'map' } as const

export type Point = [x: number, y: number]

/**
 * ECharts copies the settings it is given, which would give every region without figures
 * stripes of its own, and it makes each copy again at every move: a third of a zoom step. Marked
 * so, the copy keeps this one object, and ECharts makes the stripes once.
 */
export const shareStripes = (stripes: object): void => echarts.zrUtil.setAsPrimitive(stripes)

/** Where a drag or a zoom left the map, as ECharts keeps it: the next drawing starts there. */
export function drawnCenter(instance: EChartsType): number[] | undefined {
  const option = instance.getOption() as { series?: { center?: number[] }[] } | undefined
  return option?.series?.[0]?.center
}

export interface ZoomStep {
  from: number
  to: number
  /** The middle of the box: the zoom keeps what stands there, as a drawing with this zoom does. */
  middle: Point
  /** Where the map opened, in degrees, when the step goes back to the least zoom. */
  home: Point | null
}

/**
 * One press of a zoom button. ECharts moves and scales what it already drew, in a moment;
 * drawing hundreds of regions again takes most of a second.
 */
export function zoomDrawn(instance: EChartsType, step: ZoomStep): void {
  const [x, y] = step.middle
  // Back at the least zoom the map stands where it opened, wherever it was dragged to.
  const found = step.home ? instance.convertToPixel({ seriesId: 'map' }, step.home) : null
  const [atX, atY] = found && found.length === 2 ? found : step.middle
  instance.dispatchAction({
    type: 'geoRoam',
    ...MAP,
    dx: x - (atX ?? x),
    dy: y - (atY ?? y),
    zoom: step.to / step.from,
    originX: x,
    originY: y,
  })
}

/**
 * A drag moves the map while `zoomedIn()` says so, as ECharts' own `roam: 'move'` does. That
 * setting is fixed in a drawing, and switching it would mean drawing again; at the least zoom
 * nothing holds the pointer here, so a finger still scrolls the page past the map.
 */
export function dragToMove(instance: EChartsType, zoomedIn: () => boolean): void {
  const zr = instance.getZr()
  let last: Point | null = null
  // On the sea of a zoomed-in map the hand says it can be moved, as ECharts shows it.
  const onSea = (event: ElementEvent) => !event.target && zoomedIn()

  zr.on('mousedown', (event) => {
    // Only the main button, or a finger, moves the map.
    const button = (event.event as Partial<MouseEvent>).button ?? 0
    last = zoomedIn() && button === 0 ? [event.offsetX, event.offsetY] : null
  })
  zr.on('mousemove', (event) => {
    // Two fingers belong to the page, which zooms itself.
    if (!last || event.gestureEvent === 'pinch') {
      if (onSea(event)) zr.setCursorStyle('grab')
      return
    }
    const dx = event.offsetX - last[0]
    const dy = event.offsetY - last[1]
    last = [event.offsetX, event.offsetY]
    zr.setCursorStyle('grabbing')
    // The finger moves the map, not the page.
    event.event.preventDefault()
    instance.dispatchAction({ type: 'geoRoam', ...MAP, dx, dy })
  })
  zr.on('mouseup', (event) => {
    last = null
    const target = event.target as { cursor?: string } | undefined
    zr.setCursorStyle(onSea(event) ? 'grab' : (target?.cursor ?? 'default'))
  })
}
