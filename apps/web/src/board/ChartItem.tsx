import type { CanvasItem, ResultDim } from '@dashboard/shared'
import {
  ChartColumn,
  EllipsisVertical,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Maximize2,
  Table2,
  TriangleAlert,
  X,
} from 'lucide-react'
import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ChartSkeleton, ChartView } from '../charts/ChartView'
import type { Member } from '../charts/shape'
import { useChartWords } from '../charts/words'
import { ActionMenu, type MenuAction } from '../components/ui/Popover'
import { useToast } from '../components/ui/toast-context'
import { inLocale, useLocale } from '../i18n/use-locale'
import { apiErrorText } from '../lib/api-errors'
import { useBoard, useChartAnswer } from './board-context'
import { Overlay } from './Overlay'
import { hasFigures } from './source'
import { worksheetTitle } from './names'

/** One chart on the canvas with its heading, its menu and its table. */
export function ChartItem({ item }: { item: CanvasItem }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const board = useBoard()
  const words = useChartWords()
  const { show } = useToast()
  const key = item.config.key
  const { bound, answer } = useChartAnswer(key)
  const [asTable, setAsTable] = useState(false)
  const [large, setLarge] = useState(false)

  const { pick } = board.controls
  const clickable = item.config.click !== false && bound?.worksheet.chart_type !== 'KPI'
  const onPick = useCallback(
    (member: Member, dim: ResultDim) => pick(key, dim.field, dim.grain, member.key),
    [key, pick],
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

  const save = (how: 'png' | 'csv' | 'xlsx') => {
    if (!result) return
    void import('./save-chart')
      .then(({ saveChart }) =>
        saveChart({
          how,
          title,
          subtitle,
          worksheet,
          result,
          board,
          locale,
          words,
          t,
        }),
      )
      .then(() => board.onDownload?.())
      .catch(() => show(t('board.download.failed'), 'error'))
  }
  const actions: MenuAction[] = [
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
    ...(board.downloads
      ? [
          {
            label: t('board.card.savePicture'),
            icon: ImageIcon,
            onSelect: () => save('png'),
            disabled: !result,
            separated: true,
          },
          {
            label: t('board.card.saveCsv'),
            icon: FileText,
            onSelect: () => save('csv'),
            disabled: !result,
          },
          {
            label: t('board.card.saveXlsx'),
            icon: FileSpreadsheet,
            onSelect: () => save('xlsx'),
            disabled: !result,
          },
        ]
      : []),
  ]

  const problem = answer.isError
    ? apiErrorText(t, answer.error)
    : answer.data && !hasFigures(answer.data)
      ? t(`board.problem.${answer.data.error}`)
      : null
  const chart = (table: boolean): ReactNode =>
    problem ? (
      <Problem text={problem} onRetry={() => void answer.refetch()} />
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
      />
    ) : (
      <ChartSkeleton />
    )

  return (
    <section
      aria-label={title}
      aria-busy={answer.isFetching}
      className={`flex h-full flex-col ${
        item.config.frame === false
          ? ''
          : `rounded-2xl border border-line bg-surface shadow-xs ${isKpi ? 'px-4 py-3' : 'p-3.5'}`
      }`}
    >
      {(withTitle || actions.length > 0) && (
        <header className="flex shrink-0 items-start gap-1">
          {withTitle && (
            <div className="min-w-0 flex-1">
              <h3
                className={`leading-snug font-bold break-words ${
                  isKpi ? 'text-[13px] text-ink-muted' : 'text-sm text-brand-800'
                }`}
              >
                {title}
              </h3>
              {subtitle && !isKpi && (
                <p className="mt-0.5 text-xs leading-snug text-ink-muted">{subtitle}</p>
              )}
            </div>
          )}
          <span className={withTitle ? '-mt-1.5 -mr-2 shrink-0' : 'absolute top-1 right-1 z-10'}>
            <ActionMenu
              label={t('board.card.menu', { title })}
              actions={actions}
              trigger={(props) => (
                <button
                  type="button"
                  {...props}
                  aria-label={t('board.card.menu', { title })}
                  className="inline-flex size-9 items-center justify-center rounded-full text-ink-muted hover:bg-brand-50 hover:text-brand-700 aria-expanded:bg-brand-50"
                >
                  <EllipsisVertical aria-hidden="true" className="size-4" />
                </button>
              )}
            />
          </span>
        </header>
      )}
      <div className={`min-h-0 flex-1 ${isKpi ? '' : 'pt-2'}`}>{chart(asTable)}</div>
      {note && !isKpi && (
        <p className="shrink-0 pt-1.5 text-xs leading-snug text-ink-muted">{note}</p>
      )}
      {large && (
        <LargeView title={title} subtitle={subtitle} onClose={() => setLarge(false)}>
          {(table) => chart(table || isTable)}
        </LargeView>
      )}
    </section>
  )
}

function Problem({ text, onRetry }: { text: string; onRetry: () => void }) {
  const { t } = useTranslation()
  return (
    <div
      role="alert"
      className="flex h-full flex-col items-center justify-center gap-1.5 text-center"
    >
      <TriangleAlert aria-hidden="true" className="size-6 text-warning" />
      <p className="max-w-xs text-xs text-ink-muted">{text}</p>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex min-h-9 items-center rounded-lg px-3 text-xs font-semibold text-brand-700 hover:bg-brand-50"
      >
        {t('actions.retry')}
      </button>
    </div>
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
        <button
          type="button"
          data-autofocus
          onClick={onClose}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-neutral-soft"
        >
          <X aria-hidden="true" className="size-5" />
          <span className="sr-only">{t('actions.close')}</span>
        </button>
      </header>
      <div className="min-h-0 flex-1 pt-4">{children(table)}</div>
    </Overlay>
  )
}
