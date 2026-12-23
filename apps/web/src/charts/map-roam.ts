import type { ElementEvent } from 'echarts/core'
import { echarts, type EChartsType } from './echarts'
import { UPDATE_MS } from './option'

/** The map series of every drawing (see `regionMapOption`); the moves below point at it. */
const MAP = { componentType: 'series', seriesId: 'map' } as const

export type Point = [x: number, y: number]

/** A map took as long to a new zoom before 0.4.1, when ECharts moved it as any drawing. */
export const GLIDE_MS = UPDATE_MS
/**
 * The most one frame moves a glide on. The new drawing can hold the screen a few tenths of a
 * second as it first shows; counted in full, that time would make the map leap most of its way.
 */
export const MOST_PER_FRAME = 34
/** ECharts' `cubicInOut`, with which the map eased to a new zoom before 0.4.1. */
const ease = (k: number) => (k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2)

/** How a glide holds the picture: scaled around the middle of the box, then shifted. */
interface Pose {
  scale: number
  x: number
  y: number
}
const REST: Pose = { scale: 1, x: 0, y: 0 }

interface Glide {
  /** ECharts' own box around the picture, which crops it. */
  box: HTMLElement
  picture: SVGSVGElement
  from: Pose
  /** Milliseconds of the way gone. */
  spent: number
  last: number | null
  frame: number
  /** How ECharts left the box's edge, to give back. */
  overflow: string
}
/** The glide on its way, of each map. */
const glides = new WeakMap<EChartsType, Glide>()

/** The picture ECharts draws in (`renderer: 'svg'`); its box is the element around it. */
const pictureOf = (instance: EChartsType) =>
  instance.getDom().querySelector<SVGSVGElement>(':scope > div > svg')

/** Where a glide has the picture now, on its eased way from where it began to rest. */
function poseOf(glide: Glide | undefined): Pose {
  if (!glide) return REST
  const k = ease(Math.min(1, glide.spent / GLIDE_MS))
  const { scale, x, y } = glide.from
  return { scale: scale + (1 - scale) * k, x: x * (1 - k), y: y * (1 - k) }
}

const transformOf = ({ scale, x, y }: Pose) => `translate(${x}px, ${y}px) scale(${scale})`

/** Ends a glide at once, where ECharts already put the map: before a drag or a new drawing. */
export function settle(instance: EChartsType): void {
  const glide = glides.get(instance)
  if (!glide) return
  glides.delete(instance)
  cancelAnimationFrame(glide.frame)
  Object.assign(glide.box.style, { transform: '', transformOrigin: '', overflow: glide.overflow })
  glide.picture.style.overflow = ''
}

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
 *
 * With `glide`, the map then eases there as before. ECharts would draw every region again at
 * each step of the way, which hundreds of regencies make too slow; the browser moves the picture
 * of the new drawing instead, from where the old one stood, and draws nothing again.
 */
export function zoomDrawn(instance: EChartsType, step: ZoomStep, glide = false): void {
  const [x, y] = step.middle
  // Back at the least zoom the map stands where it opened, wherever it was dragged to.
  const found = step.home ? instance.convertToPixel({ seriesId: 'map' }, step.home) : null
  const [atX, atY] = found && found.length === 2 ? found : step.middle
  const dx = x - (atX ?? x)
  const dy = y - (atY ?? y)
  const zoom = step.to / step.from
  // A press during a glide goes on from where the picture stands.
  const now = poseOf(glides.get(instance))
  settle(instance)
  // Drawn at once, so the glide starts from the new drawing, never from the old one.
  instance.dispatchAction(
    { type: 'geoRoam', ...MAP, dx, dy, zoom, originX: x, originY: y },
    { flush: true },
  )
  const picture = glide ? pictureOf(instance) : null
  const box = picture?.parentElement
  if (!picture || !box) return

  const motion: Glide = {
    box,
    picture,
    // ECharts moved the map by (dx, dy), then scaled it by `zoom` around the middle: undone.
    from: { scale: now.scale / zoom, x: now.x - now.scale * dx, y: now.y - now.scale * dy },
    spent: 0,
    last: null,
    frame: 0,
    overflow: box.style.overflow,
  }
  // A layer of its own, so each frame moves what the browser drew without drawing it again. It
  // stays one afterwards: going back into the page would draw the map once more as it ends.
  box.style.willChange = 'transform'
  // Smaller than its box at first, the picture shows what lies past its edge; the map still crops.
  if (motion.from.scale < 1) {
    box.style.overflow = 'visible'
    picture.style.overflow = 'visible'
  }
  box.style.transformOrigin = `${x}px ${y}px`
  box.style.transform = transformOf(motion.from)
  const tick = (time: number) => {
    motion.spent += motion.last === null ? 0 : Math.min(time - motion.last, MOST_PER_FRAME)
    motion.last = time
    if (motion.spent >= GLIDE_MS) {
      settle(instance)
      return
    }
    box.style.transform = transformOf(poseOf(motion))
    motion.frame = requestAnimationFrame(tick)
  }
  motion.frame = requestAnimationFrame(tick)
  glides.set(instance, motion)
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
    // The map follows the pointer from where ECharts has it, not from a picture on its way.
    if (last) settle(instance)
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
