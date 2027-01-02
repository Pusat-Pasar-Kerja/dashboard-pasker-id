import { filterChoice, findItem, type ToolbarButton } from '@dashboard/shared'
import { useIsFetching, useQueryClient } from '@tanstack/react-query'
import {
  Download,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  LoaderCircle,
  Maximize,
  Minimize,
  Pause,
  Play,
  Presentation,
  Redo2,
  RefreshCw,
  RotateCcw,
  Share2,
  Undo2,
  type LucideIcon,
} from 'lucide-react'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useChartWords } from '../charts/words'
import { ActionMenu } from '../components/ui/Popover'
import { useToast } from '../components/ui/toast-context'
import { useLocale } from '../i18n/use-locale'
import { useBoard, useFilterOptions } from './board-context'
import { BoardShareDialog } from './BoardShareDialog'
import { asFirstOpened, isChanged } from './choices'
import { DownloadChoice } from './DownloadChoice'
import { hasFigures } from './source'

/** What "Bagikan" offers; the address always carries the present choices. */
export interface ShareInfo {
  title: string
  url: string
  /** Public pages only. */
  shortUrl?: string
  embedCode?: string
}

const BUTTON =
  'header-tip inline-flex size-10 shrink-0 items-center justify-center rounded-full text-ink-muted max-sm:h-11 sm:pointer-coarse:size-11 max-sm:w-auto max-sm:min-w-0 max-sm:flex-1 hover:bg-brand-50 hover:text-brand-700 disabled:opacity-35 disabled:hover:bg-transparent aria-pressed:bg-brand-50 aria-pressed:text-brand-700 aria-expanded:bg-brand-50'

function ToolButton({
  icon: Icon,
  label,
  spinning,
  ...rest
}: {
  icon: LucideIcon
  label: string
  spinning?: boolean
  onClick?: () => void
  disabled?: boolean
  'aria-pressed'?: boolean
}) {
  return (
    <button type="button" {...rest} aria-label={label} data-tip={label} className={BUTTON}>
      <Icon aria-hidden="true" className={`size-[18px] ${spinning ? 'animate-spin' : ''}`} />
    </button>
  )
}

/** The whole screen for the dashboard; the browser's own full screen where it exists. */
function useFullScreen(full: boolean, onFull: (full: boolean) => void) {
  useEffect(() => {
    if (!full) return
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    // Asked for the page, not for the dashboard: dialogs live outside it and stay visible.
    void document.documentElement.requestFullscreen?.().catch(() => undefined)
    const onChange = () => {
      if (!document.fullscreenElement) onFull(false)
    }
    const onKey = (event: KeyboardEvent) => {
      // A window open over the dashboard closes first.
      const window = document.querySelector('[aria-modal]')
      if (event.key === 'Escape' && !window) onFull(false)
    }
    document.addEventListener('fullscreenchange', onChange)
    document.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = overflow
      document.removeEventListener('fullscreenchange', onChange)
      document.removeEventListener('keydown', onKey)
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
    }
  }, [full, onFull])
}

export function Toolbar({
  buttons,
  share,
  actions,
  full,
  onFull,
}: {
  buttons: readonly ToolbarButton[]
  share?: ShareInfo
  actions?: ReactNode
  full: boolean
  onFull: (full: boolean) => void
}) {
  const { t } = useTranslation()
  const board = useBoard()
  const { controls, source, bundle } = board
  const queryClient = useQueryClient()
  const fetching = useIsFetching({ queryKey: ['figures', source.id] }) > 0
  const [sharing, setSharing] = useState(false)
  useFullScreen(full, onFull)
  const has = (button: ToolbarButton) => buttons.includes(button)
  const playKey = bundle.interaction.play_filter
  // On a phone the buttons share the width; more than six would come out under 44 px, so
  // they go in two even rows (eight is the most there can be).
  const shown = [
    has('UNDO'),
    has('REDO'),
    has('RESET'),
    has('PLAY') && Boolean(playKey),
    has('REFRESH'),
    has('DOWNLOAD'),
    has('FULLSCREEN'),
    has('SHARE') && Boolean(share),
  ].filter(Boolean).length
  const rows = shown > 6 ? 'max-sm:grid max-sm:grid-cols-4 max-sm:rounded-3xl max-sm:py-1' : ''
  if (buttons.length === 0 && !actions) return null
  return (
    <div className="ml-auto flex flex-wrap items-center justify-end gap-2 max-sm:w-full">
      {buttons.length > 0 && (
        <div
          role="toolbar"
          aria-label={t('board.toolbar.label')}
          className={`flex items-center rounded-full border border-line bg-surface px-1 shadow-xs max-sm:w-full ${rows}`}
        >
          {has('UNDO') && (
            <ToolButton
              icon={Undo2}
              label={t('board.toolbar.UNDO')}
              onClick={controls.undo}
              disabled={!controls.canUndo}
            />
          )}
          {has('REDO') && (
            <ToolButton
              icon={Redo2}
              label={t('board.toolbar.REDO')}
              onClick={controls.redo}
              disabled={!controls.canRedo}
            />
          )}
          {has('RESET') && (
            <ToolButton
              icon={RotateCcw}
              label={t('board.toolbar.RESET')}
              onClick={controls.reset}
              disabled={!controls.canReset}
            />
          )}
          {has('PLAY') && playKey && <PlayButton filterKey={playKey} waiting={fetching} />}
          {has('REFRESH') && (
            <ToolButton
              icon={RefreshCw}
              label={t('board.toolbar.REFRESH')}
              spinning={fetching}
              onClick={() =>
                void queryClient.invalidateQueries({ queryKey: ['figures', source.id] })
              }
            />
          )}
          {has('DOWNLOAD') && <DownloadMenu />}
          {has('FULLSCREEN') && (
            <ToolButton
              icon={full ? Minimize : Maximize}
              label={full ? t('board.toolbar.leaveFull') : t('board.toolbar.FULLSCREEN')}
              onClick={() => onFull(!full)}
            />
          )}
          {has('SHARE') && share && (
            <ToolButton
              icon={Share2}
              label={t('board.toolbar.SHARE')}
              onClick={() => setSharing(true)}
            />
          )}
        </div>
      )}
      {actions}
      {share && <BoardShareDialog share={share} open={sharing} onClose={() => setSharing(false)} />}
    </div>
  )
}

