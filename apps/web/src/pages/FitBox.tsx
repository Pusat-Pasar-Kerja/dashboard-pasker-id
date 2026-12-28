import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { fitStep, LEAST_SCALE, START_BOUNDS, type FitBounds } from '../lib/fit'

/** Quiet time before measuring: charts and tables settle after a change of width. */
const SETTLE_MS = 150
/** The first look waits longer: a frame that follows its content grows in the meantime. */
const FIRST_MS = 300
/** A search that has not ended by then keeps the best scale it found. */
const MOST_STEPS = 12
/** However it goes, the dashboard is never kept out of sight longer than this. */
const SHOW_BY_MS = 2_000

type Phase =
  | { kind: 'search'; bounds: FitBounds; steps: number }
  | { kind: 'apply' }
  | { kind: 'rest'; height: number; room: number }

/**
 * Muat Semua: everything inside, text included, is shrunk until it shows whole in the frame,
 * so a box of a set height on another website needs no scroll bar. The content stays out of
 * sight until its first fit is found, then fades in (at once with reduced motion).
 */
export function FitBox({
  children,
  onScale,
}: {
  children: ReactNode
  /** The scale now in use: 1 while everything fits at full size. */
  onScale?: (scale: number) => void
}) {
  const inner = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  const [shown, setShown] = useState(false)
  // The content's own height and the frame's, as last measured.
  const [size, setSize] = useState({ height: 0, room: 0 })

  useLayoutEffect(() => {
    const element = inner.current
    if (!element) return
    let now = 1
    let first = true
    let timer = 0
    let phase: Phase = { kind: 'search', bounds: START_BOUNDS, steps: 0 }
    const show = () => setShown(true)
    const soon = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(measure, first ? FIRST_MS : SETTLE_MS)
    }
    const scaleTo = (next: number) => {
      now = next
      setScale(next)
      // A step too small to change the size would not be measured otherwise.
      soon()
    }
    const restAt = (height: number, room: number) => {
      phase = { kind: 'rest', height, room }
      show()
    }
    function measure() {
      first = false
      const height = element?.offsetHeight ?? 0
      const room = window.innerHeight
      setSize((old) => (old.height === height && old.room === room ? old : { height, room }))
      if (phase.kind === 'rest') {
        // Only another content or another frame makes it look again.
        if (Math.abs(phase.height - height) <= 1 && Math.abs(phase.room - room) <= 1) return
        phase = { kind: 'search', bounds: START_BOUNDS, steps: 0 }
      }
      if (phase.kind === 'apply') {
        // The scale the search ended on; the content may have changed in the meantime.
        if (now * height <= room + 1 || now <= LEAST_SCALE) return restAt(height, room)
        phase = { kind: 'search', bounds: START_BOUNDS, steps: 0 }
      }
      const step = fitStep(phase.bounds, now, height, room)
      const steps = phase.steps + 1
      if (step.done || steps >= MOST_STEPS) {
        const final = step.done ? step.scale : step.bounds.fits
        if (final === now) return restAt(height, room)
        phase = { kind: 'apply' }
        return scaleTo(final)
      }
      phase = { kind: 'search', bounds: step.bounds, steps }
      scaleTo(step.scale)
    }
    const observer = new ResizeObserver(soon)
    observer.observe(element)
    window.addEventListener('resize', soon)
    const late = window.setTimeout(show, SHOW_BY_MS)
    soon()
    return () => {
      window.clearTimeout(timer)
      window.clearTimeout(late)
      observer.disconnect()
      window.removeEventListener('resize', soon)
    }
  }, [])

  useEffect(() => {
    onScale?.(scale)
  }, [scale, onScale])

  const shrunk = scale < 1
  const scaled = size.height * scale
  return (
    <div
      data-fit={scale}
      className={shrunk ? 'h-dvh overflow-x-hidden overflow-y-auto' : undefined}
    >
      {/*
        A transform keeps the full height in the layout, which would scroll into empty space.
        This keeps the frame when the shrunk content fits, or just the height it takes.
      */}
      <div
        style={
          shrunk
            ? {
                height: scaled > size.room + 1 ? `${Math.ceil(scaled)}px` : '100%',
                overflow: 'hidden',
              }
            : undefined
        }
      >
        <div
          ref={inner}
          style={
            shrunk
              ? {
                  width: `${100 / scale}%`,
                  transform: `scale(${scale})`,
                  transformOrigin: '0 0',
                }
              : undefined
          }
          className={`motion-safe:transition-opacity motion-safe:duration-300 ${
            shown ? 'opacity-100' : 'opacity-0'
          }`}
        >
          {children}
        </div>
      </div>
    </div>
  )
}
