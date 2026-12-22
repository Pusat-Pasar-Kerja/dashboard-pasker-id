import { LOCALES } from '@dashboard/shared'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { resources } from '../../i18n'
import type { DataSource } from '../../services/data-source'
import { person, renderPages } from '../../test/render'
import * as sample from '../../test/samples'
import { expectSoundPage } from '../../test/sound-page'
import { AdminRecoveryPage } from './AdminRecoveryPage'
import { AdminSettingsPage } from './AdminSettingsPage'
import { AdminSpacesPage } from './AdminSpacesPage'
import { AdminUsersPage } from './AdminUsersPage'
import { AuditPage } from './AuditPage'
import { ConnectionsPage } from './ConnectionsPage'
import { RequestsPage } from './RequestsPage'
import { SharesPage } from './SharesPage'

/** The name of a setting in api.env, not a password; named once so it is not taken for one. */
const OTHER_ENV_NAME = 'SOURCE_KEDUA'

const YESTERDAY = new Date(Date.now() - 86_400_000).toISOString()
const FULL: Partial<DataSource> = {
  getCurrentUser: () =>
    Promise.resolve(
      person({ id: '2', system_role: 'SUPER_ADMIN', is_admin: true, is_super_admin: true }),
    ),
  getAdminSummary: () =>
    Promise.resolve({
      pending_requests: 2,
      held_snapshots: 1,
      open_recovery: 1,
      waiting_row_requests: 0,
    }),
  listWorkspaces: () =>
    Promise.resolve([
      sample.space(),
      sample.space({ id: '2', workspace_code: 'LAMA', name: 'Ruang Lama', is_archived: true }),
    ]),
  listRequests: () =>
    Promise.resolve([
      sample.request({ replaces_public: true }),
      sample.request({
        id: '32',
        content: { kind: 'STORY', id: '4', title: 'Cerita Contoh', workspace_code: 'LAMA' },
        blocked_by: [{ dataset_id: '9', name: 'Data Mentah', classification: 'TERTUTUP' }],
      }),
    ]),
  listShares: () =>
    Promise.resolve([
      sample.share(),
      sample.share({ id: '6', slug: 'lama', is_active: false, is_listed: false }),
      sample.share({ id: '7', slug: 'lewat', expires_at: YESTERDAY }),
    ]),
  listAdminConnections: () =>
    Promise.resolve([
      sample.connection(),
      // The older way: the password is a setting on the server, by name.
      sample.connection({
        id: '4',
        name: 'Database Kedua',
        is_active: false,
        dataset_count: 0,
        has_password: false,
        password_set_at: null,
        secret_name: OTHER_ENV_NAME,
        secret_ready: true,
      }),
      sample.connection({
        id: '5',
        name: 'Database Ketiga',
        has_password: false,
        password_set_at: null,
        last_check_status: 'FAILED',
        last_check_message: 'SOURCE_SECRET_MISSING',
      }),
    ]),
  listAdminUsers: () =>
    Promise.resolve([
      sample.account(),
      sample.account({
        id: '2',
        display_name: 'Budi Contoh',
        email: 'budi@contoh.test',
        system_role: 'SUPER_ADMIN',
        is_super_admin: true,
        is_permanent: true,
        workspaces: [],
      }),
      sample.account({
        id: '9',
        display_name: 'Tono Contoh',
        email: 'tono@contoh.test',
        has_password: false,
        last_seen_at: null,
        workspaces: [],
        reset_link: { issued_at: YESTERDAY, expires_at: new Date(Date.now() + 9e6).toISOString() },
      }),
    ]),
  listRecoveryRequests: () =>
    Promise.resolve([
      sample.recoveryRequest(),
      sample.recoveryRequest({ id: '5', kind: 'FORGOT_EMAIL', email: null, user: null }),
    ]),
  getRecoverySummary: () => Promise.resolve({ open_requests: 2, active_links: 1 }),
  listResetLinks: () => Promise.resolve([sample.resetLink()]),
  getSiteSettings: () => Promise.resolve(sample.siteSettings()),
  listAuditLogs: () =>
    Promise.resolve({
      data: [
        sample.logEntry({ changes: [{ field: 'version', old: 3, new: 4 }] }),
        sample.logEntry({ id: '91', created_at: YESTERDAY, action_code: 'DELETE' }),
      ],
      page: 1,
      page_size: 25,
      total: 60,
    }),
}
const EMPTY: Partial<DataSource> = {
  ...FULL,
  listWorkspaces: () => Promise.resolve([]),
  listRequests: () => Promise.resolve([]),
  listShares: () => Promise.resolve([]),
  listAdminConnections: () => Promise.resolve([]),
  listAdminUsers: () => Promise.resolve([]),
  listRecoveryRequests: () => Promise.resolve([]),
  listResetLinks: () => Promise.resolve([]),
  listAuditLogs: () => Promise.resolve({ data: [], page: 1, page_size: 25, total: 0 }),
}

/** Each page with something that only shows once its data has arrived. */
const PAGES: [
  name: string,
  page: ReactNode,
  full: RegExp,
  empty: (locale: 'id' | 'en') => string,
][] = [
  [
    'requests',
    <RequestsPage />,
    /Lowongan 2026/,
    (locale) => resources[locale].common.admin.requests.emptyTitle,
  ],
  [
    'shares',
    <SharesPage />,
    /Lowongan 2026/,
    (locale) => resources[locale].common.admin.shares.emptyTitle,
  ],
  [
    'workspaces',
    <AdminSpacesPage />,
    /LAMA/,
    (locale) => resources[locale].common.admin.spaces.emptyTitle,
  ],
  [
    'connections',
    <ConnectionsPage />,
    /Database Kedua/,
    (locale) => resources[locale].common.admin.connections.emptyTitle,
  ],
  [
    'users',
    <AdminUsersPage />,
    /Tono Contoh/,
    (locale) => resources[locale].common.pages.adminUsers.empty,
  ],
  [
    'recovery',
    <AdminRecoveryPage />,
    /Ganti laptop/,
    (locale) => resources[locale].common.recovery.admin.emptyOpen,
  ],
  [
    'log',
    <AuditPage />,
    /Sari Contoh/,
    (locale) => resources[locale].common.admin.audit.emptyTitle,
  ],
]

