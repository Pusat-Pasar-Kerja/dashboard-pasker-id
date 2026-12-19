import type { DatasetDetail } from '@dashboard/shared'
import { CircleX, Hand, LoaderCircle, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/ui/Button'
import { serverText } from '../../lib/api-errors'

/** What is going on with the figures, when it is not simply "all well". */
export function StateBanner({
  dataset,
  onOpen,
}: {
  dataset: DatasetDetail
  /** Go to the tab where it can be solved; null when that tab is open. */
  onOpen: (() => void) | null
}) {
  const { t } = useTranslation()
  const { latest } = dataset
  const review = onOpen && (
    <Button variant="secondary" onClick={onOpen}>
      {t('data.banner.review')}
    </Button>
  )
  if (latest?.status_code === 'RUNNING') {
    return (
      <Banner
        icon={LoaderCircle}
        spin
        tone="bg-info-soft text-info"
        title={t('data.banner.reading')}
        body={t('data.banner.readingBody')}
      />
    )
  }
  if (dataset.attention === 'HELD' && onOpen) {
    return (
      <Banner
        icon={Hand}
        tone="bg-warning-soft text-warning"
        title={t('data.banner.held')}
        body={t('data.banner.heldBody')}
        action={review}
      />
    )
  }
  if (dataset.attention === 'FAILED') {
    return (
      <Banner
        icon={CircleX}
        tone="bg-danger-soft text-danger"
        title={t('data.banner.failed')}
        body={
          <>
            {serverText(t, latest?.error_message) ?? t('errors.INTERNAL_ERROR')}{' '}
            {dataset.row_count === null ? t('data.banner.noFigures') : t('data.banner.oldFigures')}
          </>
        }
        action={review}
      />
    )
  }
  return null
}

function Banner({
  icon: Icon,
  tone,
  title,
  body,
  action,
  spin = false,
}: {
  icon: LucideIcon
  tone: string
  title: string
  body: ReactNode
  action?: ReactNode
  spin?: boolean
}) {
  return (
    <div
      role="status"
      className={`mb-5 flex animate-fade-in flex-col gap-3 rounded-xl p-4 sm:flex-row sm:items-center sm:justify-between ${tone}`}
    >
      <div className="flex min-w-0 items-start gap-3">
        <Icon
          aria-hidden="true"
          className={`mt-0.5 size-5 shrink-0 ${spin ? 'animate-spin' : ''}`}
        />
        <div className="min-w-0 text-sm">
          <p className="font-semibold">{title}</p>
          <p className="mt-0.5 break-words">{body}</p>
        </div>
      </div>
      {action}
    </div>
  )
}
