import { useTranslation } from 'react-i18next'
import { useChartWords } from '../charts/words'
import { Segments } from '../components/ui/Segments'
import { useLocale } from '../i18n/use-locale'
import { useBoard } from './board-context'
import { asFirstOpened, choicesOf } from './choices'

/**
 * What the downloads under it hold: the reader's choices, or the page as it was first opened
 * (owner, 2 January 2027). While nothing was chosen there is one file, and this stays away.
 */
export function DownloadChoice({
  chart,
  original,
  onOriginal,
}: {
  /** In the menu of one chart; left out for the whole dashboard. */
  chart?: string
  original: boolean
  onOriginal: (original: boolean) => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const words = useChartWords()
  const board = useBoard()
  const chosen = choicesOf(
    { board: original ? asFirstOpened(board) : board, locale, words, t },
    chart ? [board.page] : board.bundle.pages,
    chart,
  ).map((choice) => choice.value)
  const holds = original
    ? [t('board.download.openedHint'), ...chosen]
    : chosen.length > 0
      ? chosen
      : [t('board.download.noFilter')]
  return (
    <div className="p-1">
      <Segments
        label={t('board.download.content')}
        hideLabel
        value={original ? 'ORIGINAL' : 'FILTERED'}
        options={[
          { value: 'FILTERED', label: t('board.download.filtered') },
          { value: 'ORIGINAL', label: t('board.download.original') },
        ]}
        onValue={(value) => onOriginal(value === 'ORIGINAL')}
      />
      <p
        aria-live="polite"
        className="mt-1.5 line-clamp-3 px-1 text-xs leading-snug break-words text-ink-muted"
      >
        {holds.join(' · ')}
      </p>
    </div>
  )
}