describe.each(LOCALES)('administration pages (%s)', (locale) => {
  it.each(PAGES)('%s shows its records', async (_name, page, full) => {
    renderPages([{ path: '/', element: page }], { source: FULL, locale })
    expect((await screen.findAllByText(full)).length).toBeGreaterThan(0)
    expectSoundPage()
  })

  it.each(PAGES)(
    '%s says what to do while there is nothing yet',
    async (_name, page, _full, empty) => {
      renderPages([{ path: '/', element: page }], { source: EMPTY, locale })
      expect(await screen.findByText(empty(locale))).toBeVisible()
      expectSoundPage()
    },
  )

  it('settings show every setting with who changed it last', async () => {
    renderPages([{ path: '/', element: <AdminSettingsPage /> }], { source: FULL, locale })
    expect(await screen.findByDisplayValue('DashBoard oleh Pasker ID')).toBeVisible()
    expect(screen.getByText(/Budi Contoh/)).toBeVisible()
    expectSoundPage()
  })
})

describe('switches that reach the public', () => {
  const { share: SHARE, shares: SHARES, settings: SETTINGS } = resources.id.common.admin
  const { adminSettings: FORM } = resources.id.common.pages

  it('asks before a public page goes off, not before it goes on again', async () => {
    const user = userEvent.setup()
    const updateShare = vi
      .fn<DataSource['updateShare']>()
      .mockImplementation((_id, input) =>
        Promise.resolve(sample.share({ is_active: input.is_active ?? true })),
      )
    renderPages([{ path: '/', element: <SharesPage /> }], {
      source: {
        ...FULL,
        listShares: () => Promise.resolve([sample.share()]),
        updateShare,
      },
    })
    const name = `${SHARE.active}: Lowongan 2026`
    await user.click(await screen.findByRole('switch', { name }))
    expect(updateShare).not.toHaveBeenCalled()
    const dialog = await screen.findByRole('alertdialog', { name: /Lowongan 2026/ })
    await user.click(within(dialog).getByRole('button', { name: SHARES.off }))
    await waitFor(() => expect(updateShare).toHaveBeenLastCalledWith('5', { is_active: false }))
  })

  it('asks before the whole public site closes, and sends only that setting', async () => {
    const user = userEvent.setup()
    const updateSiteSettings = vi
      .fn<DataSource['updateSiteSettings']>()
      .mockResolvedValue(sample.siteSettings({ 'public.enabled': false }))
    renderPages([{ path: '/', element: <AdminSettingsPage /> }], {
      source: { ...FULL, updateSiteSettings },
    })
    const save = await screen.findByRole('button', { name: FORM.save })
    expect(save).toBeDisabled()
    await user.click(screen.getByRole('switch', { name: FORM.publicEnabled }))
    await user.click(save)
    expect(updateSiteSettings).not.toHaveBeenCalled()
    const dialog = await screen.findByRole('alertdialog')
    await user.click(within(dialog).getByRole('button', { name: SETTINGS.off }))
    await waitFor(() =>
      expect(updateSiteSettings).toHaveBeenCalledExactlyOnceWith({ 'public.enabled': false }),
    )
    await waitFor(() => expect(save).toBeDisabled())
  })

  it('leads to the number that the server would refuse', async () => {
    const user = userEvent.setup()
    const updateSiteSettings = vi.fn<DataSource['updateSiteSettings']>()
    renderPages([{ path: '/', element: <AdminSettingsPage /> }], {
      source: { ...FULL, updateSiteSettings },
    })
    const minutes = await screen.findByRole('spinbutton', {
      name: new RegExp(`^${FORM.idleMinutes.replace(/[()]/g, '\\$&')}`),
    })
    await user.clear(minutes)
    await user.type(minutes, '2')
    await user.click(screen.getByRole('button', { name: FORM.save }))
    expect(minutes).toBeInvalid()
    expect(minutes).toHaveFocus()
    expect(updateSiteSettings).not.toHaveBeenCalled()
  })
})

describe('activity log', () => {
  it('asks for what the address says and starts at page one after a new choice', async () => {
    const user = userEvent.setup()
    const listAuditLogs = vi.fn<DataSource['listAuditLogs']>().mockResolvedValue({
      data: [sample.logEntry()],
      page: 2,
      page_size: 25,
      total: 60,
    })
    const { address } = renderPages([{ path: '/', element: <AuditPage /> }], {
      at: '/?jenis=dashboard&halaman=2&orang=bukan-angka',
      source: { ...FULL, listAuditLogs },
    })
    await screen.findAllByText(/Sari Contoh/)
    expect(listAuditLogs).toHaveBeenLastCalledWith(
      expect.objectContaining({ entity_type: 'dashboard', actor_id: '', page: 2 }),
    )
    await user.selectOptions(
      screen.getByRole('combobox', { name: resources.id.common.admin.audit.action.label }),
      'PUBLISH',
    )
    await waitFor(() =>
      expect(listAuditLogs).toHaveBeenLastCalledWith(
        expect.objectContaining({ entity_type: 'dashboard', action: 'PUBLISH', page: 1 }),
      ),
    )
    expect(address()).toContain('tindakan=PUBLISH')
    expect(address()).not.toContain('halaman')
  })
})
