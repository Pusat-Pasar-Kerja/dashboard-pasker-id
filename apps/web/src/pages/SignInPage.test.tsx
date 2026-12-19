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
