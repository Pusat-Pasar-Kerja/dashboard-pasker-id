import {
  TEXT_FIGURE_SHOWS,
  type BundleDataset,
  type BundleWorksheet,
  type DashboardBundle,
  type TextFigure,
  type TextFigureShow,
} from '@dashboard/shared'
import { ArrowLeft, CornerDownLeft, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Overlay } from '../../board/Overlay'
import { figureMark, figureProblem } from '../../board/text-figures'
import { CloseButton } from '../../components/ui/CloseButton'
import { inLocale, useLocale } from '../../i18n/use-locale'

/** What kind of figure a chart gives the sentence; kinds the chart cannot give say why. */
export function FigureKindDialog({
  worksheet,
  dataset,
  onBack,
  onClose,
  onPick,
}: {
  worksheet: BundleWorksheet
  dataset: BundleDataset | undefined
  onBack: () => void
  onClose: () => void
  onPick: (show: TextFigureShow) => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const chart = inLocale(locale, worksheet.title, worksheet.title_en)
  return (
    <Overlay
      label={t('editor.figureKind.title')}
      onClose={onClose}
      className="flex max-h-full max-w-lg flex-col p-5 sm:p-6"
    >
      <header className="flex shrink-0 items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">{t('editor.figureKind.title')}</h2>
          <p className="text-sm break-words text-ink-muted">
            {t('editor.figureKind.lead', { chart })}
          </p>
        </div>
        <CloseButton onClick={onClose} first={false} />
      </header>
      <ul className="mt-3 min-h-0 flex-1 space-y-2 overflow-y-auto">
        {TEXT_FIGURE_SHOWS.map((show, i) => {
          const problem = figureProblem(show, worksheet, dataset)
          return (
            <li key={show}>
              <button
                type="button"
                disabled={problem !== null}
                data-autofocus={i === 0 || undefined}
                onClick={() => onPick(show)}
                className="flex min-h-11 w-full flex-col items-start rounded-xl border border-line px-3 py-2.5 text-left hover:border-brand-300 hover:bg-brand-50 disabled:cursor-not-allowed disabled:border-line disabled:bg-neutral-soft disabled:hover:bg-neutral-soft"
              >
                <span className="text-sm font-semibold">
                  {t(`editor.figureKind.shows.${show}`)}
                </span>
                <span className="text-xs text-ink-muted">
                  {problem
                    ? t(`editor.figureKind.problems.${problem}`)
                    : t(`editor.figureKind.hints.${show}`)}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      <div className="mt-3 shrink-0">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-brand-700 hover:bg-brand-50"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          {t('editor.figureKind.back')}
        </button>
      </div>
    </Overlay>
  )
}

/** The figures of a text: where each comes from, a way to place its mark, and to remove it. */
export function TextFigureList({
  bundle,
  figures,
  text,
  onInsert,
  onRemove,
}: {
  bundle: DashboardBundle
  figures: readonly TextFigure[]
  /** The text of the language being written, to tell which marks it still lacks. */
  text: string
  onInsert: (id: number) => void
  onRemove: (id: number) => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  if (figures.length === 0) return null
  return (
    <section aria-label={t('editor.textItem.figures')} className="space-y-1.5">
      <h3 className="text-xs font-semibold">{t('editor.textItem.figures')}</h3>
      <ul className="space-y-1.5">
        {figures.map((figure) => {
          const worksheet = bundle.worksheets[figure.worksheet_id]
          const mark = figureMark(figure.id)
          const chart = worksheet
            ? inLocale(locale, worksheet.title, worksheet.title_en)
            : t('editor.textItem.figureLost')
          return (
            <li
              key={figure.id}
              className="flex items-center gap-2 rounded-lg border border-line px-2.5 py-1.5"
            >
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold">
                  <code className="font-mono text-brand-700">{mark}</code>{' '}
                  {t(`editor.figureKind.shows.${figure.show}`)}
                </p>
                <p className="text-xs break-words text-ink-muted">{chart}</p>
                {!text.includes(mark) && (
                  <p className="text-xs text-warning">{t('editor.textItem.figureUnplaced')}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => onInsert(figure.id)}
                aria-label={t('editor.textItem.figurePlace', { mark })}
                title={t('editor.textItem.figurePlace', { mark })}
                className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-brand-50 hover:text-brand-700 pointer-coarse:size-11"
              >
                <CornerDownLeft aria-hidden="true" className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => onRemove(figure.id)}
                aria-label={t('editor.textItem.figureRemove', { mark })}
                title={t('editor.textItem.figureRemove', { mark })}
                className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-danger-soft hover:text-danger pointer-coarse:size-11"
              >
                <Trash2 aria-hidden="true" className="size-4" />
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
