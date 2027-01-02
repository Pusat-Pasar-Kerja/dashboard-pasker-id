import { chartQueryFor, offersWholeList, type CanvasItem, type ResultDim } from '@dashboard/shared'
import { useQueryClient } from '@tanstack/react-query'
import {
  ChartColumn,
  EllipsisVertical,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  ListOrdered,
  Maximize2,
  Presentation,
  Table2,
  TriangleAlert,
} from 'lucide-react'
import { useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { CloseButton } from '../components/ui/CloseButton'
import { CardMessage } from '../charts/CardMessage'
import { ChartSkeleton, ChartView } from '../charts/ChartView'
import type { Member } from '../charts/shape'
import { CardTint } from '../charts/theme'
import { useChartWords } from '../charts/words'
import { ActionMenu, type MenuAction, type MenuSetting } from '../components/ui/Popover'
import { useToast } from '../components/ui/toast-context'
import { inLocale, useLocale } from '../i18n/use-locale'
import { apiErrorText } from '../lib/api-errors'
import { figuresQuery, useBoard, useChartAnswer } from './board-context'
import { cardFrame, useCardTint } from './card-look'
import { asFirstOpened, isChanged } from './choices'
import { DownloadChoice } from './DownloadChoice'
import { CanvasSizeContext, NeedsContext } from './measure'
import { Overlay } from './Overlay'
import { SeeAll } from './SeeAll'
import { rowsKey } from './place'
import { hasFigures } from './source'
import { worksheetTitle } from './names'

/** One chart on the canvas with its heading, its menu and its table. */
export function ChartItem({ item }: { item: CanvasItem }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const board = useBoard()
  const words = useChartWords()
  const queryClient = useQueryClient()
  const { show } = useToast()
  const key = item.config.key
  const { bound, answer } = useChartAnswer(key)
  const [asTable, setAsTable] = useState(false)
  const [large, setLarge] = useState(false)
  const [listing, setListing] = useState(false)
  const [original, setOriginal] = useState(false)
  const tint = useCardTint(item)

  const { pick } = board.controls
  const clickable = item.config.click !== false && bound?.worksheet.chart_type !== 'KPI'
  const onPick = useCallback(
    (member: Member, dim: ResultDim) => pick(key, dim.field, dim.grain, member.key),
    [key, pick],
  )
  // What the card puts around a figure (its title, its edges) comes on top of the figure's own.
  const tell = useContext(NeedsContext)
  const phone = useContext(CanvasSizeContext) === 'sm'
  const card = useRef<HTMLElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const onNeed = useCallback(
    (inside: number) => {
      if (!card.current || !body.current) return
      tell(key, card.current.offsetHeight - body.current.offsetHeight + inside)
    },
    [key, tell],
  )
  // A table's own need goes apart: only a narrow screen gives it, and only within reason.
  const onRows = useCallback(
    (inside: number) => {
      if (!card.current || !body.current) return
      // The body's own padding stands between the card and the table, and pixels round.
      const style = getComputedStyle(body.current)
      const padding = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom)
      const around = card.current.offsetHeight - body.current.offsetHeight + padding + 1
      tell(rowsKey(key), inside > 0 ? around + inside : 0)
    },
    [key, tell],
  )
  const click = board.state.clicks[key]
  const selected = useMemo(() => (click ? new Set(click.values) : null), [click])

  if (!bound) return null
  const { worksheet, query } = bound
  const title = worksheetTitle(item, worksheet, locale)
  const subtitle = worksheet.subtitle
    ? inLocale(locale, worksheet.subtitle, worksheet.subtitle_en)
    : null
  const note = worksheet.note ? inLocale(locale, worksheet.note, worksheet.note_en) : null
  const isKpi = worksheet.chart_type === 'KPI'
  const isTable = worksheet.chart_type === 'TABLE'
  const result = hasFigures(answer.data) ? answer.data : null
  const withTitle = item.config.show_title !== false
  // Only where the chart left members out; its pictures and PDF pages stay as they are. Where
  // small groups are hidden there is no list (the server refuses it, data/service.ts).
  const seeAll = Boolean(
    board.source.list &&
    result &&
    query.limit &&
    offersWholeList(worksheet.chart_type, query, worksheet.style) &&
    result.members > query.limit.count &&
    !((result.stamp.people?.min ?? 0) > 0),
  )

  const save = async (how: 'png' | 'csv' | 'xlsx' | 'pptx') => {
    try {
      const from = original ? asFirstOpened(board) : board
      const asked = chartQueryFor(from.bundle, key, from.state)
      // What the screen has already, however old, and otherwise freshly asked.
      const figures =
        asked &&
        (await queryClient.fetchQuery({
          ...figuresQuery(from.source, key, from.state, asked),
          staleTime: Infinity,
        }))
      if (!figures || !hasFigures(figures)) throw new Error('No figures to save')
      const chart = { title, subtitle, worksheet, result: figures }
      const job = { item, chart, board: from, locale, words, t }
      // The slides' library is large, so it is fetched only when someone asks for a slide.
      if (how === 'pptx') await (await import('./save-slides')).saveChartSlides(job)
      else await (await import('./save-chart')).saveChart({ how, ...job })
      board.onDownload?.()
    } catch {
      show(t('board.download.failed'), 'error')
    }
  }
  const disabled = !result && !original
  const actions: (MenuAction | MenuSetting)[] = [
    ...(isKpi || isTable
      ? []
      : [
          {
            label: asTable ? t('board.card.asChart') : t('board.card.asTable'),
            icon: asTable ? ChartColumn : Table2,
            onSelect: () => setAsTable(!asTable),
          },
        ]),
    { label: t('board.card.enlarge'), icon: Maximize2, onSelect: () => setLarge(true) },
    ...(board.downloads && isChanged(board, key)
      ? [
          {
            key: 'choice',
            content: <DownloadChoice chart={key} original={original} onOriginal={setOriginal} />,
            separated: true,
          },
        ]
      : []),
    ...(board.downloads
      ? [
          {
            label: t('board.card.savePicture'),
            icon: ImageIcon,
            onSelect: () => void save('png'),
            disabled,
            separated: true,
          },
          {
            label: t('board.card.saveCsv'),
            icon: FileText,
            onSelect: () => void save('csv'),
            disabled,
          },
          {
            label: t('board.card.saveXlsx'),
            icon: FileSpreadsheet,
            onSelect: () => void save('xlsx'),
            disabled,
          },
          {
            label: t('board.card.savePptx'),
            icon: Presentation,
            onSelect: () => void save('pptx'),
            disabled,
          },
        ]
      : []),
  ]

  const problem = answer.isError
    ? apiErrorText(t, answer.error)
    : answer.data && !hasFigures(answer.data)
      ? t(`board.problem.${answer.data.error}`)
      : null
  const chart = (table: boolean, inCard = false): ReactNode =>
    problem ? (
      <CardMessage
        icon={TriangleAlert}
        body={problem}
        alert
        small={isKpi}
        onNeed={inCard ? onNeed : undefined}
        action={
          <button
            type="button"
            onClick={() => void answer.refetch()}
            className={`inline-flex min-h-9 items-center rounded-lg px-3 text-xs font-semibold text-brand-700 hover:bg-brand-50 pointer-coarse:min-h-11 ${
              isKpi ? '-ml-3' : ''
            }`}
          >
            {t('actions.retry')}
          </button>
        }
      />
    ) : result ? (
      <ChartView
        type={worksheet.chart_type}
        result={result}
        query={query}
        style={worksheet.style}
        palette={worksheet.style.palette ?? board.palette}
        title={title}
        colors={board.colors}
        fieldName={board.fieldName}
        selected={selected}
        onPick={clickable ? onPick : undefined}
        asTable={table}
        busy={answer.isPlaceholderData}
        onNeed={inCard ? onNeed : undefined}
        onRows={inCard ? onRows : undefined}
        natural={inCard && phone}
      />
    ) : (
      <ChartSkeleton />
    )

  const framed = item.config.frame !== false
  const frame = cardFrame(tint)
  return (
    <section
      ref={card}
      aria-label={title}
      aria-busy={answer.isFetching}
      className={`flex h-full flex-col ${
        framed
          ? `rounded-2xl shadow-xs ${frame.className} ${isKpi ? 'px-3 py-2.5 sm:px-4 sm:py-3' : 'p-3.5'}`
          : ''
      }`}
      style={framed ? frame.style : undefined}
    >
      {(withTitle || actions.length > 0) && (
        <header className="flex shrink-0 items-start gap-1">
          {withTitle && (
            <div className="min-w-0 flex-1">
              <h3
                className={`leading-snug font-bold break-words ${
                  isKpi ? 'text-[0.8125rem] text-ink-muted' : 'text-sm text-brand-800'
                }`}
              >
                {title}
              </h3>
              {subtitle && !isKpi && (
                <p className="mt-0.5 text-xs leading-snug text-ink-muted">{subtitle}</p>
              )}
            </div>
          )}
          <span
            className={
              withTitle
                ? '-mt-1.5 -mr-2 shrink-0 pointer-coarse:-mt-2.5 pointer-coarse:-mr-3'
                : 'absolute top-1 right-1 z-10'
            }
          >
            <ActionMenu
              label={t('board.card.menu', { title })}
              actions={actions}
              trigger={(props) => (
                <button
                  type="button"
                  {...props}
                  onClick={() => {
                    setOriginal(false)
                    props.onClick()
                  }}
                  aria-label={t('board.card.menu', { title })}
                  className="inline-flex size-9 items-center justify-center rounded-full text-ink-muted hover:bg-brand-50 hover:text-brand-700 aria-expanded:bg-brand-50 pointer-coarse:size-11"
                >
                  <EllipsisVertical aria-hidden="true" className="size-4" />
                </button>
              )}
            />
          </span>
        </header>
      )}
      <div ref={body} className={`min-h-0 flex-1 ${isKpi ? '' : 'pt-2'}`}>
        {/* Only here: the enlarged view below stands on a plain surface. */}
        <CardTint value={tint}>{chart(asTable, true)}</CardTint>
      </div>
      {seeAll ? (
        <div className="flex shrink-0 items-center gap-2 pt-1.5">
          {note && <p className="min-w-0 flex-1 text-xs leading-snug text-ink-muted">{note}</p>}
          <button
            type="button"
            aria-haspopup="dialog"
            aria-label={t('board.seeAll.openFor', { title })}
            onClick={() => setListing(true)}
            className="-mr-2 ml-auto inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-brand-700 hover:bg-brand-50 pointer-coarse:min-h-11"
          >
            <ListOrdered aria-hidden="true" className="size-4" />
            {t('board.seeAll.open')}
          </button>
        </div>
      ) : (
        note &&
        !isKpi && <p className="shrink-0 pt-1.5 text-xs leading-snug text-ink-muted">{note}</p>
      )}
      {listing && (
        <SeeAll itemKey={key} bound={bound} title={title} onClose={() => setListing(false)} />
      )}
      {large && (
        <LargeView title={title} subtitle={subtitle} onClose={() => setLarge(false)}>
          {(table) => chart(table || isTable)}
        </LargeView>
      )}
    </section>
  )
}

/** The same chart over the whole screen, with its table one click away. */
function LargeView({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string
  subtitle: string | null
  onClose: () => void
  children: (table: boolean) => ReactNode
}) {
  const { t } = useTranslation()
  const [table, setTable] = useState(false)
  const Other = table ? ChartColumn : Table2
  return (
    <Overlay label={title} onClose={onClose} className="flex h-full max-w-7xl flex-col p-4 sm:p-6">
      <header className="flex shrink-0 items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-lg leading-snug font-bold break-words text-brand-800">{title}</h2>
          {subtitle && <p className="text-sm text-ink-muted">{subtitle}</p>}
        </div>
        <button
          type="button"
          onClick={() => setTable(!table)}
          className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg border border-line-strong px-3 text-sm font-semibold hover:bg-neutral-soft"
        >
          <Other aria-hidden="true" className="size-4" />
          <span className="sr-only sm:not-sr-only">
            {table ? t('board.card.asChart') : t('board.card.asTable')}
          </span>
        </button>
        <CloseButton onClick={onClose} />
      </header>
      <div className="min-h-0 flex-1 pt-4">{children(table)}</div>
    </Overlay>
  )
}
