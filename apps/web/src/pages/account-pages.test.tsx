import { LOCALES, type SessionDeviceDto } from '@dashboard/shared'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { resources } from '../i18n'
import { ApiClientError } from '../services/api-client'
import type { DataSource } from '../services/data-source'
import { person, renderPages } from '../test/render'
import { expectSoundPage } from '../test/sound-page'
import { ProfilePage } from './ProfilePage'
import { RecoverPage } from './RecoverPage'
import { ResetPasswordPage } from './ResetPasswordPage'

const { recovery: RECOVERY, pages: PAGES, fields: FIELDS, actions: ACTIONS } = resources.id.common
const ROUTES = [
  { path: '/recover', element: <RecoverPage /> },
  { path: '/reset-password', element: <ResetPasswordPage /> },
  { path: '/profile', element: <ProfilePage /> },
]
const go = (at: string, source: Partial<DataSource> = {}, locale: 'id' | 'en' = 'id') =>
  renderPages(ROUTES, { at, source, locale })
/** "Kata Sandi Baru" but not "Ulangi Kata Sandi Baru". */
const field = (label: string) => screen.getByLabelText(new RegExp(`^${label}`))
const button = (name: string) => screen.getByRole('button', { name })

const device = (parts: Partial<SessionDeviceDto>): SessionDeviceDto => ({
  key: 'a1',
  current: true,
  remembered: false,
  user_agent:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
  ip_address: '203.0.113.7',
  created_at: '2026-12-01T03:00:00.000Z',
  last_seen_at: '2026-12-01T04:00:00.000Z',
  expires_at: '2026-12-31T03:00:00.000Z',
  ...parts,
})

describe('asking for help with an account', () => {
  it.each(LOCALES)('has complete texts for both questions (%s)', async (locale) => {
    const first = go('/recover', {}, locale)
    await screen.findByRole('heading', { level: 1 })
    expectSoundPage()
    first.unmount()
    go('/recover?type=email', {}, locale)
    await screen.findByRole('heading', { level: 1 })
    expectSoundPage()
  })

  it('sends who someone is, and never says whether the account exists', async () => {
    const user = userEvent.setup()
    const submitRecoveryRequest = vi.fn().mockResolvedValue(undefined)
    go('/recover', { submitRecoveryRequest })
    await user.type(
      await screen.findByLabelText(RECOVERY.request.accountEmail, { exact: false }),
      'sari@contoh.test',
    )
    await user.click(button(RECOVERY.request.submit))
    expect(field(FIELDS.displayName)).toBeInvalid()
    expect(submitRecoveryRequest).not.toHaveBeenCalled()
    await user.type(field(FIELDS.displayName), 'Sari Contoh')
    await user.click(button(RECOVERY.request.submit))
    expect(await screen.findByText(RECOVERY.request.sentTitle)).toBeVisible()
    expect(submitRecoveryRequest).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ kind: 'FORGOT_PASSWORD', email: 'sari@contoh.test' }),
    )
  })
})

