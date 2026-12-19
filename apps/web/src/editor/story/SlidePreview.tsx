import {
  slideDashboard,
  TOOLBAR_BUTTONS,
  type BundleSlide,
  type DashboardBundle,
  type DashboardState,
  type DataStamp,
  type StoryBundle,
} from '@dashboard/shared'
import { Camera, Check, RotateCcw } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { BoardView } from '../../board/BoardView'
import { RichText } from '../../board/RichText'
import type { BoardSource } from '../../board/source'
import { sameChoices } from '../../board/state-url'
import { slideName } from '../../board/names'
import { useBoardState } from '../../board/use-board-state'
import { Button } from '../../components/ui/Button'
import { inLocale, useLocale } from '../../i18n/use-locale'
import { choicesIn } from './model'

/** One part of the story as its readers will see it; the view it opens with is chosen here. */
export function SlidePreview(props: {
  story: StoryBundle
  slide: BundleSlide
  source: BoardSource
  stamps: Record<string, DataStamp>
  onKeep: (state: DashboardState) => void
}) {
  const { story, slide } = props
  const bundle = useMemo(() => slideDashboard(story, slide.key), [story, slide.key])
  return bundle ? <Live {...props} bundle={bundle} /> : null
}

function Live({
  story,
  slide,
  source,
  stamps,
  onKeep,
  bundle,
}: Parameters<typeof SlidePreview>[0] & { bundle: DashboardBundle }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { state, controls } = useBoardState(bundle, slide.state)
  const first = bundle.pages[0]?.key
  const page = state.page === first ? undefined : state.page
  const kept = sameChoices(state, slide.state) && page === slide.state.page
  const choices = choicesIn(slide.state)
  return (
    <div className="space-y-3">
      <div
        className={`flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border px-4 py-2.5 text-sm ${
          kept ? 'border-line bg-surface' : 'border-brand-300 bg-brand-50'
        }`}
      >
        <p role="status" className="min-w-0 flex-1 text-ink-muted">
          {kept
            ? choices > 0
              ? t('editor.story.keptChoices')
              : t('editor.story.keptPlain')
            : t('editor.story.changed')}
        </p>
        {!kept && (
          <span className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              icon={RotateCcw}
              onClick={() => controls.replace(slide.state)}
            >
              {t('editor.story.back')}
            </Button>
            <Button
              icon={Camera}
              onClick={() =>
                onKeep({
                  filters: state.filters,
                  clicks: state.clicks,
                  ...(page && { page }),
                })
              }
            >
              {t('editor.story.keep')}
            </Button>
          </span>
        )}
        {kept && choices > 0 && (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-success">
            <Check aria-hidden="true" className="size-4" />
            {t('editor.story.stored')}
          </span>
        )}
      </div>
      <div className="rounded-2xl border border-line bg-surface px-5 py-4 shadow-xs">
        <h2 className="text-lg leading-snug font-bold break-words text-brand-800">
          {slideName(story, slide, locale)}
        </h2>
        {slide.narrative ? (
          <div className="mt-1.5 max-w-5xl text-sm leading-relaxed">
            <RichText text={inLocale(locale, slide.narrative, slide.narrative_en)} />
          </div>
        ) : (
          <p className="mt-1 text-sm text-ink-muted italic">{t('editor.story.noNarrative')}</p>
        )}
      </div>
      <BoardView
        bundle={bundle}
        state={state}
        controls={controls}
        source={source}
        stamps={stamps}
        toolbar={TOOLBAR_BUTTONS.filter(
          (button) =>
            button !== 'SHARE' && (button !== 'PLAY' || Boolean(bundle.interaction.play_filter)),
        )}
        downloads={false}
        heading={2}
        compact
      />
    </div>
  )
}
