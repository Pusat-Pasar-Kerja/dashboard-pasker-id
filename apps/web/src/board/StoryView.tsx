import {
  slideDashboard,
  type DashboardState,
  type DataStamp,
  type StoryBundle,
  type ToolbarButton,
} from '@dashboard/shared'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useExitRef } from '../components/ui/exit'
import { inLocale, useLocale } from '../i18n/use-locale'
import { BoardView } from './BoardView'
import { RichText } from './RichText'
import type { BoardSource } from './source'
import type { ShareInfo } from './Toolbar'
import { useBoardState } from './use-board-state'
import { slideName } from './names'

/** A data story: one point at a time, each with its own chart or dashboard. */
export function StoryView({
  story,
  stamps,
  sourceFor,
  slide,
  onSlide,
  toolbar,
  share,
  actions,
  downloads,
  onDownload,
}: {
  story: StoryBundle
  stamps: Record<string, DataStamp>
  sourceFor: (slide: string) => BoardSource
  /** Key of the part on screen. */
  slide: string | undefined
  onSlide: (key: string) => void
  toolbar: readonly ToolbarButton[]
  share?: ShareInfo
  actions?: ReactNode
  downloads: boolean
  onDownload?: () => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const at = Math.max(
    0,
    story.slides.findIndex((s) => s.key === slide),
  )
  const current = story.slides[at]
  const total = story.slides.length
  const nav = useRef<HTMLOListElement>(null)
  const go = (index: number) => {
    const next = story.slides[index]
    if (next) onSlide(next.key)
  }
  useEffect(() => {
    nav.current
      ?.querySelector('[aria-current]')
      ?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [at])
  const source = useMemo(() => sourceFor(current?.key ?? ''), [sourceFor, current?.key])
  if (!current) return null
  const title = inLocale(locale, story.title, story.title_en)
  // my-0.5 matches the room the list of slides keeps for its focus ring: one height for all.
  const arrow =
    'my-0.5 inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line-strong bg-surface px-4 text-sm font-semibold text-brand-700 shadow-xs hover:bg-brand-50 disabled:opacity-40'
  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-xl leading-tight font-bold break-words text-brand-800 sm:text-2xl">
          {title}
        </h1>
        {story.description && (
          <p className="mt-1 max-w-4xl text-sm whitespace-pre-line text-ink-muted">
            {inLocale(locale, story.description, story.description_en)}
          </p>
        )}
      </header>
      <nav aria-label={t('board.story.slides')} className="flex items-stretch gap-2">
        <button
          type="button"
          className={arrow}
          disabled={at === 0}
          onClick={() => go(at - 1)}
          aria-label={t('board.story.previous')}
        >
          <ChevronLeft aria-hidden="true" className="size-4" />
          <span className="hidden sm:inline">{t('board.story.previous')}</span>
        </button>
        <ol
          ref={nav}
          className="flex min-w-0 flex-1 snap-x gap-2 overflow-x-auto p-0.5"
          onKeyDown={(event) => {
            const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
            if (!step) return
            event.preventDefault()
            go(at + step)
            const buttons = event.currentTarget.querySelectorAll('button')
            buttons[Math.max(0, Math.min(total - 1, at + step))]?.focus()
          }}
        >
          {story.slides.map((s, i) => {
            const active = i === at
            const name = slideName(story, s, locale)
            return (
              <li key={s.key} className="min-w-52 flex-1 snap-center">
                <button
                  type="button"
                  aria-current={active ? 'step' : undefined}
                  aria-label={t('board.story.slide', { at: i + 1, total, title: name })}
                  onClick={() => go(i)}
                  className={`flex h-full min-h-11 w-full items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs leading-snug font-semibold ${
                    active
                      ? 'border-brand-700 bg-brand-700 text-white'
                      : 'border-line-strong bg-surface text-ink hover:border-brand-500 hover:bg-brand-50'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`inline-flex size-6 shrink-0 items-center justify-center rounded-full text-[0.6875rem] font-bold ${
                      active ? 'bg-white/20' : 'bg-brand-50 text-brand-700'
                    }`}
                  >
                    {i + 1}
                  </span>
                  <span className="line-clamp-3 break-words">{name}</span>
                </button>
              </li>
            )
          })}
        </ol>
        <button
          type="button"
          className={arrow}
          disabled={at === total - 1}
          onClick={() => go(at + 1)}
          aria-label={t('board.story.next')}
        >
          <span className="hidden sm:inline">{t('board.story.next')}</span>
          <ChevronRight aria-hidden="true" className="size-4" />
        </button>
      </nav>
      <Slide
        key={current.key}
        story={story}
        slideKey={current.key}
        stamps={stamps}
        source={source}
        toolbar={toolbar}
        share={share}
        actions={actions}
        downloads={downloads}
        onDownload={onDownload}
      />
    </div>
  )
}

function Slide({
  story,
  slideKey,
  ...parts
}: {
  story: StoryBundle
  slideKey: string
  stamps: Record<string, DataStamp>
  source: BoardSource
  toolbar: readonly ToolbarButton[]
  share?: ShareInfo
  actions?: ReactNode
  downloads: boolean
  onDownload?: () => void
}) {
  const bundle = useMemo(() => slideDashboard(story, slideKey), [story, slideKey])
  return bundle ? <SlideBoard bundle={bundle} story={story} slideKey={slideKey} {...parts} /> : null
}

function SlideBoard({
  bundle,
  story,
  slideKey,
  ...parts
}: Parameters<typeof Slide>[0] & {
  bundle: NonNullable<ReturnType<typeof slideDashboard>>
}) {
  const locale = useLocale()
  const slide = story.slides.find((s) => s.key === slideKey)
  const [start] = useState<DashboardState>(() => slide?.state ?? { filters: {}, clicks: {} })
  const { state, controls } = useBoardState(bundle, start, undefined, start)
  const ref = useExitRef<HTMLDivElement>({ overlay: true })
  if (!slide) return null
  return (
    <div ref={ref} className="animate-page-in space-y-3">
      <div className="rounded-2xl border border-line bg-surface px-5 py-4 shadow-xs">
        <h2 className="text-lg leading-snug font-bold break-words text-brand-800">
          {slideName(story, slide, locale)}
        </h2>
        {slide.narrative && (
          <div className="mt-1.5 max-w-5xl text-sm leading-relaxed">
            <RichText text={inLocale(locale, slide.narrative, slide.narrative_en)} />
          </div>
        )}
      </div>
      <BoardView {...parts} bundle={bundle} state={state} controls={controls} heading={2} compact />
    </div>
  )
}
