import {
  chartQueryFor,
  figureKey,
  figureQueryFor,
  optionsQueryFor,
  type BoundQuery,
  type CanvasPage,
  type DashboardBundle,
  type DashboardState,
  type DataStamp,
  type PaletteName,
} from '@dashboard/shared'
import { keepPreviousData, skipToken, useQuery } from '@tanstack/react-query'
import { createContext, useContext, useMemo } from 'react'
import type { MemberColors } from '../charts/palette'
import type { BoardSource } from './source'
import type { BoardControls } from './use-board-state'

export interface Board {
  bundle: DashboardBundle
  page: CanvasPage
  state: DashboardState
  controls: BoardControls
  source: BoardSource
  palette: PaletteName
  /** One set of colours for the whole dashboard: "Laki-laki" looks the same everywhere. */
  colors: MemberColors
  stamps: Record<string, DataStamp>
  /** Stable name of a field, the same in every dataset that has it. */
  fieldName: (id: string) => string
  /** Whether figures and pictures may be saved here. */
  downloads: boolean
  /** Something was saved to a file; public pages count it. */
  onDownload?: () => void
}

export const BoardContext = createContext<Board | null>(null)

export function useBoard(): Board {
  const board = useContext(BoardContext)
  if (!board) throw new Error('useBoard outside a board')
  return board
}

/** Figures change with a new snapshot only, so an open page keeps them for a while. */
const FRESH_MS = 5 * 60_000

/** The same question is asked once, whoever asks: a card, a filter, or a download. */
export const figuresQuery = (
  source: BoardSource,
  key: string,
  state: DashboardState,
  bound: BoundQuery,
) => ({
  queryKey: ['figures', source.id, JSON.stringify([bound.dataset_id, bound.query])],
  queryFn: () => source.ask(key, state, bound),
  staleTime: FRESH_MS,
})

function useAnswer(key: string, bound: BoundQuery | null) {
  const { source, state } = useBoard()
  return useQuery({
    ...(bound
      ? figuresQuery(source, key, state, bound)
      : { queryKey: ['figures', source.id, ''], queryFn: skipToken }),
    placeholderData: keepPreviousData,
  })
}

/** The question of one chart under the present choices, and its answer. */
export function useChartAnswer(key: string) {
  const { bundle, state } = useBoard()
  const bound = useMemo(() => chartQueryFor(bundle, key, state), [bundle, key, state])
  return { bound, answer: useAnswer(key, bound) }
}

/** The question of one figure in a text under the present choices, and its answer. */
export function useFigureAnswer(textKey: string, id: number) {
  const { bundle, state } = useBoard()
  const key = figureKey(textKey, id)
  const bound = useMemo(() => figureQueryFor(bundle, key, state), [bundle, key, state])
  return { bound, answer: useAnswer(key, bound) }
}

/** What a filter may offer under the present choices. */
export function useFilterOptions(key: string) {
  const { bundle, state } = useBoard()
  const bound = useMemo(() => optionsQueryFor(bundle, key, state), [bundle, key, state])
  return useAnswer(key, bound)
}
