import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from './Button'
import { useExitRef } from './exit'

/** A select inside the bar, as high as its buttons. */
export const BULK_SELECT =
  'min-h-11 rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink focus:border-brand-600'

/** Bar shown while rows are selected: how many, the actions, and "clear selection". */
export function BulkBar({
  count,
  onClear,
  children,
}: {
  count: number
  onClear: () => void
  children: ReactNode
}) {
  const { t } = useTranslation()
  const exitRef = useExitRef<HTMLDivElement>()
  if (count === 0) return null
  return (
    <div
      ref={exitRef}
      role="region"
      aria-label={t('bulk.selected', { count })}
      className="sticky top-2 z-20 mb-4 flex animate-fade-in flex-wrap items-center gap-2 rounded-xl border border-brand-200 bg-brand-50 p-3 shadow-sm"
    >
      <span className="mr-auto text-sm font-semibold text-brand-800">
        {t('bulk.selected', { count })}
      </span>
      {children}
      <Button variant="ghost" icon={X} onClick={onClear}>
        {t('bulk.clear')}
      </Button>
    </div>
  )
}
