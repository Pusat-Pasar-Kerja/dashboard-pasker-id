import { useCallback, useMemo, useState } from 'react'

const KEPT = 100
/** Typing in one box within this time is one step, not one step per letter. */
const SAME_STEP_MS = 1200

export interface History<T> {
  past: T[]
  now: T
  future: T[]
  /** What the last step changed, and when. */
  step: { name: string; at: number } | null
}

export interface Edits<T> {
  value: T
  /** `step` names what is being changed, so quick changes of the same thing count once. */
  change: (next: (now: T) => T, step?: string) => void
  undo: () => void
  redo: () => void
  canUndo: boolean
  canRedo: boolean
  /** Everything above as plain data, to go on elsewhere. */
  history: History<T>
}

const isHistory = <T>(value: T | History<T>): value is History<T> =>
  typeof value === 'object' && value !== null && 'past' in value && 'future' in value

/** Work in an editor, with a way back for every step. */
export function useHistory<T>(initial: T | History<T>): Edits<T> {
  const [history, setHistory] = useState<History<T>>(() =>
    isHistory(initial) ? initial : { past: [], now: initial, future: [], step: null },
  )
  const change = useCallback((next: (now: T) => T, name?: string) => {
    setHistory((h) => {
      const now = next(h.now)
      if (now === h.now) return h
      const at = Date.now()
      const same = name !== undefined && h.step?.name === name && at - h.step.at < SAME_STEP_MS
      return {
        past: same ? h.past : [...h.past, h.now].slice(-KEPT),
        now,
        future: [],
        step: name === undefined ? null : { name, at },
      }
    })
  }, [])
  const undo = useCallback(
    () =>
      setHistory((h) => {
        const before = h.past[h.past.length - 1]
        return before === undefined
          ? h
          : { past: h.past.slice(0, -1), now: before, future: [h.now, ...h.future], step: null }
      }),
    [],
  )
  const redo = useCallback(
    () =>
      setHistory((h) => {
        const next = h.future[0]
        return next === undefined
          ? h
          : { past: [...h.past, h.now], now: next, future: h.future.slice(1), step: null }
      }),
    [],
  )
  return useMemo(
    () => ({
      value: history.now,
      change,
      undo,
      redo,
      canUndo: history.past.length > 0,
      canRedo: history.future.length > 0,
      history,
    }),
    [history, change, undo, redo],
  )
}
