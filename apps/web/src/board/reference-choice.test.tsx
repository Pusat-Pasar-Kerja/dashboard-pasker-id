import type { DashboardBundle, ItemsQueryInput } from '@dashboard/shared'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { SharePage } from '../pages/SharePage'
import { count, dashboard, publicDashboard } from '../test/board'
import { renderPages } from '../test/render'
import { onALaptop } from '../test/sized'

/** "Dihitung per" under a filter: the reader picks the date TANGGAL_ACUAN() counts from. */

onALaptop()

/** The sample dashboard, its province filter offering the choice or not. */
function offering(on: boolean): DashboardBundle {
  const bundle = dashboard()
  return {
    ...bundle,
    pages: bundle.pages.map((page) => ({
      ...page,
      items: page.items.map((item) =>
        item.config.key === 'provinsi'
          ? { ...item, config: { ...item.config, ...(on && { reference_choice: true }) } }
          : item,
      ),
    })),
  }
}

function open(bundle: DashboardBundle, at = '/lihat/lowongan-contoh') {
  const asked: ItemsQueryInput[] = []
  const askShare = vi.fn().mockImplementation((_slug: string, body: ItemsQueryInput) => {
    asked.push(body)
    return Promise.resolve(count(bundle, body))
  })
  const { address } = renderPages([{ path: '/lihat/:slug', element: <SharePage /> }], {
    at,
    source: {
      getShare: () => Promise.resolve(publicDashboard({ bundle })),
      askShare,
      countUse: () => Promise.resolve(undefined),
    },
  })
  return { asked, address }
}

describe('the choice of the reference date', () => {
  it('starts at the date of the data and moves to today for the whole page', async () => {
    const { asked, address } = open(offering(true))
    const group = await screen.findByRole('group', { name: 'Dihitung per' })
    const data = within(group).getByRole('button', { name: /^Tanggal Data · 30 Nov 2026$/ })
    const today = within(group).getByRole('button', { name: /^Hari Ini · / })
    expect(data).toHaveAttribute('aria-pressed', 'true')
    expect(today).toHaveAttribute('aria-pressed', 'false')
    await waitFor(() => expect(asked.length).toBeGreaterThan(0))
    expect(asked.every((body) => body.state?.reference === undefined)).toBe(true)

    await userEvent.click(today)
    expect(today).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(asked.at(-1)?.state?.reference).toBe('TODAY'))
    await waitFor(() => expect(address()).toContain('acuan=hari-ini'))

    // Back to the date of the data: its figures are known already, and the address forgets
    // the choice again.
    await userEvent.click(data)
    expect(data).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(address()).not.toContain('acuan='))
  })

  it('opens on today when a link carries it', async () => {
    open(offering(true), '/lihat/lowongan-contoh?acuan=hari-ini')
    const group = await screen.findByRole('group', { name: 'Dihitung per' })
    expect(within(group).getByRole('button', { name: /^Hari Ini/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('is not there when the filter does not offer it', async () => {
    const { asked } = open(offering(false), '/lihat/lowongan-contoh?acuan=hari-ini')
    await waitFor(() => expect(asked.length).toBeGreaterThan(0))
    expect(screen.queryByRole('group', { name: 'Dihitung per' })).toBeNull()
  })
})
