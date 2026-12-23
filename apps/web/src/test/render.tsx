import {
  defaultSiteSettings,
  type CurrentUser,
  type Locale,
  type TwoFactorStatus,
} from '@dashboard/shared'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createMemoryRouter, RouterProvider, type RouteObject } from 'react-router'
import { ToastProvider } from '../components/ui/Toast'
import { createI18n } from '../i18n'
import type { DataSource } from '../services/data-source'
import { DataSourceContext } from '../services/use-data-source'

/**
 * A data source that answers only what the test hands it. Nobody is signed in and the site has
 * its default settings, unless the test says otherwise; any other question fails by name.
 */
export function fakeSource(answers: Partial<DataSource>): DataSource {
  const known: Partial<DataSource> = {
    getCurrentUser: () => Promise.resolve(null),
    getPublicSettings: () => Promise.resolve(defaultSiteSettings()),
    ...answers,
  }
  return new Proxy(known as DataSource, {
    get: (source, name) =>
      Reflect.get(source, name) ??
      (() => Promise.reject(new Error(`This test has no answer to ${String(name)}()`))),
  })
}

/** Renders pages with everything main.tsx gives them. */
export function renderPages(
  routes: RouteObject[],
  {
    at = '/',
    source = {},
    locale = 'id',
  }: { at?: string; source?: Partial<DataSource>; locale?: Locale } = {},
) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter(routes, { initialEntries: [at] })
  const view = render(
    <I18nextProvider i18n={createI18n(locale)}>
      <QueryClientProvider client={client}>
        <DataSourceContext value={fakeSource(source)}>
          <ToastProvider>
            <RouterProvider router={router} />
          </ToastProvider>
        </DataSourceContext>
      </QueryClientProvider>
    </I18nextProvider>,
  )
  const address = () => {
    const { pathname, search, hash } = router.state.location
    return pathname + search + hash
  }
  return { ...view, client, address }
}

/** Two-step verification switched off, with no reminder: what most tests need. */
export const twoFactorOff = (parts: Partial<TwoFactorStatus> = {}): TwoFactorStatus => ({
  enabled: false,
  enabled_at: null,
  required: false,
  must_set_up: false,
  remind: false,
  available: true,
  backup_codes_left: null,
  ...parts,
})

/** Someone who does not exist, with the role the test needs. */
export const person = (parts: Partial<CurrentUser> = {}): CurrentUser => ({
  id: '7',
  display_name: 'Sari Contoh',
  email: 'sari@contoh.test',
  preferred_locale: 'id',
  system_role: null,
  is_admin: false,
  is_super_admin: false,
  workspaces: [
    { id: '1', workspace_code: 'PASAR-KERJA', name: 'Pasar Kerja', role_code: 'EDITOR' },
  ],
  two_factor: twoFactorOff(),
  ...parts,
})
