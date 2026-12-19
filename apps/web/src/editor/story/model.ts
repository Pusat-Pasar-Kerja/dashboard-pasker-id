import {
  EMPTY_STATE,
  type BundleSlide,
  type ContentBundle,
  type DashboardBundle,
  type DashboardState,
  type DashboardTheme,
  type StoryBundle,
  type StorySaveInput,
  type WorksheetBundle,
} from '@dashboard/shared'

/** A story while it is being written. */
export interface StoryDraft {
  title: string
  title_en: string
  description: string
  description_en: string
  theme: DashboardTheme
  slides: BundleSlide[]
}

/** What its slides show; it only grows while the editor is open. */
export interface StoryParts {
  worksheets: Record<string, WorksheetBundle>
  dashboards: Record<string, DashboardBundle>
}

export const emptyStory = (): StoryDraft => ({
  title: '',
  title_en: '',
  description: '',
  description_en: '',
  theme: {},
  slides: [],
})

export const draftOfStory = (bundle: StoryBundle): StoryDraft => ({
  title: bundle.title,
  title_en: bundle.title_en ?? '',
  description: bundle.description ?? '',
  description_en: bundle.description_en ?? '',
  theme: bundle.theme,
  slides: bundle.slides,
})

const orNull = (text: string | null) => text?.trim() || null

export const toStoryInput = (draft: StoryDraft): StorySaveInput => ({
  title: draft.title.trim(),
  title_en: orNull(draft.title_en),
  description: orNull(draft.description),
  description_en: orNull(draft.description_en),
  theme: draft.theme,
  slides: draft.slides.map((slide) => ({
    ...slide,
    title: orNull(slide.title),
    title_en: orNull(slide.title_en),
    narrative: orNull(slide.narrative),
    narrative_en: orNull(slide.narrative_en),
  })),
})

export const toStoryBundle = (draft: StoryDraft, parts: StoryParts): StoryBundle => ({
  kind: 'STORY',
  title: draft.title,
  title_en: draft.title_en || null,
  description: draft.description || null,
  description_en: draft.description_en || null,
  theme: draft.theme,
  slides: draft.slides,
  ...parts,
})

export function newSlideKey(slides: readonly BundleSlide[]): string {
  const taken = new Set(slides.map((slide) => slide.key))
  let number = 1
  while (taken.has(`bagian-${number}`)) number += 1
  return `bagian-${number}`
}

export interface Picked {
  id: string
  bundle: ContentBundle
}

export const withPicked = (parts: StoryParts, picked: readonly Picked[]): StoryParts => {
  const next = { worksheets: { ...parts.worksheets }, dashboards: { ...parts.dashboards } }
  for (const { id, bundle } of picked) {
    if (bundle.kind === 'WORKSHEET') next.worksheets[id] = bundle
    if (bundle.kind === 'DASHBOARD') next.dashboards[id] = bundle
  }
  return next
}

/** What a slide points at when this is put on it; the choices of the old one mean nothing here. */
const shows = ({
  id,
  bundle,
}: Picked): Pick<BundleSlide, 'worksheet_id' | 'dashboard_id' | 'state'> => ({
  worksheet_id: bundle.kind === 'WORKSHEET' ? id : null,
  dashboard_id: bundle.kind === 'DASHBOARD' ? id : null,
  state: EMPTY_STATE,
})

/** One more slide per picked thing, after the one that is open. */
export function addSlides(
  draft: StoryDraft,
  after: string | null,
  picked: readonly Picked[],
): { draft: StoryDraft; keys: string[] } {
  const slides = [...draft.slides]
  const keys: string[] = []
  let at = after ? slides.findIndex((slide) => slide.key === after) + 1 : slides.length
  if (at === 0) at = slides.length
  for (const one of picked) {
    const key = newSlideKey(slides)
    keys.push(key)
    slides.splice(at, 0, {
      key,
      title: null,
      title_en: null,
      narrative: null,
      narrative_en: null,
      ...shows(one),
    })
    at += 1
  }
  return { draft: { ...draft, slides }, keys }
}

export const changeSlide = (
  draft: StoryDraft,
  key: string,
  change: Partial<Omit<BundleSlide, 'key'>>,
): StoryDraft => ({
  ...draft,
  slides: draft.slides.map((slide) => (slide.key === key ? { ...slide, ...change } : slide)),
})

export const swapShown = (draft: StoryDraft, key: string, picked: Picked): StoryDraft =>
  changeSlide(draft, key, shows(picked))

export const removeSlide = (draft: StoryDraft, key: string): StoryDraft => ({
  ...draft,
  slides: draft.slides.filter((slide) => slide.key !== key),
})

/** The same slide once more, right behind it: the usual way to show one thing twice. */
export function copySlide(
  draft: StoryDraft,
  key: string,
): { draft: StoryDraft; key: string | null } {
  const at = draft.slides.findIndex((slide) => slide.key === key)
  const slide = draft.slides[at]
  if (!slide) return { draft, key: null }
  const copy = { ...slide, key: newSlideKey(draft.slides) }
  return { draft: { ...draft, slides: draft.slides.toSpliced(at + 1, 0, copy) }, key: copy.key }
}

/** How many filters, clicks or pages the stored view differs in from the plain one. */
export const choicesIn = (state: DashboardState) =>
  Object.keys(state.filters).length + Object.keys(state.clicks).length + (state.page ? 1 : 0)

export function missingInStory(draft: StoryDraft): 'title' | 'slides' | null {
  if (!draft.title.trim()) return 'title'
  return draft.slides.length === 0 ? 'slides' : null
}
