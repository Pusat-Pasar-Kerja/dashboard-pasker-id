import {
  filtersFor,
  formatDay,
  formatWib,
  type CanvasItem,
  type ToolbarButton,
} from '@dashboard/shared'
import { Database, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { memberText } from '../charts/shape'
import { useChartWords } from '../charts/words'
import { useExitRef } from '../components/ui/exit'
import { inLocale, useLocale } from '../i18n/use-locale'
import { BoardContext, useBoard } from './board-context'
import { Canvas } from './Canvas'
import { ChartItem } from './ChartItem'
import { FilterItem } from './FilterItem'
import { ButtonItem, ImageItem, TextItem } from './SmallItems'
import { Toolbar, type ShareInfo } from './Toolbar'
import { useBoardValue } from './use-board-value'

export function ItemView({ item }: { item: CanvasItem }) {
  switch (item.type) {
    case 'WORKSHEET':
      return <ChartItem item={item} />
    case 'FILTER':
      return <FilterItem item={item} />
    case 'TEXT':
      return <TextItem item={item} />
    case 'IMAGE':
      return <ImageItem item={item} />
    case 'BUTTON':
      return <ButtonItem item={item} />
  }
}

/** A dashboard as its readers see it: public page, internal page, iframe and slide alike. */
export function BoardView({
  toolbar,
  share,
  actions,
  heading = 1,
  compact = false,
  bannerUrl,
  ...parts
}: Parameters<typeof useBoardValue>[0] & {
  toolbar: readonly ToolbarButton[]
  share?: ShareInfo
  /** Extra buttons beside the toolbar (change, publish). */
  actions?: ReactNode
  /** Level of the title on its page. */
  heading?: 1 | 2
  /** In a slide: without title, sources and page background. */
  compact?: boolean
  bannerUrl?: string | null
}) {
  const board = useBoardValue(parts)
  const [full, setFull] = useState(false)
  const pageRef = useExitRef<HTMLDivElement>({ overlay: true })
  if (!board) return null
  const { bundle, page } = board
  const others = filtersFor(bundle, page).filter((item) => !page.items.includes(item))
  return (
    <BoardContext value={board}>
      <div
        data-board=""
        className={full ? 'fixed inset-0 z-40 overflow-y-auto bg-canvas p-3 sm:p-5' : 'relative'}
      >
        <div className="relative space-y-3">
          {!compact && <BoardHeader heading={heading} bannerUrl={bannerUrl} />}
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 empty:hidden">
            <PageTabs />
            <Toolbar
              buttons={toolbar}
              share={share}
              actions={actions}
              full={full}
              onFull={setFull}
            />
          </div>
          {others.length > 0 && (
            <div className="flex flex-wrap gap-3 rounded-2xl border border-line bg-surface p-3.5 shadow-xs">
              {others.map((item) => (
                <FilterItem key={item.config.key} item={item} inline />
              ))}
            </div>
          )}
          <ClickChips />
          <div key={page.key} ref={pageRef} className="animate-page-in">
            <Canvas bundle={bundle} items={page.items}>
              {(item) => <ItemView item={item} />}
            </Canvas>
          </div>
          {!compact && <Sources />}
        </div>
      </div>
    </BoardContext>
  )
}

function BoardHeader({ heading, bannerUrl }: { heading: 1 | 2; bannerUrl?: string | null }) {
  const locale = useLocale()
  const { bundle } = useBoard()
  const style = bundle.theme.header ?? 'BANNER'
  const title = inLocale(locale, bundle.title, bundle.title_en)
  const description = bundle.description
    ? inLocale(locale, bundle.description, bundle.description_en)
    : null
  const Title = heading === 1 ? 'h1' : 'h2'
  if (style === 'NONE') return <Title className="sr-only">{title}</Title>
  if (style === 'PLAIN') {
    return (
      <header>
        <Title className="text-xl leading-tight font-bold break-words text-brand-800 sm:text-2xl">
          {title}
        </Title>
        {description && (
          <p className="mt-1 max-w-5xl text-sm text-pretty whitespace-pre-line text-ink-muted">
            {description}
          </p>
        )}
      </header>
    )
  }
  return (
    <header className="board-banner relative overflow-hidden rounded-2xl px-5 py-4 text-white shadow-sm sm:px-7 sm:py-5">
      {bannerUrl && (
        <>
          <img src={bannerUrl} alt="" className="absolute inset-0 size-full object-cover" />
          <span aria-hidden="true" className="board-banner-shade absolute inset-0" />
        </>
      )}
      <div className="relative">
        <Title className="text-xl leading-tight font-extrabold tracking-tight break-words sm:text-2xl">
          {title}
        </Title>
        {description && (
          <p className="mt-1 max-w-5xl text-sm leading-relaxed text-pretty whitespace-pre-line text-white/90">
            {description}
          </p>
        )}
      </div>
    </header>
  )
}

function PageTabs() {
  const { t } = useTranslation()
  const locale = useLocale()
  const { bundle, page, controls } = useBoard()
  if (bundle.pages.length < 2) return null
  return (
    <nav aria-label={t('board.pages')} className="max-w-full overflow-x-auto">
      <ul className="flex gap-1 rounded-full border border-line bg-surface p-1 shadow-xs">
        {bundle.pages.map((item) => {
          const active = item.key === page.key
          return (
            <li key={item.key}>
              <button
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => controls.goPage(item.key)}
                className={`inline-flex min-h-9 items-center rounded-full px-4 text-sm font-semibold whitespace-nowrap ${
                  active ? 'bg-brand-700 text-white' : 'text-ink hover:bg-brand-50'
                }`}
              >
                {inLocale(locale, item.title, item.title_en)}
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

/** What was clicked in a chart and now filters the rest, each with its own way out. */
function ClickChips() {
  const { t } = useTranslation()
  const locale = useLocale()
  const words = useChartWords()
  const { bundle, state, controls } = useBoard()
  const clicks = Object.entries(state.clicks)
  if (clicks.length === 0) return null
  const fields = Object.values(bundle.datasets).flatMap((d) => Object.values(d.fields))
  return (
    <div role="status" className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-ink-muted">{t('board.picked')}</span>
      {clicks.map(([key, click]) => {
        const field = fields.find((f) => f.id === click.field)
        if (!field) return null
        const dim = { type: field.type, grain: click.grain ?? null }
        const text = `${inLocale(locale, field.label, field.label_en)}: ${click.values
          .map((value) => memberText(dim, value, locale, words))
          .join(', ')}`
        return (
          <button
            key={key}
            type="button"
            onClick={() => controls.clearPick(key)}
            aria-label={t('board.unpick', { name: text })}
            className="inline-flex min-h-9 animate-pop-in items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 py-1 pr-2 pl-3 text-left font-semibold text-brand-800 hover:border-brand-500"
          >
            {text}
            <X aria-hidden="true" className="size-4 shrink-0" />
          </button>
        )
      })}
    </div>
  )
}

/** Where the figures come from and how old they are: always in sight. */
export function Sources() {
  const { t } = useTranslation()
  const locale = useLocale()
  const { bundle, stamps } = useBoard()
  const used = new Set(Object.values(bundle.worksheets).map((w) => w.dataset_id))
  const list = Object.values(bundle.datasets).filter((d) => used.has(d.id))
  if (list.length === 0) return null
  return (
    <footer className="rounded-2xl border border-line bg-surface px-4 py-3 text-xs leading-relaxed text-ink-muted">
      <ul className="space-y-1">
        {list.map((dataset) => {
          const stamp = stamps[dataset.id]
          return (
            <li key={dataset.id} className="flex items-start gap-2">
              <Database aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
              <span className="min-w-0 break-words">
                <span className="font-semibold text-ink">
                  {inLocale(locale, dataset.name, dataset.name_en)}
                </span>
                {' · '}
                {t('board.source', {
                  source: inLocale(locale, dataset.source_label, dataset.source_label_en),
                })}
                {stamp?.as_of && (
                  <>
                    {' · '}
                    {t('board.asOf', { date: formatDay(stamp.as_of, locale, true) })}
                  </>
                )}
                {stamp?.refreshed_at && (
                  <>
                    {' · '}
                    {t('board.refreshed', { time: formatWib(stamp.refreshed_at, locale) })}
                  </>
                )}
              </span>
            </li>
          )
        })}
      </ul>
    </footer>
  )
}
