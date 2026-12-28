import type { BundleField } from '@dashboard/shared'
import { Info } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Popover } from '../components/ui/Popover'
import { inLocale, useLocale } from '../i18n/use-locale'
import { useBoard } from './board-context'

/**
 * The (i) beside a filter or a column heading: what the column means, in its editor's words.
 * Visitors get it only where "Tampilkan ke Pembaca" is on, because the server leaves the other
 * descriptions out of public pages; the editor's draft also shows the formula of a calculated
 * column, so whoever lays the page out knows what a filter counts (owner, 28 December 2026).
 */
export function FieldInfo({
  field,
  name,
}: {
  field: BundleField | null | undefined
  name: string
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { source } = useBoard()
  if (!field) return null
  const draft = source.place.kind === 'DRAFT'
  const about = field.description ? inLocale(locale, field.description, field.description_en) : ''
  const formula = draft ? (field.formula_text ?? '') : ''
  if (!about && !formula) return null
  const label = t('board.info.label', { name })
  return (
    <Popover
      label={label}
      className="w-72"
      trigger={(props) => (
        <button
          type="button"
          {...props}
          aria-label={label}
          title={label}
          className="relative inline-flex size-5 shrink-0 items-center justify-center rounded-full pointer-coarse:after:absolute pointer-coarse:after:-inset-3 pointer-coarse:after:content-[''] text-ink-muted hover:bg-brand-50 hover:text-brand-800 focus-visible:text-brand-800"
        >
          <Info aria-hidden="true" className="size-3.5" />
        </button>
      )}
    >
      {() => (
        <div className="space-y-2 px-2 py-1.5 text-sm leading-5 font-normal text-ink">
          {about ? (
            <p className="break-words whitespace-pre-line">{about}</p>
          ) : (
            <p className="text-ink-muted">{t('board.info.none')}</p>
          )}
          {formula && (
            <div>
              <p className="text-xs font-semibold text-ink-muted">{t('board.info.formula')}</p>
              <code className="mt-0.5 block rounded-md bg-canvas px-2 py-1 font-mono text-xs break-words whitespace-pre-wrap">
                {formula}
              </code>
            </div>
          )}
          {draft && about && field.description_public !== true && (
            <p className="text-xs text-ink-muted">{t('board.info.membersOnly')}</p>
          )}
        </div>
      )}
    </Popover>
  )
}
