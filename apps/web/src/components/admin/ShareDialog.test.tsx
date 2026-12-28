import { LOCALES, type ShareLinkDto } from '@dashboard/shared'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { resources } from '../../i18n'
import type { DataSource } from '../../services/data-source'
import { renderPages } from '../../test/render'
import { share } from '../../test/samples'
import { ShareDialog } from './ShareDialog'

const { share: TEXT } = resources.id.common.admin
const SAVE = resources.id.common.actions.save

function open(
  source: Partial<DataSource>,
  {
    link = share(),
    asAdmin = true,
    locale = 'id',
  }: { link?: ShareLinkDto; asAdmin?: boolean; locale?: 'id' | 'en' } = {},
) {
  const onClose = vi.fn()
  renderPages(
    [
      {
        path: '/',
        element: (
          <ShareDialog
            open
            share={link}
            asAdmin={asAdmin}
            workspaceCode="PASAR-KERJA"
            onClose={onClose}
          />
        ),
      },
    ],
    { source, locale },
  )
  return { onClose }
}
const tab = (name: string) => screen.getByRole('tab', { name })
const save = () => screen.getByRole('button', { name: SAVE })

describe('settings of a public link', () => {
  it('gives an administrator the switches, and sends only what was touched', async () => {
    const user = userEvent.setup()
    const updateShare = vi
      .fn<DataSource['updateShare']>()
      .mockResolvedValue(share({ is_listed: false }))
    open({ updateShare })
    await user.click(await screen.findByRole('tab', { name: TEXT.tab.access }))
    expect(save()).toBeDisabled()
    await user.click(screen.getByRole('switch', { name: TEXT.listed }))
    await user.click(save())
    await waitFor(() =>
      expect(updateShare).toHaveBeenCalledExactlyOnceWith('5', { is_listed: false }),
    )
    // The dialog stays: the code or the link is often needed right after.
    await waitFor(() => expect(save()).toBeDisabled())
    expect(screen.getByRole('switch', { name: TEXT.listed })).not.toBeChecked()
  })

  it('lets an editor change the frame and the look of the own work, nothing more', async () => {
    const user = userEvent.setup()
    const updateOwnShare = vi
      .fn<DataSource['updateOwnShare']>()
      .mockResolvedValue(share({ sizing_code: 'RATIO', ratio_width: 16, ratio_height: 9 }))
    open({ updateOwnShare }, { asAdmin: false })
    await user.click(await screen.findByRole('tab', { name: TEXT.tab.frame }))
    expect(screen.queryByRole('tab', { name: TEXT.tab.access })).not.toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: TEXT.sizing.RATIO }))
    // The old code would put the old frame on the other website.
    expect(screen.getByText(TEXT.saveFirst)).toBeVisible()
    await user.click(save())
    await waitFor(() =>
      expect(updateOwnShare).toHaveBeenCalledExactlyOnceWith('PASAR-KERJA', 'DASHBOARD', '12', {
        sizing_code: 'RATIO',
        ratio_width: 16,
        ratio_height: 9,
      }),
    )
    expect(await screen.findByDisplayValue(/aspect-ratio/)).toBeVisible()
  })

  it('lets an editor shrink a dashboard that is taller than its frame', async () => {
    const user = userEvent.setup()
    const updateOwnShare = vi
      .fn<DataSource['updateOwnShare']>()
      .mockResolvedValue(share({ fit_code: 'FIT' }))
    open({ updateOwnShare }, { asAdmin: false })
    await user.click(await screen.findByRole('tab', { name: TEXT.tab.frame }))
    expect(screen.getByRole('radio', { name: TEXT.fit.SCROLL })).toBeChecked()
    expect(screen.queryByText(TEXT.fitAutoNote)).not.toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: TEXT.fit.FIT }))
    // A frame that follows its content shrinks it only past its largest height.
    expect(screen.getByText(TEXT.fitAutoNote)).toBeVisible()
    await user.click(save())
    await waitFor(() =>
      expect(updateOwnShare).toHaveBeenCalledExactlyOnceWith('PASAR-KERJA', 'DASHBOARD', '12', {
        fit_code: 'FIT',
      }),
    )
  })

  it('opens the tab with the mistake instead of saving', async () => {
    const user = userEvent.setup()
    const updateShare = vi.fn<DataSource['updateShare']>()
    open({ updateShare })
    await user.click(await screen.findByRole('tab', { name: TEXT.tab.access }))
    const address = screen.getByLabelText(TEXT.slug, { exact: false })
    await user.clear(address)
    await user.type(address, 'dua kata')
    await user.click(tab(TEXT.tab.look))
    await user.click(save())
    expect(tab(TEXT.tab.access)).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByLabelText(TEXT.slug, { exact: false })).toBeInvalid()
    expect(updateShare).not.toHaveBeenCalled()
  })

  it('says why nobody sees the page while it is off', async () => {
    open({}, { link: share({ is_active: false }) })
    expect(await screen.findByText(TEXT.notShowing.OFF)).toBeVisible()
  })

  it.each(LOCALES)('has complete texts on every tab (%s)', async (locale) => {
    const user = userEvent.setup()
    open({}, { locale, link: share({ sizing_code: 'FIXED', height_px: 700 }) })
    for (const button of await screen.findAllByRole('tab')) {
      await user.click(button)
      expect(screen.getByRole('dialog').textContent).not.toMatch(/\{\{|\$t\(|\badmin\.|\bboard\./)
    }
  })
})
