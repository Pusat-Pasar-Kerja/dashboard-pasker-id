import { formatDay, formatWib, NO_VALUE, type DatasetListItem } from '@dashboard/shared'
import { CalendarDays, ChartColumn, Clock, Rows3, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLocale } from '../../i18n/use-locale'
import { formatNumber } from '../../lib/format'

/** The four things people want to know first, always in the same place. */
export function Facts({ dataset }: { dataset: DatasetListItem }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const facts: { icon: LucideIcon; label: string; value: string }[] = [
    {
      icon: Rows3,
      label: t('data.list.rows'),
      value: dataset.row_count === null ? NO_VALUE : formatNumber(dataset.row_count, locale),
    },
    {
      icon: CalendarDays,
      label: t('data.list.asOf'),
      value: formatDay(dataset.stamp.as_of, locale),
    },
    {
      icon: Clock,
      label: t('data.list.refreshed'),
      value: formatWib(dataset.stamp.refreshed_at, locale),
    },
    {
      icon: ChartColumn,
      label: t('data.list.used'),
      value: t('data.list.usedBy', { count: dataset.worksheet_count }),
    },
  ]
  return (
    <dl className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
      {facts.map(({ icon: Icon, label, value }) => (
        <div
          key={label}
          className="flex h-full min-w-0 items-start gap-3 rounded-xl border border-line bg-surface p-3 shadow-xs sm:p-4"
        >
          <span className="hidden size-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700 sm:inline-flex">
            <Icon aria-hidden="true" className="size-4.5" />
          </span>
          <div className="min-w-0">
            <dt className="text-xs text-ink-muted">{label}</dt>
            <dd className="mt-0.5 text-sm font-semibold break-words tabular-nums">{value}</dd>
          </div>
        </div>
      ))}
    </dl>
  )
}
