import type { StoryBundle } from '@dashboard/shared'
import { ChartColumn, Copy, LayoutDashboard, Plus, Replace } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { slideName } from '../../board/names'
import { Button } from '../../components/ui/Button'
import { useLocale } from '../../i18n/use-locale'
import { Entry, Group, LongText, TextBox } from '../controls'
import { moved } from '../moved'
import { changeSlide, copySlide, removeSlide, type StoryDraft } from './model'

/** The parts of the story in order, each with its own words. */
export function SlideList({
  draft,
  bundle,
  open,
  onOpen,
  onDraft,
  onAdd,
  onSwap,
}: {
  draft: StoryDraft
  bundle: StoryBundle
  open: string | null
  onOpen: (key: string | null) => void
  onDraft: (next: (draft: StoryDraft) => StoryDraft, step?: string) => void
  onAdd: () => void
  onSwap: (key: string) => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const total = draft.slides.length
  return (
    <Group
      title={t('editor.story.parts')}
      hint={t('editor.story.partsHint')}
      action={
        total > 0 &&
        total < 60 && (
          <button
            type="button"
            onClick={onAdd}
            className="inline-flex min-h-9 pointer-coarse:min-h-11 items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-2.5 text-xs font-semibold text-brand-700 hover:bg-brand-50"
          >
            <Plus aria-hidden="true" className="size-4" />
            {t('actions.add')}
          </button>
        )
      }
    >
      {total === 0 && (
        <Button icon={Plus} onClick={onAdd}>
          {t('editor.story.addFirst')}
        </Button>
      )}
      <ol className="space-y-1.5">
        {draft.slides.map((slide, i) => {
          const name = slideName(bundle, slide, locale) || t('editor.story.part', { number: i + 1 })
          const Icon = slide.dashboard_id ? LayoutDashboard : ChartColumn
          const move = (to: number) => () =>
            onDraft((now) => ({ ...now, slides: moved(now.slides, i, to) }))
          const set =
            (field: 'title' | 'title_en' | 'narrative' | 'narrative_en') => (value: string) =>
              onDraft(
                (now) => changeSlide(now, slide.key, { [field]: value || null }),
                `${slide.key}-${field}`,
              )
          return (
            <Entry
              key={slide.key}
              title={
                <span className="flex items-start gap-2">
                  <span
                    aria-hidden="true"
                    className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-brand-50 text-[0.6875rem] font-bold text-brand-700"
                  >
                    {i + 1}
                  </span>
                  <span className="min-w-0 break-words">{name}</span>
                </span>
              }
              subtitle={
                <span className="flex items-center gap-1.5 pl-7">
                  <Icon aria-hidden="true" className="size-3.5 shrink-0" />
                  {t(`board.kind.${slide.dashboard_id ? 'DASHBOARD' : 'WORKSHEET'}`)}
                </span>
              }
              name={name}
              open={slide.key === open}
              onOpen={() => onOpen(slide.key)}
              {...(total > 1 && {
                onUp: i > 0 ? move(i - 1) : null,
                onDown: i < total - 1 ? move(i + 1) : null,
              })}
              onRemove={() => {
                const next = draft.slides[i === 0 ? 1 : i - 1]
                if (slide.key === open) onOpen(next?.key ?? null)
                onDraft((now) => removeSlide(now, slide.key))
              }}
            >
              <TextBox
                label={t('editor.story.title')}
                placeholder={name}
                maxLength={200}
                value={slide.title ?? ''}
                onValue={set('title')}
              />
              <LongText
                label={t('editor.story.narrative')}
                hint={t('editor.story.narrativeHint')}
                rows={5}
                maxLength={3000}
                value={slide.narrative ?? ''}
                onValue={set('narrative')}
              />
              <details className="group rounded-lg border border-line px-3 py-2">
                <summary className="cursor-pointer text-xs font-semibold text-brand-700">
                  {t('editor.text.english')}
                </summary>
                <div className="space-y-3 pt-3">
                  <TextBox
                    label={t('editor.story.titleEn')}
                    maxLength={200}
                    value={slide.title_en ?? ''}
                    onValue={set('title_en')}
                  />
                  <LongText
                    label={t('editor.story.narrativeEn')}
                    rows={4}
                    maxLength={3000}
                    value={slide.narrative_en ?? ''}
                    onValue={set('narrative_en')}
                  />
                </div>
              </details>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" icon={Replace} onClick={() => onSwap(slide.key)}>
                  {t('editor.story.swap')}
                </Button>
                {total < 60 && (
                  <Button
                    variant="ghost"
                    icon={Copy}
                    onClick={() => {
                      const { draft: next, key } = copySlide(draft, slide.key)
                      onDraft(() => next)
                      if (key) onOpen(key)
                    }}
                  >
                    {t('actions.duplicate')}
                  </Button>
                )}
              </div>
            </Entry>
          )
        })}
      </ol>
    </Group>
  )
}
