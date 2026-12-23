import type { CurrentUser, TwoFactorCodes } from '@dashboard/shared'
import { useQuery } from '@tanstack/react-query'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { Link, Outlet } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useCurrentUser } from '../../hooks/queries'
import { resources } from '../../i18n'
import { RequireAuth } from '../../layout/RequireAuth'
import { AdminUsersPage } from '../../pages/admin/AdminUsersPage'
import { ApiClientError } from '../../services/api-client'
import type { DataSource } from '../../services/data-source'
import { person, renderPages, twoFactorOff } from '../../test/render'
import * as sample from '../../test/samples'
import { expectSoundPage } from '../../test/sound-page'
import { TwoFactorReminder } from './TwoFactorReminder'
import { TwoFactorSection } from './TwoFactorSection'

const TEXT = resources.id.common.twoFactor
const SETUP = {
  key: 'JBSW Y3DP EHPK 3PXP JBSW Y3DP EHPK 3PXP',
  uri: 'otpauth://totp/Dashboard%20Pasker%20ID:sari%40contoh.test?secret=JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP&issuer=Dashboard%20Pasker%20ID&algorithm=SHA1&digits=6&period=30',
}
/** Ten made-up backup codes from the easy letters. */
const CODES = [
  'K7Q2M-X9DPA',
  'H3VNC-8RTZE',
  'P6WQX-2MJKD',
  'T9BFR-4HXNA',
  'Z5KMP-7QWEC',
  'A8DNV-3TRHX',
  'M2XZB-6PKQR',
  'R4HWE-9NCTD',
  'E7PJK-5ZMVB',
  'W3QTA-8XHRN',
]
const ON = twoFactorOff({
  enabled: true,
  enabled_at: '2026-12-23T03:00:00.000Z',
  backup_codes_left: 10,
})
const answer = (user: CurrentUser): TwoFactorCodes => ({ backup_codes: CODES, user })

/** The profile part on its own page, as the profile shows it, with a way to leave. */
function ProfilePart() {
  const me = useCurrentUser().data
  if (!me) return null
  return (
    <>
      <h1>Profil Saya</h1>
      <TwoFactorSection user={me} />
      <Link to="/ruang">Ruang Kerja</Link>
    </>
  )
}

const ROUTES = [
  { path: '/profile', element: <ProfilePart /> },
  { path: '/ruang', element: <h1>Daftar Ruang Kerja</h1> },
]

