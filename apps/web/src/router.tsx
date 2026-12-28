import type { ComponentType } from 'react'
import { createBrowserRouter, Navigate, type RouteObject } from 'react-router'
import { AppShell } from './layout/AppShell'
import { FirstLoad } from './layout/FirstLoad'
import { PublicFrame } from './layout/PublicSiteLayout'
import { RequireAuth } from './layout/RequireAuth'
import { ROUTER_BASE } from './lib/env'
import { BrokenPage } from './pages/BrokenPage'
import { GalleryPage } from './pages/GalleryPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { NotFoundRoute } from './pages/NotFoundRoute'

/**
 * Every page except the gallery is loaded on demand: a visitor who only looks at one
 * dashboard never downloads the editors.
 */
const page = (load: () => Promise<ComponentType>): Pick<RouteObject, 'lazy'> => ({
  lazy: async () => ({ Component: await load() }),
})

/** Pages that use the whole width; the left panel waits behind the menu button. */
const WIDE = { wide: true }

const space: RouteObject[] = [
  { index: true, ...page(async () => (await import('./pages/space/SpaceHomePage')).SpaceHomePage) },
  {
    path: 'dashboard',
    ...page(async () => (await import('./pages/space/ContentListPage')).DashboardListPage),
  },
  {
    path: 'worksheet',
    ...page(async () => (await import('./pages/space/ContentListPage')).WorksheetListPage),
  },
  {
    path: 'story',
    ...page(async () => (await import('./pages/space/ContentListPage')).StoryListPage),
  },
  {
    path: 'dashboard/baru',
    handle: WIDE,
    ...page(async () => (await import('./pages/space/DashboardEditorPage')).DashboardEditorPage),
  },
  {
    path: 'dashboard/:id/ubah',
    handle: WIDE,
    ...page(async () => (await import('./pages/space/DashboardEditorPage')).DashboardEditorPage),
  },
  {
    path: 'worksheet/baru',
    handle: WIDE,
    ...page(async () => (await import('./pages/space/WorksheetEditorPage')).WorksheetEditorPage),
  },
  {
    path: 'worksheet/:id/ubah',
    handle: WIDE,
    ...page(async () => (await import('./pages/space/WorksheetEditorPage')).WorksheetEditorPage),
  },
  {
    path: 'story/baru',
    handle: WIDE,
    ...page(async () => (await import('./pages/space/StoryEditorPage')).StoryEditorPage),
  },
  {
    path: 'story/:id/ubah',
    handle: WIDE,
    ...page(async () => (await import('./pages/space/StoryEditorPage')).StoryEditorPage),
  },
  {
    path: ':kind/:id',
    handle: WIDE,
    ...page(async () => (await import('./pages/space/ContentViewPage')).ContentViewPage),
  },
  { path: 'data', ...page(async () => (await import('./pages/data/DatasetsPage')).DatasetsPage) },
  {
    path: 'data/baru',
    ...page(async () => (await import('./pages/data/NewDatasetPage')).NewDatasetPage),
  },
  {
    path: 'data/:id',
    ...page(async () => (await import('./pages/data/DatasetPage')).DatasetPage),
  },
  { path: 'sql', ...page(async () => (await import('./pages/data/SqlLabPage')).SqlLabPage) },
  {
    path: 'anggota',
    ...page(async () => (await import('./pages/space/MembersPage')).MembersPage),
  },
  { path: 'sampah', ...page(async () => (await import('./pages/space/TrashPage')).TrashPage) },
]

const admin: RouteObject[] = [
  { index: true, element: <Navigate to="pengajuan" replace /> },
  {
    path: 'pengajuan',
    ...page(async () => (await import('./pages/admin/RequestsPage')).RequestsPage),
  },
  {
    path: 'unduhan',
    ...page(async () => (await import('./pages/admin/RowRequestsPage')).RowRequestsPage),
  },
  { path: 'tayangan', ...page(async () => (await import('./pages/admin/SharesPage')).SharesPage) },
  {
    path: 'users',
    ...page(async () => (await import('./pages/admin/AdminUsersPage')).AdminUsersPage),
  },
  {
    path: 'recovery',
    ...page(async () => (await import('./pages/admin/AdminRecoveryPage')).AdminRecoveryPage),
  },
  {
    path: 'ruang',
    ...page(async () => (await import('./pages/admin/AdminSpacesPage')).AdminSpacesPage),
  },
  {
    path: 'koneksi',
    ...page(async () => (await import('./pages/admin/ConnectionsPage')).ConnectionsPage),
  },
  {
    path: 'settings',
    ...page(async () => (await import('./pages/admin/AdminSettingsPage')).AdminSettingsPage),
  },
  { path: 'audit', ...page(async () => (await import('./pages/admin/AuditPage')).AuditPage) },
  {
    path: 'kesehatan',
    ...page(async () => (await import('./pages/admin/HealthPage')).HealthPage),
  },
]

const pages: RouteObject[] = [
  {
    // One frame for the public pages: header and footer stay, only the page changes.
    element: <PublicFrame />,
    children: [
      { path: '/', element: <GalleryPage /> },
      { path: '/lihat/:slug', ...page(async () => (await import('./pages/SharePage')).SharePage) },
      {
        path: '/lihat/:slug/semua',
        ...page(async () => (await import('./pages/ShareInsidePage')).ShareInsidePage),
      },
      { path: '/panduan', ...page(async () => (await import('./pages/GuidePage')).GuidePage) },
      { path: '/login', ...page(async () => (await import('./pages/SignInPage')).SignInPage) },
      { path: '/recover', ...page(async () => (await import('./pages/RecoverPage')).RecoverPage) },
      {
        path: '/reset-password',
        ...page(async () => (await import('./pages/ResetPasswordPage')).ResetPasswordPage),
      },
    ],
  },
  { path: '/embed/:slug', ...page(async () => (await import('./pages/EmbedPage')).EmbedPage) },
  {
    element: (
      <RequireAuth>
        <AppShell />
      </RequireAuth>
    ),
    children: [
      { path: '/profile', ...page(async () => (await import('./pages/ProfilePage')).ProfilePage) },
      {
        path: '/pengajuan-saya',
        ...page(async () => (await import('./pages/MyRequestsPage')).MyRequestsPage),
      },
      {
        path: '/ruang',
        ...page(async () => (await import('./pages/space/WorkspacesPage')).WorkspacesPage),
      },
      { path: '/ruang/:code', children: space },
      {
        path: '/admin',
        ...page(async () => (await import('./pages/admin/AdminGate')).AdminGate),
        children: admin,
      },
      { path: '/ruang/:code/*', element: <NotFoundPage /> },
      { path: '/admin/*', element: <NotFoundPage /> },
    ],
  },
  // Four letters and digits: a short link or a printed QR code.
  { path: '/:code', ...page(async () => (await import('./pages/ShortLinkPage')).ShortLinkPage) },
  { path: '*', element: <NotFoundRoute /> },
]

export const routes: RouteObject[] = [
  { HydrateFallback: FirstLoad, ErrorBoundary: BrokenPage, children: pages },
]

export const createAppRouter = () => createBrowserRouter(routes, { basename: ROUTER_BASE })
