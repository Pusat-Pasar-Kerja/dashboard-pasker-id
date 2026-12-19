import { LOCALES } from '@dashboard/shared'
import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { resources } from '../i18n'
import { renderPages } from '../test/render'
import { expectSoundPage } from '../test/sound-page'
import { GuidePage } from './GuidePage'

const open = (locale: 'id' | 'en') =>
  renderPages([{ path: '/panduan', element: <GuidePage /> }], { at: '/panduan', locale })

describe('guide', () => {
  it.each(LOCALES)(
    'has complete texts, and names buttons as the screens do (%s)',
    async (locale) => {
      open(locale)
      await screen.findByRole('heading', { level: 1 })
      expectSoundPage()
      const { nav, board } = resources[locale].common
      for (const name of [nav.requests, nav.shares, board.publish.ask, board.toolbar.SHARE]) {
        expect(screen.getAllByText(name, { selector: 'strong' }).length).toBeGreaterThan(0)
      }
    },
  )

  it('leads from every line of the contents to a part of the page', async () => {
    open('id')
    const [contents] = await screen.findAllByRole('navigation', {
      name: resources.id.common.guide.contents,
    })
    const links = within(contents as HTMLElement).getAllByRole('link')
    expect(links.length).toBeGreaterThan(20)
    for (const link of links) {
      const part = document.getElementById(link.getAttribute('href')?.slice(1) ?? '')
      expect(part).not.toBeNull()
      expect(within(part as HTMLElement).getAllByRole('heading')[0]).toHaveTextContent(
        link.textContent ?? '',
      )
    }
  })

  it('keeps the place that the sign-in page links to', async () => {
    open('id')
    await screen.findByRole('heading', { level: 1 })
    expect(document.getElementById('masuk')).toHaveTextContent(
      resources.id.common.guide.topic.signIn.title,
    )
  })

  it('shows a sample that adapts its height', async () => {
    open('id')
    const sample = await screen.findByText(/data-dashboard-pasker/)
    expect(sample).toHaveTextContent('/embed/nama-dashboard')
    expect(sample).toHaveTextContent('embed.js')
  })
})
