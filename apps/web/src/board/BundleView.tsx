import {
  worksheetAsDashboard,
  type ContentBundle,
  type DashboardBundle,
  type DashboardState,
  type DataStamp,
  type ToolbarButton,
} from '@dashboard/shared'
import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { usePageGround } from './board-look'
import { BoardView } from './BoardView'
import type { BoardSource } from './source'
import { hasChoices, readState, writeState } from './state-url'
import { StoryView } from './StoryView'
import type { ShareInfo } from './Toolbar'
import { useBoardState, type BoardControls } from './use-board-state'

/** Which part of a story is open: ?bagian=<key>. */
const PART = 'bagian'

export interface BundleViewProps {
  bundle: ContentBundle
  stamps: Record<string, DataStamp>
  sourceFor: (slide?: string) => BoardSource
  toolbar: readonly ToolbarButton[]
  downloads: boolean
  /** Builds what "Bagikan" offers from the present address. */
  shareFor?: (search: string) => ShareInfo
  actions?: (board: { state: DashboardState; controls: BoardControls } | null) => ReactNode
  /** Used when the address carries no choices (someone's own default view). */
  start?: DashboardState
  onDownload?: () => void
}

/** Anything that can be opened: a dashboard, a single chart, or a story. */
export function BundleView(props: BundleViewProps) {
  const { bundle } = props
  // The page around it takes the ground of the dashboard or story; a single chart has none.
  usePageGround(bundle.kind === 'WORKSHEET' ? null : bundle.theme)
  const dashboard = useMemo(
    () =>
      bundle.kind === 'DASHBOARD'
        ? bundle
        : bundle.kind === 'WORKSHEET'
          ? worksheetAsDashboard(bundle)
          : null,
    [bundle],
  )
  return dashboard ? (
    <OneBoard {...props} dashboard={dashboard} />
  ) : bundle.kind === 'STORY' ? (
    <OneStory {...props} bundle={bundle} />
  ) : null
}

/** The choices live in the address, so a copied link shows the same picture. */
function OneBoard({
  dashboard,
  stamps,
  sourceFor,
  toolbar,
  downloads,
  shareFor,
  actions,
  start,
  onDownload,
}: BundleViewProps & { dashboard: DashboardBundle }) {
  const [params, setParams] = useSearchParams()
  const [initial] = useState(() => {
    const asked = readState(params)
    return hasChoices(asked) || !start
      ? asked
      : { ...start, ...(asked.page && { page: asked.page }) }
  })
  const remember = useCallback(
    (state: DashboardState) =>
      setParams((now) => writeState(state, new URLSearchParams(now)), {
        replace: true,
        preventScrollReset: true,
      }),
    [setParams],
  )
  const { state, controls } = useBoardState(dashboard, initial, remember)
  const source = useMemo(() => sourceFor(), [sourceFor])
  const share = useMemo(
    () => shareFor?.(writeState(state, new URLSearchParams()).toString()),
    [shareFor, state],
  )
  return (
    <BoardView
      bundle={dashboard}
      state={state}
      controls={controls}
      source={source}
      stamps={stamps}
      toolbar={toolbar}
      share={share}
      downloads={downloads}
      onDownload={onDownload}
      actions={actions?.({ state, controls })}
      bannerUrl={dashboard.banner_file_id ? source.fileUrl(dashboard.banner_file_id) : null}
    />
  )
}

function OneStory({
  bundle,
  stamps,
  sourceFor,
  toolbar,
  downloads,
  shareFor,
  actions,
  onDownload,
}: BundleViewProps & { bundle: Extract<ContentBundle, { kind: 'STORY' }> }) {
  const [params, setParams] = useSearchParams()
  const slide = params.get(PART) ?? bundle.slides[0]?.key
  const share = useMemo(
    () => shareFor?.(slide ? new URLSearchParams({ [PART]: slide }).toString() : ''),
    [shareFor, slide],
  )
  return (
    <StoryView
      story={bundle}
      stamps={stamps}
      sourceFor={sourceFor}
      slide={slide}
      onSlide={(key) =>
        setParams(
          (now) => {
            const next = new URLSearchParams(now)
            next.set(PART, key)
            return next
          },
          { replace: true, preventScrollReset: true },
        )
      }
      toolbar={toolbar}
      share={share}
      actions={actions?.(null)}
      downloads={downloads}
      onDownload={onDownload}
    />
  )
}
