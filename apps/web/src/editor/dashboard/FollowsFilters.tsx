import { filtersFor, type DashboardBundle } from '@dashboard/shared'
import { useTranslation } from 'react-i18next'
import { inLocale, useLocale } from '../../i18n/use-locale'
import { Check } from '../controls'
import type { Change } from './ItemPanel'
import { changeConfig } from './model'

/** The filters of a page that one chart or table follows; a filter of other data cannot. */
export function FollowsFilters({
  bundle,
  pageKey,
  itemKey,
  datasetId,
  onDraft,
}: {
  bundle: DashboardBundle
  pageKey: string
  itemKey: string
  datasetId: string
  onDraft: Change
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const page = bundle.pages.find((p) => p.key === pageKey)
  const filters = page ? filtersFor(bundle, page) : []
  if (filters.length === 0) return null
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="mb-1 text-xs font-semibold">{t('editor.item.follows')}</legend>
      {filters.map((filter) => {
        const target = filter.config.targets?.find((x) => x.dataset === datasetId)
        const first = filter.config.targets?.[0]
        const field = first && bundle.datasets[first.dataset]?.fields[first.field]
        const label =
          inLocale(locale, filter.config.title ?? '', filter.config.title_en) ||
          (field ? inLocale(locale, field.label, field.label_en) : filter.config.key)
        const excluded = filter.config.exclude?.includes(itemKey) ?? false
        return (
          <Check
            key={filter.config.key}
            label={label}
            hint={target ? undefined : t('editor.item.otherData')}
            disabled={!target}
            checked={Boolean(target) && !excluded}
            onValue={(on) =>
              onDraft((now) => {
                const list = filter.config.exclude ?? []
                const exclude = on ? list.filter((key) => key !== itemKey) : [...list, itemKey]
                return changeConfig(now, filter.config.key, {
                  exclude: exclude.length > 0 ? exclude : undefined,
                })
              })
            }
          />
        )
      })}
    </fieldset>
  )
}
