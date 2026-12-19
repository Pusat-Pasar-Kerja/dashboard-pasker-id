import type {
  CanvasItem,
  BundleWorksheet,
  StoryBundle,
  Locale,
  BundleSlide,
} from '@dashboard/shared'
import { inLocale, useLocale } from '../i18n/use-locale'
import { useBoard } from './board-context'

export function worksheetTitle(item: CanvasItem, worksheet: BundleWorksheet, locale: 'id' | 'en') {
  return item.config.title
    ? inLocale(locale, item.config.title, item.config.title_en)
    : inLocale(locale, worksheet.title, worksheet.title_en)
}
/** Name of a filter: its own heading, or the name of its field. */
export function useFilterTitle(item: CanvasItem): string {
  const locale = useLocale()
  const { bundle } = useBoard()
  if (item.config.title) return inLocale(locale, item.config.title, item.config.title_en)
  const target = item.config.targets?.[0]
  const field = target && bundle.datasets[target.dataset]?.fields[target.field]
  return field ? inLocale(locale, field.label, field.label_en) : ''
}
/** The title of a part, or the name of what it shows. */
export function slideName(story: StoryBundle, slide: BundleSlide, locale: Locale): string {
  if (slide.title) return inLocale(locale, slide.title, slide.title_en)
  const shown = slide.dashboard_id
    ? story.dashboards[slide.dashboard_id]
    : slide.worksheet_id
      ? story.worksheets[slide.worksheet_id]
      : undefined
  if (!shown) return ''
  return shown.kind === 'WORKSHEET'
    ? inLocale(locale, shown.worksheet.title, shown.worksheet.title_en)
    : inLocale(locale, shown.title, shown.title_en)
}
