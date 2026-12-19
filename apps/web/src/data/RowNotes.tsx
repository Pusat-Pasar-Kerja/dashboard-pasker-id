import type { LeftOut, UploadPreview } from '@dashboard/shared'
import { ListX, TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLocale } from '../i18n/use-locale'
import { formatNumber } from '../lib/format'

/** Rows of a file that stay behind because they are no data, and rows that may be none. */
export function RowNotes({
  preview,
}: {
  preview: Pick<UploadPreview, 'skipped' | 'summaries' | 'times_counted'>
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { skipped, summaries, times_counted: times } = preview
  const values = ({ rows, labels }: LeftOut) => ({
    count: rows,
    rows: formatNumber(rows, locale),
    names: labels
      .map((label) => (label === '' ? t('data.file.lastRow') : label === '…' ? '…' : `“${label}”`))
      .join(', '),
  })
  return (
    <>
      {skipped.rows > 0 && (
        <div
          role="status"
          className="flex animate-fade-in items-start gap-3 rounded-xl bg-neutral-soft p-4 text-sm"
        >
          <ListX aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-ink-muted" />
          <div className="min-w-0 break-words">
            <p className="font-semibold">{t('data.file.skippedTitle')}</p>
            <p className="mt-1">{t('data.file.skipped', values(skipped))}</p>
          </div>
        </div>
      )}
      {summaries.rows > 0 && (
        <div
          role="status"
          className="flex animate-fade-in items-start gap-3 rounded-xl bg-warning-soft p-4 text-sm text-warning"
        >
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
          <div className="min-w-0 break-words">
            <p className="font-semibold">
              {times > 1 ? t('data.file.timesTitle', { times }) : t('data.file.summariesTitle')}
            </p>
            <p className="mt-1">
              {times > 1
                ? t('data.file.times', { times, names: values(summaries).names })
                : t('data.file.summaries', values(summaries))}
            </p>
          </div>
        </div>
      )}
    </>
  )
}