/** "Putar": steps through the members of one filter like a film, then stops. */
function PlayButton({ filterKey, waiting }: { filterKey: string; waiting: boolean }) {
  const { t } = useTranslation()
  const { bundle, state, controls } = useBoard()
  const options = useFilterOptions(filterKey)
  const [playing, setPlaying] = useState(false)
  const seconds = bundle.interaction.play_seconds ?? 1.5
  const members = hasFigures(options.data)
    ? options.data.rows.map((row) => row.d[0] ?? null).filter((key) => key !== null)
    : []
  const item = findItem(bundle, filterKey)
  const now = item && filterChoice(item, state).values?.[0]
  const at = typeof now === 'string' ? members.indexOf(now) : -1
  const { setFilter } = controls
  const isLast = at >= members.length - 1
  const next = members[at + 1]
  useEffect(() => {
    // The next picture waits until the present one is complete.
    if (!playing || waiting) return
    const timer = window.setTimeout(() => {
      if (next === undefined) setPlaying(false)
      else setFilter(filterKey, { values: [next] }, true)
    }, seconds * 1000)
    return () => window.clearTimeout(timer)
  }, [playing, waiting, next, seconds, filterKey, setFilter])
  return (
    <ToolButton
      icon={playing ? Pause : Play}
      label={playing ? t('board.toolbar.pause') : t('board.toolbar.PLAY')}
      aria-pressed={playing}
      disabled={members.length < 2}
      onClick={() => {
        const first = members[0]
        if (!playing && (at < 0 || isLast) && first !== undefined) {
          setFilter(filterKey, { values: [first] }, true)
        }
        setPlaying(!playing)
      }}
    />
  )
}

function DownloadMenu() {
  const { t } = useTranslation()
  const locale = useLocale()
  const { show } = useToast()
  const board = useBoard()
  const words = useChartWords()
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState(false)
  const [original, setOriginal] = useState(false)
  const changed = isChanged(board)
  const save = useCallback(
    (how: 'png' | 'pdf' | 'xlsx' | 'pptx') => {
      setBusy(true)
      const job = { board: original ? asFirstOpened(board) : board, queryClient, locale, words, t }
      // The slides' library is large, so it is fetched only when someone asks for slides.
      const made =
        how === 'pptx'
          ? import('./save-slides').then(({ saveSlides }) => saveSlides(job))
          : import('./save-board').then(({ saveBoard }) => saveBoard({ how, ...job }))
      void made
        .then(() => board.onDownload?.())
        .catch(() => show(t('board.download.failed'), 'error'))
        .finally(() => setBusy(false))
    },
    [board, original, queryClient, locale, words, t, show],
  )
  const label = t('board.toolbar.DOWNLOAD')
  return (
    <ActionMenu
      label={label}
      rootClass="max-sm:min-w-0 max-sm:flex-1"
      actions={[
        ...(changed
          ? [
              {
                key: 'choice',
                content: <DownloadChoice original={original} onOriginal={setOriginal} />,
              },
            ]
          : []),
        {
          label: t('board.download.png'),
          icon: ImageIcon,
          onSelect: () => save('png'),
          separated: changed,
        },
        { label: t('board.download.pdf'), icon: FileText, onSelect: () => save('pdf') },
        { label: t('board.download.xlsx'), icon: FileSpreadsheet, onSelect: () => save('xlsx') },
        { label: t('board.download.pptx'), icon: Presentation, onSelect: () => save('pptx') },
      ]}
      trigger={(props) => (
        <button
          type="button"
          {...props}
          onClick={() => {
            // What is on the screen comes first, every time the menu opens.
            setOriginal(false)
            props.onClick()
          }}
          disabled={busy}
          aria-label={busy ? t('board.download.busy') : label}
          data-tip={label}
          data-board-download=""
          className={BUTTON}
        >
          {busy ? (
            <LoaderCircle aria-hidden="true" className="size-[18px] animate-spin" />
          ) : (
            <Download aria-hidden="true" className="size-[18px]" />
          )}
        </button>
      )}
    />
  )
}
