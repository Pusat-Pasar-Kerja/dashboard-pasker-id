import {
  cleanState,
  EMPTY_STATE,
  findItem,
  linkedFilter,
  type DashboardBundle,
  type DashboardState,
  type DateGrain,
  type FilterValue,
} from '@dashboard/shared'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { isEmptyValue, sameChoices } from './state-url'

const KEPT = 50

interface History {
  past: DashboardState[]
  now: DashboardState
  future: DashboardState[]
}

export interface BoardControls {
  /** null = back to the default of the dashboard; `quiet` leaves no step to undo (Putar). */
  setFilter: (key: string, value: FilterValue | null, quiet?: boolean) => void
  /** Click on a member of a chart: only that one; the same again: none. */
  pick: (key: string, field: string, grain: DateGrain | null, member: string | null) => void
  clearPick: (key: string) => void
  /** "Dihitung per": today, or back to the date of the data (null). */
  setReference: (reference: 'TODAY' | null) => void
  goPage: (key: string) => void
  undo: () => void
  redo: () => void
  reset: () => void
  /** Puts a whole set of choices in place (a saved view, a slide). */
  replace: (state: DashboardState) => void
  /** The choices before a reader made any: where "Atur Ulang" leads, and what "Asli" saves. */
  original: DashboardState
  canUndo: boolean
  canRedo: boolean
  canReset: boolean
}

const sameValue = (a: FilterValue, b: FilterValue) =>
  (a.from ?? null) === (b.from ?? null) &&
  (a.to ?? null) === (b.to ?? null) &&
  (a.values?.length ?? 0) === (b.values?.length ?? 0) &&
  (a.values ?? []).every((value) => b.values?.includes(value))

/** Everything a reader can change on a dashboard, with a way back for every step. */
export function useBoardState(
  bundle: DashboardBundle,
  initial: DashboardState,
  onChange?: (state: DashboardState) => void,
  /** A part of a story starts with the choices its author prepared. */
  prepared: DashboardState = EMPTY_STATE,
): { state: DashboardState; controls: BoardControls } {
  const [history, setHistory] = useState<History>(() => ({ past: [], now: initial, future: [] }))
  const state = useMemo(() => cleanState(bundle, history.now), [bundle, history.now])
  const original = useMemo(() => cleanState(bundle, prepared), [bundle, prepared])

  const tell = useRef(onChange)
  const told = useRef(history.now)
  useEffect(() => {
    tell.current = onChange
  })
  useEffect(() => {
    if (told.current === history.now) return
    told.current = history.now
    tell.current?.(state)
  }, [history.now, state])

  const change = useCallback((step: (now: DashboardState) => DashboardState, quiet = false) => {
    setHistory((h) => {
      const next = step(h.now)
      if (sameChoices(next, h.now)) return next.page === h.now.page ? h : { ...h, now: next }
      if (quiet) return { ...h, now: next }
      return { past: [...h.past, h.now].slice(-KEPT), now: next, future: [] }
    })
  }, [])

  const actions = useMemo(() => {
    /** The filter at the top that shows the click of this chart, if there is one. */
    const linkOf = (key: string, click: DashboardState['clicks'][string] | undefined) =>
      click ? linkedFilter(bundle, key, click.field, click.grain)?.config.key : undefined
    /** Drops a click together with the choice it put in the filter at the top. */
    const dropClick = (now: DashboardState, key: string) => {
      const clicks = { ...now.clicks }
      const filters = { ...now.filters }
      const before = clicks[key]
      const link = linkOf(key, before)
      if (link && before && sameValue(filters[link] ?? {}, { values: before.values })) {
        delete filters[link]
      }
      delete clicks[key]
      return { ...now, clicks, filters }
    }
    return {
      setFilter: (key: string, value: FilterValue | null, quiet?: boolean) =>
        change((now) => {
          const filters = { ...now.filters }
          const standard = findItem(bundle, key)?.config.default ?? {}
          if (value === null || sameValue(value, standard)) delete filters[key]
          else filters[key] = isEmptyValue(value) ? { values: [] } : value
          // A choice at the top replaces a click on the same column.
          const clicks = Object.fromEntries(
            Object.entries(now.clicks).filter(([chart, click]) => linkOf(chart, click) !== key),
          )
          return { ...now, filters, clicks }
        }, quiet),
      pick: (key: string, field: string, grain: DateGrain | null, member: string | null) =>
        change((now) => {
          const before = now.clicks[key]
          const again =
            before?.field === field && before.values.length === 1 && before.values[0] === member
          if (again) return dropClick(now, key)
          const click = { field, ...(grain && { grain }), values: [member] }
          const link = linkOf(key, click)
          return {
            ...now,
            clicks: { ...now.clicks, [key]: click },
            // The filter at the top shows what was clicked.
            filters: link ? { ...now.filters, [link]: { values: [member] } } : now.filters,
          }
        }),
      clearPick: (key: string) => change((now) => dropClick(now, key)),
      setReference: (reference: 'TODAY' | null) =>
        change(({ reference: _before, ...now }) => (reference ? { ...now, reference } : now)),
      goPage: (key: string) => setHistory((h) => ({ ...h, now: { ...h.now, page: key } })),
      undo: () =>
        setHistory((h) => {
          const before = h.past[h.past.length - 1]
          return before
            ? { past: h.past.slice(0, -1), now: before, future: [h.now, ...h.future] }
            : h
        }),
      redo: () =>
        setHistory((h) => {
          const next = h.future[0]
          return next ? { past: [...h.past, h.now], now: next, future: h.future.slice(1) } : h
        }),
      reset: () => change((now) => ({ ...original, ...(now.page && { page: now.page }) })),
      replace: (next: DashboardState) => change(() => next),
    }
  }, [bundle, change, original])

  const controls = useMemo(
    () => ({
      ...actions,
      canUndo: history.past.length > 0,
      canRedo: history.future.length > 0,
      canReset: !sameChoices(state, original),
      original,
    }),
    [actions, history.past.length, history.future.length, state, original],
  )
  return { state, controls }
}
