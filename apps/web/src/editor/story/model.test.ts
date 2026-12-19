import { storySaveSchema, type WorksheetBundle } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import {
  addSlides,
  changeSlide,
  copySlide,
  emptyStory,
  missingInStory,
  removeSlide,
  swapShown,
  toStoryBundle,
  toStoryInput,
  withPicked,
  type Picked,
} from './model'

const chart = (id: string): Picked => ({
  id,
  bundle: {
    kind: 'WORKSHEET',
    worksheet: {
      id,
      dataset_id: '1',
      title: `Grafik ${id}`,
      title_en: null,
      subtitle: null,
      subtitle_en: null,
      note: null,
      note_en: null,
      chart_type: 'BAR',
      query: { dims: [], measures: [], filters: [] },
      style: {},
    },
    datasets: {},
  } satisfies WorksheetBundle,
})

describe('writing a story', () => {
  const start = addSlides({ ...emptyStory(), title: 'Contoh' }, null, [chart('1'), chart('2')])

  it('adds a part for everything that was picked, behind the open one', () => {
    expect(start.keys).toEqual(['bagian-1', 'bagian-2'])
    const more = addSlides(start.draft, 'bagian-1', [chart('3')])
    expect(more.draft.slides.map((slide) => slide.worksheet_id)).toEqual(['1', '3', '2'])
    expect(storySaveSchema.safeParse(toStoryInput(more.draft)).success).toBe(true)
  })

  it('copies a part with its words and its choices', () => {
    const told = changeSlide(start.draft, 'bagian-1', {
      narrative: 'Jakarta memimpin.',
      state: { filters: { saring: { values: ['Jakarta'] } }, clicks: {} },
    })
    const { draft, key } = copySlide(told, 'bagian-1')
    expect(key).toBe('bagian-3')
    expect(draft.slides.map((slide) => slide.key)).toEqual(['bagian-1', 'bagian-3', 'bagian-2'])
    expect(draft.slides[1]?.state.filters.saring?.values).toEqual(['Jakarta'])
  })

  it('forgets the choices of what it showed before', () => {
    const chosen = changeSlide(start.draft, 'bagian-1', {
      state: { filters: { saring: { values: ['Jakarta'] } }, clicks: {} },
    })
    const swapped = swapShown(chosen, 'bagian-1', chart('2'))
    expect(swapped.slides[0]).toMatchObject({
      worksheet_id: '2',
      dashboard_id: null,
      state: { filters: {}, clicks: {} },
    })
  })

  it('knows what is still missing', () => {
    expect(missingInStory(emptyStory())).toBe('title')
    expect(missingInStory({ ...emptyStory(), title: 'Contoh' })).toBe('slides')
    expect(missingInStory(start.draft)).toBeNull()
    expect(removeSlide(start.draft, 'bagian-1').slides).toHaveLength(1)
  })

  it('carries what its parts show', () => {
    const parts = withPicked({ worksheets: {}, dashboards: {} }, [chart('1'), chart('2')])
    expect(Object.keys(toStoryBundle(start.draft, parts).worksheets)).toEqual(['1', '2'])
  })
})