describe('a new password through a reset link', () => {
  const check = {
    email: 'sari@contoh.test',
    display_name: 'Sari Contoh',
    issued_at: new Date(Date.now() - 3_600_000).toISOString(),
    expires_at: new Date(Date.now() + 3_600_000).toISOString(),
    activation: false,
  }

  it('takes the code out of the address and saves the new password', async () => {
    const user = userEvent.setup()
    const checkResetLink = vi.fn<DataSource['checkResetLink']>().mockResolvedValue(check)
    const resetPassword = vi.fn().mockResolvedValue(undefined)
    const { address } = go('/reset-password#kode-contoh', { checkResetLink, resetPassword })
    expect(await screen.findByText('Sari Contoh')).toBeVisible()
    expect(address()).toBe('/reset-password')
    expectSoundPage()
    await user.type(field(PAGES.profile.newPassword), 'kata-sandi-baru')
    await user.type(field(PAGES.profile.confirmPassword), 'kata-sandi-lain')
    await user.click(button(RECOVERY.reset.submit))
    expect(field(PAGES.profile.confirmPassword)).toBeInvalid()
    await user.clear(field(PAGES.profile.confirmPassword))
    await user.type(field(PAGES.profile.confirmPassword), 'kata-sandi-baru')
    await user.click(button(RECOVERY.reset.submit))
    expect(await screen.findByText(RECOVERY.reset.doneTitle)).toBeVisible()
    expect(resetPassword).toHaveBeenCalledExactlyOnceWith('kode-contoh', 'kata-sandi-baru')
  })

  it('says that a link is used up, but lets people try again after a hiccup', async () => {
    const gone = go('/reset-password#kode-contoh', {
      checkResetLink: () =>
        Promise.reject(new ApiClientError(404, 'NOT_FOUND', '', null, [{ message: 'USED' }])),
    })
    expect(await screen.findByRole('alert')).toBeVisible()
    expect(screen.getByRole('link', { name: RECOVERY.reset.newRequest })).toHaveAttribute(
      'href',
      '/recover',
    )
    gone.unmount()
    go('/reset-password#kode-contoh', {
      checkResetLink: () => Promise.reject(new ApiClientError(500, 'INTERNAL_ERROR', '', null)),
    })
    expect(await screen.findByRole('button', { name: ACTIONS.retry })).toBeVisible()
  })
})

describe('the own profile', () => {
  const signedIn = (source: Partial<DataSource> = {}): Partial<DataSource> => ({
    getCurrentUser: () => Promise.resolve(person()),
    listMySessions: () =>
      Promise.resolve([device({}), device({ key: 'b2', current: false, remembered: true })]),
    ...source,
  })

  it.each(LOCALES)('shows the account, the workspaces and the devices (%s)', async (locale) => {
    go('/profile', signedIn(), locale)
    expect(await screen.findByRole('link', { name: /Pasar Kerja/ })).toHaveAttribute(
      'href',
      '/ruang/PASAR-KERJA',
    )
    expect(await screen.findAllByText(/Chrome/)).toHaveLength(2)
    expect(screen.getAllByText(/203\.0\.113\.7/)).toHaveLength(2)
    expectSoundPage()
  })

  it('saves only what was changed', async () => {
    const user = userEvent.setup()
    const updateProfile = vi
      .fn<DataSource['updateProfile']>()
      .mockResolvedValue(person({ display_name: 'Sari Baru' }))
    go('/profile', signedIn({ updateProfile }))
    const name = await screen.findByDisplayValue('Sari Contoh')
    const save = button(ACTIONS.save)
    expect(save).toBeDisabled()
    await user.clear(name)
    await user.type(name, 'Sari Baru')
    await user.click(save)
    await waitFor(() =>
      expect(updateProfile).toHaveBeenCalledExactlyOnceWith({ display_name: 'Sari Baru' }),
    )
    await waitFor(() => expect(save).toBeDisabled())
  })

  it('points at the old password when it is wrong', async () => {
    const user = userEvent.setup()
    go(
      '/profile',
      signedIn({
        changePassword: () =>
          Promise.reject(
            new ApiClientError(422, 'VALIDATION_ERROR', '', null, [
              { field: 'current_password', message: 'WRONG_PASSWORD' },
            ]),
          ),
      }),
    )
    await user.type(
      await screen.findByLabelText(PAGES.profile.currentPassword, { exact: false }),
      'salah-contoh',
    )
    await user.type(field(PAGES.profile.newPassword), 'kata-sandi-baru')
    await user.type(field(PAGES.profile.confirmPassword), 'kata-sandi-baru')
    await user.click(button(PAGES.profile.passwordTitle))
    await waitFor(() => expect(field(PAGES.profile.currentPassword)).toBeInvalid())
  })
})
