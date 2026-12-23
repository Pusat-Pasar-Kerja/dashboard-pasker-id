import { defaultSiteSettings } from '@dashboard/shared'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ApiClientError } from '../services/api-client'
import type { DataSource } from '../services/data-source'
import { person, renderPages } from '../test/render'
import { SignInPage } from './SignInPage'

const ROUTES = [
  { path: '/login', element: <SignInPage /> },
  { path: '*', element: <p>Halaman tujuan</p> },
]
const EMAIL = 'sari@contoh.test'
const PASSWORD = 'kata-sandi-contoh'

const signIn = (source: Partial<DataSource>, at = '/login') => renderPages(ROUTES, { at, source })
const emailField = () => screen.findByLabelText(/^Email/)
const passwordField = () => screen.getByLabelText(/^Kata sandi/i)
const submit = () => screen.getByRole('button', { name: 'Masuk' })

describe('sign-in page', () => {
  it('sends the e-mail and password, then opens the page that was asked for', async () => {
    const user = userEvent.setup()
    const login = vi.fn<DataSource['login']>().mockResolvedValue(person())
    const { address } = signIn({ login }, '/login?next=%2Fruang%2FPASAR-KERJA%2Fdata')
    await user.type(await emailField(), ` ${EMAIL} `)
    await user.type(passwordField(), PASSWORD)
    await user.click(submit())
    await screen.findByText('Halaman tujuan')
    expect(login).toHaveBeenCalledExactlyOnceWith(EMAIL, PASSWORD, false)
    expect(address()).toBe('/ruang/PASAR-KERJA/data')
  })

  it('takes whoever is signed in already to the work, never to another website', async () => {
    const { address } = signIn(
      { getCurrentUser: () => Promise.resolve(person()) },
      '/login?next=%2F%2Fcontoh.test%2Fjebakan',
    )
    await screen.findByText('Halaman tujuan')
    expect(address()).toBe('/ruang/PASAR-KERJA')
  })

  it('says the same for a wrong e-mail and a wrong password, and keeps the e-mail', async () => {
    const user = userEvent.setup()
    signIn({
      login: () => Promise.reject(new ApiClientError(401, 'UNAUTHENTICATED', '', null)),
    })
    await user.type(await emailField(), EMAIL)
    await user.type(passwordField(), PASSWORD)
    await user.click(submit())
    expect(await screen.findByRole('alert')).toHaveTextContent('Email atau kata sandi')
    expect(await emailField()).toHaveValue(EMAIL)
    expect(passwordField()).toHaveValue('')
  })

  it('asks for what is missing before anything is sent', async () => {
    const user = userEvent.setup()
    const login = vi.fn<DataSource['login']>()
    signIn({ login })
    await user.type(await emailField(), 'bukan-email')
    await user.click(submit())
    expect(await emailField()).toBeInvalid()
    expect(passwordField()).toBeInvalid()
    expect(login).not.toHaveBeenCalled()
  })

  it('shows the password on request', async () => {
    const user = userEvent.setup()
    signIn({})
    await user.type(await emailField(), EMAIL)
    expect(passwordField()).toHaveAttribute('type', 'password')
    await user.click(screen.getByRole('button', { name: 'Tampilkan Kata Sandi' }))
    expect(passwordField()).toHaveAttribute('type', 'text')
  })

  describe('with two-step verification', () => {
    const CHALLENGE = {
      challenge: 'tanda-masuk-contoh-0123456789',
      expires_at: new Date(Date.now() + 300_000).toISOString(),
    }
    const wrong = (field: string, message: string) =>
      new ApiClientError(401, 'UNAUTHENTICATED', '', null, [{ field, message }])

    /** The password was right; the page now asks for the code. */
    async function atCode(source: Partial<DataSource>) {
      const user = userEvent.setup()
      const login = vi.fn<DataSource['login']>().mockResolvedValue(CHALLENGE)
      const view = signIn({ login, ...source }, '/login?next=%2Fprofile')
      await user.type(await emailField(), EMAIL)
      await user.type(passwordField(), PASSWORD)
      await user.click(submit())
      return { user, login, ...view }
    }

    it('asks for the code from the app after the password, then opens the page', async () => {
      const verifyLoginCode = vi
        .fn<DataSource['verifyLoginCode']>()
        .mockResolvedValue({ user: person(), backup_codes_left: null })
      const { user, address } = await atCode({ verifyLoginCode })
      const code = await screen.findByLabelText(/^Kode dari Aplikasi/)
      expect(code).toHaveFocus()
      expect(code).toHaveAttribute('autocomplete', 'one-time-code')
      // The password is gone from the page, the e-mail waits for a new start.
      expect(passwordField()).not.toBeVisible()
      expect(passwordField()).toHaveValue('')
      await user.type(code, '123 456')
      await user.click(screen.getByRole('button', { name: 'Verifikasi' }))
      await screen.findByText('Halaman tujuan')
      expect(verifyLoginCode).toHaveBeenCalledExactlyOnceWith(CHALLENGE.challenge, '123 456')
      expect(address()).toBe('/profile')
    })

    it('takes a backup code without the phone and says how many are left', async () => {
      const verifyLoginCode = vi
        .fn<DataSource['verifyLoginCode']>()
        .mockResolvedValue({ user: person(), backup_codes_left: 2 })
      const { user } = await atCode({ verifyLoginCode })
      await user.click(await screen.findByRole('button', { name: 'Pakai Kode Cadangan' }))
      const code = screen.getByLabelText(/^Kode Cadangan/)
      expect(code).toHaveFocus()
      await user.type(code, 'k7q2m-x9dpa')
      await user.click(screen.getByRole('button', { name: 'Verifikasi' }))
      expect(await screen.findByText(/Sisa kode cadangan: 2\. Buat kode baru/)).toBeVisible()
      expect(verifyLoginCode).toHaveBeenCalledWith(CHALLENGE.challenge, 'k7q2m-x9dpa')
    })

    it('checks the code before it is sent', async () => {
      const verifyLoginCode = vi.fn<DataSource['verifyLoginCode']>()
      const { user } = await atCode({ verifyLoginCode })
      await user.type(await screen.findByLabelText(/^Kode dari Aplikasi/), '12a')
      await user.click(screen.getByRole('button', { name: 'Verifikasi' }))
      expect(await screen.findByText('Ketik 6 angka dari aplikasi.')).toBeVisible()
      expect(verifyLoginCode).not.toHaveBeenCalled()
    })

    it('lets a wrong code be typed again, and starts again once the sign-in has ended', async () => {
      const verifyLoginCode = vi
        .fn<DataSource['verifyLoginCode']>()
        .mockRejectedValueOnce(wrong('code', 'WRONG_CODE'))
        .mockRejectedValueOnce(wrong('challenge', 'CODE_TRIES_USED'))
      const { user } = await atCode({ verifyLoginCode })
      const code = await screen.findByLabelText(/^Kode dari Aplikasi/)
      await user.type(code, '111111')
      await user.click(screen.getByRole('button', { name: 'Verifikasi' }))
      expect(await screen.findByText(/^Kodenya belum benar/)).toBeVisible()
      expect(code).toHaveValue('')
      expect(code).toHaveFocus()

      await user.type(code, '222222')
      await user.click(screen.getByRole('button', { name: 'Verifikasi' }))
      expect(await screen.findByRole('alert')).toHaveTextContent('Kode salah 5 kali')
      expect(await emailField()).toHaveValue(EMAIL)
      expect(passwordField()).toBeVisible()
      expect(screen.queryByLabelText(/^Kode dari Aplikasi/)).not.toBeInTheDocument()
    })

    it('goes back to the password on request', async () => {
      const { user, login } = await atCode({})
      await user.click(await screen.findByRole('button', { name: 'Kembali' }))
      expect(passwordField()).toBeVisible()
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
      expect(login).toHaveBeenCalledOnce()
    })
  })

  it('offers to stay signed in only while the site allows it', async () => {
    const user = userEvent.setup()
    const login = vi.fn<DataSource['login']>().mockResolvedValue(person())
    const first = signIn({ login })
    await user.click(await screen.findByRole('checkbox'))
    await user.type(await emailField(), EMAIL)
    await user.type(passwordField(), PASSWORD)
    await user.click(submit())
    await waitFor(() => expect(login).toHaveBeenCalledWith(EMAIL, PASSWORD, true))
    first.unmount()

    const settings = {
      ...defaultSiteSettings(),
      'auth.remember_days': 0,
      'site.support_contact': 'Ruang Bantuan Contoh',
    }
    signIn({ getPublicSettings: () => Promise.resolve(settings) })
    await screen.findByText(/Ruang Bantuan Contoh/)
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })
})