describe('two-step verification on the profile', () => {
  it('turns on with one code from the app and shows the backup codes once', async () => {
    const user = userEvent.setup()
    const startTwoFactor = vi.fn<DataSource['startTwoFactor']>().mockResolvedValue(SETUP)
    const confirmTwoFactor = vi
      .fn<DataSource['confirmTwoFactor']>()
      .mockResolvedValue(answer(person({ two_factor: ON })))
    renderPages(ROUTES, {
      at: '/profile',
      source: { getCurrentUser: () => Promise.resolve(person()), startTwoFactor, confirmTwoFactor },
    })
    expect(await screen.findByText(TEXT.off)).toBeVisible()
    await user.click(screen.getByRole('button', { name: TEXT.setUp }))

    expect(await screen.findByRole('img', { name: TEXT.setup.qr })).toBeVisible()
    expect(screen.getByText(SETUP.key)).toBeVisible()
    const field = screen.getByLabelText(/^Kode dari Aplikasi/)
    // A backup code cannot prove that the key was scanned.
    await user.type(field, 'K7Q2M-X9DPA')
    await user.click(screen.getByRole('button', { name: TEXT.setup.turnOn }))
    expect(await screen.findByText(TEXT.code.appInvalid)).toBeVisible()
    expect(confirmTwoFactor).not.toHaveBeenCalled()

    await user.clear(field)
    await user.type(field, '123456')
    await user.click(screen.getByRole('button', { name: TEXT.setup.turnOn }))
    const list = await screen.findByRole('list', { name: TEXT.codes.list })
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(CODES.map((code, index) => `${index + 1}.${code}`))
    expect(confirmTwoFactor).toHaveBeenCalledExactlyOnceWith('123456')
    expectSoundPage()

    // Done only once the codes are saved; leaving before that asks first.
    const done = screen.getByRole('button', { name: 'Selesai' })
    expect(done).toBeDisabled()
    await user.click(screen.getByRole('link', { name: 'Ruang Kerja' }))
    const leave = await screen.findByRole('alertdialog', { name: TEXT.codes.leaveTitle })
    await user.click(within(leave).getByRole('button', { name: 'Batal' }))
    expect(screen.getByRole('list', { name: TEXT.codes.list })).toBeVisible()

    await user.click(screen.getByRole('checkbox', { name: TEXT.codes.saved }))
    expect(done).toBeEnabled()
    await user.click(done)
    expect(await screen.findByText(TEXT.turnedOn)).toBeVisible()
    expect(screen.queryByText(CODES[0] as string)).not.toBeInTheDocument()
    expect(screen.getByText(TEXT.on)).toBeVisible()
    expect(
      screen.getByText(/^Aktif sejak .*Kode cadangan yang belum dipakai: 10 dari 10\.$/),
    ).toBeVisible()
    for (const name of [TEXT.newCodes, TEXT.move, TEXT.turnOff]) {
      expect(screen.getByRole('button', { name })).toBeVisible()
    }
    expect(startTwoFactor).toHaveBeenCalledOnce()
  })

  it('makes new codes after the password and a code, and reminds when few are left', async () => {
    const user = userEvent.setup()
    const newBackupCodes = vi
      .fn<DataSource['newBackupCodes']>()
      .mockResolvedValue(answer(person({ two_factor: ON })))
    renderPages(ROUTES, {
      at: '/profile',
      source: {
        getCurrentUser: () =>
          Promise.resolve(person({ two_factor: { ...ON, backup_codes_left: 2 } })),
        newBackupCodes,
      },
    })
    expect(await screen.findByText(TEXT.codesLowNote)).toBeVisible()
    await user.click(screen.getByRole('button', { name: TEXT.newCodes }))
    const dialog = await screen.findByRole('dialog', { name: TEXT.newCodes })
    await user.click(within(dialog).getByRole('button', { name: TEXT.check.newCodesSubmit }))
    expect(within(dialog).getByText('Wajib diisi')).toBeVisible()
    expect(within(dialog).getByText(TEXT.code.eitherInvalid)).toBeVisible()
    expect(newBackupCodes).not.toHaveBeenCalled()

    await user.type(within(dialog).getByLabelText(/^Kata Sandi/), 'kata-sandi-contoh')
    await user.type(
      within(dialog).getByLabelText(/^Kode dari Aplikasi atau Kode Cadangan/),
      'h3vnc 8rtze',
    )
    await user.click(within(dialog).getByRole('button', { name: TEXT.check.newCodesSubmit }))
    expect(await screen.findByRole('list', { name: TEXT.codes.list })).toBeVisible()
    expect(newBackupCodes).toHaveBeenCalledExactlyOnceWith('kata-sandi-contoh', 'h3vnc 8rtze')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('says which part was wrong when the server refuses', async () => {
    const user = userEvent.setup()
    const refusal = new ApiClientError(422, 'VALIDATION_ERROR', '', null, [
      { field: 'password', message: 'WRONG_PASSWORD' },
    ])
    renderPages(ROUTES, {
      at: '/profile',
      source: {
        getCurrentUser: () => Promise.resolve(person({ two_factor: ON })),
        turnOffTwoFactor: () => Promise.reject(refusal),
      },
    })
    await user.click(await screen.findByRole('button', { name: TEXT.turnOff }))
    const dialog = await screen.findByRole('dialog', { name: TEXT.turnOff })
    await user.type(within(dialog).getByLabelText(/^Kata Sandi/), 'bukan-kata-sandi')
    await user.type(within(dialog).getByLabelText(/^Kode dari Aplikasi atau/), '123456')
    await user.click(within(dialog).getByRole('button', { name: TEXT.check.offSubmit }))
    expect(await within(dialog).findByText('Kata sandi saat ini belum benar.')).toBeVisible()
    expect(within(dialog).getByLabelText(/^Kata Sandi/)).toHaveValue('')
  })

  it('cannot be switched off by an administrator', async () => {
    renderPages(ROUTES, {
      at: '/profile',
      source: {
        getCurrentUser: () =>
          Promise.resolve(
            person({
              system_role: 'ADMIN',
              is_admin: true,
              two_factor: { ...ON, required: true },
            }),
          ),
      },
    })
    expect(await screen.findByText(TEXT.requiredNote)).toBeVisible()
    expect(screen.getByRole('button', { name: TEXT.move })).toBeVisible()
    expect(screen.queryByRole('button', { name: TEXT.turnOff })).not.toBeInTheDocument()
  })

  it('explains why nothing can be set up while the server has no key', async () => {
    renderPages(ROUTES, {
      at: '/profile',
      source: {
        getCurrentUser: () =>
          Promise.resolve(person({ two_factor: twoFactorOff({ available: false }) })),
      },
    })
    expect(await screen.findByText(TEXT.unavailableNote)).toBeVisible()
    expect(screen.queryByRole('button', { name: TEXT.setUp })).not.toBeInTheDocument()
  })
})

describe('required for administrators', () => {
  const ADMIN = { system_role: 'ADMIN' as const, is_admin: true, workspaces: [] }
  const waiting = person({
    ...ADMIN,
    two_factor: twoFactorOff({ required: true, must_set_up: true }),
  })
  const ready = person({ ...ADMIN, two_factor: { ...ON, required: true } })
  const routes = (page: ReactNode) => [
    {
      element: (
        <RequireAuth>
          <Outlet />
        </RequireAuth>
      ),
      children: [{ path: '/admin/akun', element: page }],
    },
  ]

  it('stands in for the page until it is set up, then the page appears', async () => {
    const user = userEvent.setup()
    const { address } = renderPages(routes(<h1>Halaman Akun</h1>), {
      at: '/admin/akun?q=sari',
      source: {
        getCurrentUser: () => Promise.resolve(waiting),
        startTwoFactor: () => Promise.resolve(SETUP),
        confirmTwoFactor: () => Promise.resolve(answer(ready)),
      },
    })
    expect(await screen.findByRole('heading', { level: 1, name: TEXT.setUp })).toBeVisible()
    expect(screen.getByText(TEXT.required.intro)).toBeVisible()
    expect(screen.queryByText('Halaman Akun')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Keluar' })).toBeVisible()

    await user.type(await screen.findByLabelText(/^Kode dari Aplikasi/), '654321')
    await user.click(screen.getByRole('button', { name: TEXT.setup.turnOn }))
    await user.click(await screen.findByRole('checkbox', { name: TEXT.codes.saved }))
    // The codes stay until they are saved, even though verification is on already.
    expect(screen.queryByText('Halaman Akun')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Selesai' }))
    expect(await screen.findByRole('heading', { name: 'Halaman Akun' })).toBeVisible()
    expect(address()).toBe('/admin/akun?q=sari')
  })

  it('asks who this is again when the server holds a request', async () => {
    function HeldPage() {
      useQuery({
        queryKey: ['held'],
        queryFn: () => Promise.reject(new ApiClientError(403, 'TWO_FACTOR_REQUIRED', '', null)),
      })
      return <h1>Halaman Akun</h1>
    }
    const getCurrentUser = vi
      .fn<DataSource['getCurrentUser']>()
      .mockResolvedValueOnce(person({ ...ADMIN }))
      .mockResolvedValue(waiting)
    renderPages(routes(<HeldPage />), {
      at: '/admin/akun',
      source: { getCurrentUser, startTwoFactor: () => Promise.resolve(SETUP) },
    })
    expect(await screen.findByRole('heading', { level: 1, name: TEXT.setUp })).toBeVisible()
    expect(getCurrentUser).toHaveBeenCalledTimes(2)
  })
})

describe('reset by an administrator', () => {
  const LEAD = person({ id: '2', system_role: 'SUPER_ADMIN', is_admin: true, is_super_admin: true })
  const accounts = [
    sample.account({ two_factor: { enabled_at: '2026-12-20T03:00:00.000Z' } }),
    sample.account({
      id: '2',
      display_name: 'Budi Contoh',
      email: 'budi@contoh.test',
      system_role: 'SUPER_ADMIN',
      is_super_admin: true,
      is_permanent: true,
      workspaces: [],
      two_factor: { enabled_at: '2026-12-01T03:00:00.000Z' },
    }),
    sample.account({ id: '9', display_name: 'Tono Contoh', email: 'tono@contoh.test' }),
  ]
  const menuOf = (name: string) =>
    screen.getByRole('button', {
      name: resources.id.common.admin.actionsFor.replace('{{name}}', name),
    })

  it('turns it off after a question, and keeps the owner to the server', async () => {
    const user = userEvent.setup()
    const resetUserTwoFactor = vi.fn<DataSource['resetUserTwoFactor']>().mockResolvedValue()
    renderPages([{ path: '/', element: <AdminUsersPage /> }], {
      source: {
        getCurrentUser: () => Promise.resolve(LEAD),
        listAdminUsers: () => Promise.resolve(accounts),
        resetUserTwoFactor,
      },
    })
    await screen.findByText('Tono Contoh')
    expect(screen.getAllByText(/Verifikasi Dua Langkah:/)).toHaveLength(3)

    await user.click(menuOf('Sari Contoh'))
    await user.click(await screen.findByRole('button', { name: TEXT.admin.reset }))
    const dialog = await screen.findByRole('alertdialog', {
      name: 'Reset verifikasi dua langkah Sari Contoh?',
    })
    expect(resetUserTwoFactor).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: TEXT.admin.reset }))
    await waitFor(() => expect(resetUserTwoFactor).toHaveBeenCalledExactlyOnceWith('7'))
    expect(
      await screen.findByText('Verifikasi dua langkah Sari Contoh sudah di-reset.'),
    ).toBeVisible()

    // The owner, who is also this administrator: dimmed, with the reason under it.
    await user.click(menuOf('Budi Contoh'))
    const owner = await screen.findByRole('button', { name: TEXT.admin.reset })
    expect(owner).toBeDisabled()
    expect(owner).toHaveAccessibleDescription(TEXT.admin.ownerNote)
  })
})

describe('reminder for editors', () => {
  beforeEach(() => window.sessionStorage.clear())
  const editor = person({ two_factor: twoFactorOff({ remind: true }) })
  const show = (at = '/ruang') =>
    renderPages(
      [
        { path: '/ruang', element: <TwoFactorReminder /> },
        { path: '/profile', element: <TwoFactorReminder /> },
      ],
      { at, source: { getCurrentUser: () => Promise.resolve(editor) } },
    )

  it('leads to the profile and stays closed for this tab', async () => {
    const user = userEvent.setup()
    const first = show()
    const reminder = await screen.findByRole('status')
    expect(reminder).toHaveTextContent(TEXT.reminder.body)
    expect(within(reminder).getByRole('link', { name: TEXT.reminder.action })).toHaveAttribute(
      'href',
      '/profile#verifikasi-dua-langkah',
    )
    await user.click(within(reminder).getByRole('button', { name: TEXT.reminder.close }))
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    first.unmount()

    show()
    await waitFor(() => expect(screen.queryByText(TEXT.reminder.body)).not.toBeInTheDocument())
  })

  it('stays away from the profile, where it is set up', async () => {
    const view = show('/profile')
    await waitFor(() => expect(view.client.getQueryData(['me'])).toBeDefined())
    expect(screen.queryByText(TEXT.reminder.body)).not.toBeInTheDocument()
  })
})
