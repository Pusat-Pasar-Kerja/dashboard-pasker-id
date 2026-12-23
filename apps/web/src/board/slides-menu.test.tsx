import type { Locale } from '@dashboard/shared'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { SharePage } from '../pages/SharePage'
import { count, dashboard, publicDashboard } from '../test/board'
import { renderPages } from '../test/render'
import { onALaptop } from '../test/sized'

/** Slides are offered beside the other downloads, for a dashboard and for one chart. */

onALaptop()

function open(locale: Locale) {
  const bundle = dashboard()
  const view = renderPages([{ path: '/lihat/:slug', element: <SharePage /> }], {
    at: '/lihat/lowongan-contoh',
    locale,
    source: {
      getShare: () => Promise.resolve(publicDashboard({ bundle, toolbar: ['DOWNLOAD'] })),
      askShare: (_slug, body) => Promise.resolve(count(bundle, body)),
      countUse: () => Promise.resolve(undefined),
    },
  })
  return { ...view, user: userEvent.setup() }
}

describe('the PowerPoint download', () => {
  it.each([
    {
      locale: 'id' as const,
      download: 'Unduh',
      whole: 'Slide (PowerPoint)',
      menu: 'Menu Grafik Lowongan per Provinsi',
      one: 'Unduh Slide (PowerPoint)',
    },
    {
      locale: 'en' as const,
      download: 'Download',
      whole: 'Slides (PowerPoint)',
      menu: 'Chart Menu: Lowongan per Provinsi',
      one: 'Download Slide (PowerPoint)',
    },
  ])('is in the download menu and in a chart menu ($locale)', async (words) => {
    const { user } = open(words.locale)
    await user.click(await screen.findByRole('button', { name: words.download }))
    expect(await screen.findByRole('button', { name: words.whole })).toBeVisible()
    await user.keyboard('{Escape}')

    await user.click(await screen.findByRole('button', { name: words.menu }))
    const one = await screen.findByRole('button', { name: words.one })
    expect(one).toBeVisible()
    // The figures have arrived, so the slide can be made.
    expect(one).toBeEnabled()
  })
})
