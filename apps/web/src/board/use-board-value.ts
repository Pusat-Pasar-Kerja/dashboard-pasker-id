import type { DashboardBundle, DashboardState, DataStamp } from '@dashboard/shared'
import { useState, useMemo, useCallback } from 'react'
import { MemberColors } from '../charts/palette'
import type { Board } from './board-context'
import type { BoardSource } from './source'
import type { BoardControls } from './use-board-state'

/** What every thing on a canvas needs to know; shared by the viewer and the editor. */
export function useBoardValue({
  bundle,
  state,
  controls,
  source,
  stamps,
  downloads,
  onDownload,
}: {
  bundle: DashboardBundle
  state: DashboardState
  controls: BoardControls
  source: BoardSource
  stamps: Record<string, DataStamp>
  downloads: boolean
  onDownload?: () => void
}): Board | null {
  const [colors] = useState(() => new MemberColors())
  const page = bundle.pages.find((p) => p.key === state.page) ?? bundle.pages[0]
  const names = useMemo(
    () =>
      new Map(
        Object.values(bundle.datasets).flatMap((dataset) =>
          Object.values(dataset.fields).map((field) => [field.id, field.key] as const),
        ),
      ),
    [bundle.datasets],
  )
  const fieldName = useCallback((id: string) => names.get(id) ?? id, [names])
  return useMemo(
    () =>
      page
        ? {
            bundle,
            page,
            state,
            controls,
            source,
            palette: bundle.theme.palette ?? 'PASKER',
            colors,
            stamps,
            fieldName,
            downloads,
            onDownload,
          }
        : null,
    [bundle, page, state, controls, source, colors, stamps, fieldName, downloads, onDownload],
  )
}
