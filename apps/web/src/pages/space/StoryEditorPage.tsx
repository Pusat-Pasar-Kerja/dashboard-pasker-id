import type { ContentDetail, StoryBundle } from '@dashboard/shared'
import { BookOpenText } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { draftSource } from '../../board/source'
import { Button } from '../../components/ui/Button'
import { Tabs } from '../../components/ui/Tabs'
import { ContentPicker } from '../../editor/ContentPicker'
import { Group, LongText, TextBox } from '../../editor/controls'
import { EditorGate } from '../../editor/EditorGate'
import { EditorShell } from '../../editor/EditorShell'
import {
  addSlides,
  changeSlide,
  draftOfStory,
  emptyStory,
  missingInStory,
  swapShown,
  toStoryBundle,
  toStoryInput,
  withPicked,
  type StoryDraft,
  type StoryParts,
} from '../../editor/story/model'
import { SlideList } from '../../editor/story/SlideList'
import { SlidePreview } from '../../editor/story/SlidePreview'
import { useEditor } from '../../editor/use-editor'
import { useContentItem } from '../../hooks/content'
import { useDatasets } from '../../hooks/queries'
import { useSpace } from '../../hooks/use-space'
import { useDataSource } from '../../services/use-data-source'

/** Tell something step by step, with a chart or a dashboard per step. */
export function StoryEditorPage() {
  const { id = null } = useParams()
  const { code } = useSpace()
  const item = useContentItem<StoryBundle>(code, 'STORY', id)
  const [round, setRound] = useState(0)
  return (
    <EditorGate item={id ? item : null}>
      {(detail) => (
        <StoryEditor
          key={`${detail?.id ?? 'new'}:${round}`}
          detail={detail}
          onReload={() => void item.refetch().then(() => setRound((now) => now + 1))}
        />
      )}
    </EditorGate>
  )
}

const ready = (draft: StoryDraft) => missingInStory(draft) === null

function StoryEditor({
  detail,
  onReload,
}: {
  detail: ContentDetail<StoryBundle> | null
  onReload: () => void
}) {
  const { t } = useTranslation()
  const ds = useDataSource()
  const { code } = useSpace()
  const [initial] = useState<StoryDraft>(() =>
    detail ? draftOfStory(detail.bundle) : emptyStory(),
  )
  const [parts, setParts] = useState<StoryParts>(() => ({
    worksheets: detail?.bundle.worksheets ?? {},
    dashboards: detail?.bundle.dashboards ?? {},
  }))
  const editor = useEditor<StoryDraft, StoryBundle>({
    code,
    kind: 'STORY',
    detail,
    initial,
    toInput: toStoryInput,
    ready,
  })
  const { value: draft, change } = editor
  const [open, setOpen] = useState<string | null>(draft.slides[0]?.key ?? null)
  const [tab, setTab] = useState('isi')
  /** null = closed, '' = for new parts, otherwise the part that gets something else. */
  const [picking, setPicking] = useState<string | null>(null)

  const bundle = useMemo(() => toStoryBundle(draft, parts), [draft, parts])
  const datasets = useDatasets(code)
  const stamps = useMemo(
    () => Object.fromEntries((datasets.data ?? []).map((data) => [data.id, data.stamp])),
    [datasets.data],
  )
  const source = useMemo(() => draftSource(ds, code), [ds, code])
  const slide = draft.slides.find((s) => s.key === open) ?? draft.slides[0]
  const missing = missingInStory(draft)
  const text = (key: 'title' | 'title_en' | 'description' | 'description_en') => (value: string) =>
    change((now) => ({ ...now, [key]: value }), key)

  return (
    <EditorShell
      kind="STORY"
      detail={detail}
      editor={editor}
      title={draft.title}
      onTitle={text('title')}
      canSave={!missing && (editor.dirty || !detail)}
      missing={missing && editor.dirty ? t(`editor.missing.${missing}`) : null}
      onReload={onReload}
    >
      <div className="grid items-start gap-5 lg:grid-cols-[23rem_minmax(0,1fr)]">
        <div className="order-2 min-w-0 lg:sticky lg:top-[calc(8.5rem+1px)] lg:order-1 lg:max-h-[calc(100dvh-9.5rem)] lg:overflow-y-auto lg:pr-1">
          <Tabs
            label={t('editor.settings')}
            active={tab}
            onChange={setTab}
            tabs={[
              {
                id: 'isi',
                label: t('editor.tab.content'),
                content: (
                  <div className="rounded-2xl border border-line bg-surface shadow-xs">
                    <SlideList
                      draft={draft}
                      bundle={bundle}
                      open={slide?.key ?? null}
                      onOpen={setOpen}
                      onDraft={change}
                      onAdd={() => setPicking('')}
                      onSwap={setPicking}
                    />
                  </div>
                ),
              },
              {
                id: 'teks',
                label: t('editor.tab.words'),
                content: (
                  <div className="rounded-2xl border border-line bg-surface shadow-xs">
                    <Group title={t('editor.text.indonesian')}>
                      <TextBox
                        label={t('editor.text.title')}
                        maxLength={200}
                        value={draft.title}
                        onValue={text('title')}
                      />
                      <LongText
                        label={t('editor.text.description')}
                        hint={t('editor.text.descriptionHint')}
                        rows={4}
                        maxLength={2000}
                        value={draft.description}
                        onValue={text('description')}
                      />
                    </Group>
                    <Group title={t('editor.text.english')} hint={t('editor.text.englishHint')}>
                      <TextBox
                        label={t('editor.text.title')}
                        maxLength={200}
                        value={draft.title_en}
                        onValue={text('title_en')}
                      />
                      <LongText
                        label={t('editor.text.description')}
                        rows={4}
                        maxLength={2000}
                        value={draft.description_en}
                        onValue={text('description_en')}
                      />
                    </Group>
                  </div>
                ),
              },
            ]}
          />
        </div>
        <div className="order-1 min-w-0 lg:order-2">
          {slide ? (
            <SlidePreview
              key={`${slide.key}:${slide.worksheet_id ?? ''}:${slide.dashboard_id ?? ''}`}
              story={bundle}
              slide={slide}
              source={source}
              stamps={stamps}
              onKeep={(state) => change((now) => changeSlide(now, slide.key, { state }))}
            />
          ) : (
            <div className="flex min-h-80 items-center justify-center rounded-2xl border-2 border-dashed border-line-strong p-6">
              <div className="max-w-sm text-center">
                <BookOpenText aria-hidden="true" className="mx-auto size-10 text-brand-300" />
                <p className="mt-2 font-semibold">{t('editor.story.emptyTitle')}</p>
                <p className="mt-1 mb-4 text-sm text-ink-muted">{t('editor.story.emptyBody')}</p>
                <Button onClick={() => setPicking('')}>{t('editor.story.addFirst')}</Button>
              </div>
            </div>
          )}
        </div>
      </div>
      {picking !== null && (
        <ContentPicker
          kinds={['DASHBOARD', 'WORKSHEET']}
          several={picking === ''}
          onClose={() => setPicking(null)}
          onPick={(picked) => {
            setPicking(null)
            setParts((now) => withPicked(now, picked))
            const [first] = picked
            if (picking) {
              if (first) change((now) => swapShown(now, picking, first))
              return
            }
            const { draft: next, keys } = addSlides(draft, slide?.key ?? null, picked)
            change(() => next)
            setOpen(keys[0] ?? null)
          }}
        />
      )}
    </EditorShell>
  )
}
