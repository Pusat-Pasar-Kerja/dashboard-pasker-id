import { LOCALES, type CurrentUser, type Locale } from '@dashboard/shared'
import { screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { space } from '../data/test-kit'
import { resources } from '../i18n'
import { RequireAuth } from '../layout/RequireAuth'
import type { DataSource } from '../services/data-source'
import { person, renderPages } from '../test/render'
import { AdminUsersPage } from './admin/AdminUsersPage'
import { RequestsPage } from './admin/RequestsPage'
import { MyRequestsPage } from './MyRequestsPage'
import { ProfilePage } from './ProfilePage'
import { SpaceHomePage } from './space/SpaceHomePage'
import { WorkspacesPage } from './space/WorkspacesPage'

/** Made-up workspaces and people: one with a single workspace, one with two, an administrator. */
const own = space()
const other = space({ id: '2', workspace_code: 'LAIN', name: 'Ruang Lain', name_en: 'Other Space' })
const entry = ({ id, workspace_code, name, role_code }: typeof own) => ({
  id,
  workspace_code,
  name,
  role_code,
})
const ONE = person({ workspaces: [entry(own)] })
const TWO = person({ workspaces: [entry(own), entry(other)] })
const ADMIN = person({ id: '2', system_role: 'ADMIN', is_admin: true })

/** Every list is still empty: only the trail above the title counts here. */
const answers = (me: CurrentUser): Partial<DataSource> => ({
  getCurrentUser: () => Promise.resolve(me),
  getAdminSummary: () =>
    Promise.resolve({
      pending_requests: 0,
      held_snapshots: 0,
      open_recovery: 0,
      waiting_row_requests: 0,
    }),
  listAdminUsers: () => Promise.resolve([]),
  listRequests: () => Promise.resolve([]),
  listWorkspaces: () => Promise.resolve([own, other]),
  getWorkspace: () => Promise.resolve(own),
  listContent: () => Promise.resolve([]),
  listDatasets: () => Promise.resolve([]),
  listMySessions: () => Promise.resolve([]),
  listMyRowRequests: () => Promise.resolve([]),
})

/** The trail step by step: "name -> address" for a link, "[name]" for the page itself. */
async function trail(locale: Locale): Promise<string[]> {
  const nav = await screen.findByRole('navigation', {
    name: resources[locale].common.shell.breadcrumb,
  })
  return within(nav)
    .getAllByRole('listitem')
    .map((step) => {
      const link = within(step).queryByRole('link')
      if (link) return `${link.textContent} -> ${link.getAttribute('href')}`
      const here = step.querySelector('[aria-current="page"]')
      return here ? `[${step.textContent}]` : (step.textContent ?? '')
    })
}

describe.each(LOCALES)('the trail above the title (%s)', (locale) => {
  const { nav: NAV, pages: PAGES } = resources[locale].common
  const name = locale === 'en' ? own.name_en : own.name
  // As in the router: the page appears once the account is known.
  const show = (path: string, page: ReactNode, at: string, me: CurrentUser) => {
    renderPages([{ path, element: <RequireAuth>{page}</RequireAuth> }], {
      at,
      source: answers({ ...me, preferred_locale: locale }),
      locale,
    })
    return trail(locale)
  }

  it('leads from an administration page to where the administration opens', async () => {
    expect(await show('/admin/users', <AdminUsersPage />, '/admin/users', ADMIN)).toEqual([
      `${NAV.adminSection} -> /admin/pengajuan`,
      `[${PAGES.adminUsers.title}]`,
    ])
  })

  it('names the administration without a link where it opens', async () => {
    expect(await show('/admin/pengajuan', <RequestsPage />, '/admin/pengajuan', ADMIN)).toEqual([
      NAV.adminSection,
      `[${NAV.requests}]`,
    ])
  })

  it('puts the profile in the account, which opens there', async () => {
    expect(await show('/profile', <ProfilePage />, '/profile', ONE)).toEqual([
      NAV.account,
      `[${PAGES.profile.title}]`,
    ])
  })

  it('leads from the own requests to the account', async () => {
    expect(await show('/pengajuan-saya', <MyRequestsPage />, '/pengajuan-saya', ONE)).toEqual([
      `${NAV.account} -> /profile`,
      `[${NAV.myRequests}]`,
    ])
  })

  it('has no link to the list of workspaces for somebody with only one', async () => {
    expect(await show('/ruang/:code', <SpaceHomePage />, '/ruang/CONTOH', ONE)).toEqual([
      NAV.space,
      `[${name}]`,
    ])
  })

  it('leads from a workspace to all of them for somebody with more', async () => {
    expect(await show('/ruang/:code', <SpaceHomePage />, '/ruang/CONTOH', TWO)).toEqual([
      `${NAV.allSpaces} -> /ruang`,
      `[${name}]`,
    ])
  })

  it('starts on the list of all workspaces', async () => {
    expect(await show('/ruang', <WorkspacesPage />, '/ruang', ADMIN)).toEqual([
      `[${NAV.allSpaces}]`,
    ])
  })
})
