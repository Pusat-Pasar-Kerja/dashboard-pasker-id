import type {
  CurrentUser,
  DatasetDetail,
  DatasetFieldDto,
  DatasetListItem,
  SnapshotDto,
  WorkspaceDto,
} from '@dashboard/shared'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { createMemoryRouter, parsePath, RouterProvider } from 'react-router'
import { ToastProvider } from '../components/ui/Toast'
import { createI18n } from '../i18n'
import type { DataSource } from '../services/data-source'
import { DataSourceContext } from '../services/use-data-source'

/** Made-up people, workspaces and data for the tests of these screens, and a page to show. */

export const space = (more: Partial<WorkspaceDto> = {}): WorkspaceDto => ({
  id: '1',
  workspace_code: 'CONTOH',
  name: 'Ruang Contoh',
  name_en: 'Example Space',
  description: null,
  is_archived: false,
  role_code: 'EDITOR',
  counts: { dashboards: 0, worksheets: 0, stories: 0, datasets: 0, members: 1 },
  created_at: '2026-12-01T00:00:00.000Z',
  ...more,
})

export const person = (admin: boolean, spaces: WorkspaceDto[] = [space()]): CurrentUser => ({
  id: '7',
  display_name: 'Orang Contoh',
  email: 'orang@example.test',
  preferred_locale: 'id',
  system_role: admin ? 'ADMIN' : null,
  is_admin: admin,
  is_super_admin: false,
  workspaces: spaces.map(({ id, workspace_code, name, role_code }) => ({
    id,
    workspace_code,
    name,
    role_code,
  })),
})

export const snapshot = (more: Partial<SnapshotDto> = {}): SnapshotDto => ({
  id: '90',
  trigger_code: 'MANUAL',
  status_code: 'READY',
  is_current: true,
  data_as_of: '2026-12-01',
  row_count: 1200,
  row_change_percent: null,
  file_bytes: 1000,
  error_message: null,
  started_by: { id: '7', display_name: 'Orang Contoh' },
  approved_by: null,
  started_at: '2026-12-02T01:00:00.000Z',
  finished_at: '2026-12-02T01:00:05.000Z',
  ...more,
})

export const listItem = (more: Partial<DatasetListItem> = {}): DatasetListItem => ({
  id: '5',
  name: 'Lowongan Contoh',
  name_en: null,
  description: null,
  source_kind: 'TABLE',
  source_label: 'Sumber Contoh',
  classification_code: 'TERBATAS',
  is_people: false,
  status_code: 'READY',
  row_count: 1200,
  stamp: { as_of: '2026-12-01', refreshed_at: '2026-12-02T01:00:00.000Z' },
  attention: null,
  worksheet_count: 2,
  updated_at: '2026-12-02T01:00:00.000Z',
  ...more,
})

export const field = (more: Partial<DatasetFieldDto> = {}): DatasetFieldDto => ({
  id: '51',
  field_key: 'provinsi',
  label: 'Provinsi',
  label_en: null,
  description: null,
  description_en: null,
  field_role: 'DIMENSION',
  data_type: 'TEXT',
  default_aggregation: 'NONE',
  formula: null,
  format: {},
  is_hidden: false,
  used_by: 0,
  ...more,
})

export const total = (more: Partial<DatasetFieldDto> = {}): DatasetFieldDto =>
  field({
    id: '52',
    field_key: 'jumlah',
    label: 'Jumlah',
    field_role: 'MEASURE',
    data_type: 'INTEGER',
    default_aggregation: 'SUM',
    ...more,
  })

export const dataset = (more: Partial<DatasetDetail> = {}): DatasetDetail => ({
  ...listItem(),
  workspace_id: '1',
  connection: { id: '4', name: 'Database Contoh' },
  source: { kind: 'TABLE', table: 'lowongan' },
  source_file_name: null,
  prep_steps: [],
  data_producer: null,
  source_label_en: null,
  people_field_key: null,
  min_cell_size: 10,
  row_access_code: 'NONE',
  mask_order: [],
  drop_alert_percent: 30,
  refresh_interval_minutes: null,
  next_refresh_at: null,
  fields: [field(), total()],
  relations: [],
  can_view_rows: false,
  latest: snapshot(),
  ...more,
})

/** Only the questions a test expects are answered; any other one fails loudly. */
function answering(answers: Partial<DataSource>): DataSource {
  const all: Partial<DataSource> = {
    getPublicSettings: () => Promise.reject(new Error('not needed here')),
    ...answers,
  }
  return new Proxy(all as DataSource, {
    get(target, name) {
      const answer = Reflect.get(target, name) as unknown
      if (answer === undefined && typeof name === 'string') {
        return () => Promise.reject(new Error(`no answer for ${name}`))
      }
      return answer
    },
  })
}

/** Show one page of the site at an address, with a server that answers what the test says. */
export function showPage(
  path: string,
  page: ReactNode,
  at: string,
  answers: Partial<DataSource>,
  options: { state?: unknown; elsewhere?: string[] } = {},
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  const router = createMemoryRouter(
    [
      { path, element: page },
      ...(options.elsewhere ?? []).map((other) => ({ path: other, element: <p>{other}</p> })),
    ],
    {
      initialEntries: [{ ...parsePath(at), state: options.state }],
    },
  )
  render(
    <I18nextProvider i18n={createI18n('id')}>
      <QueryClientProvider client={client}>
        <DataSourceContext value={answering(answers)}>
          <ToastProvider>
            <RouterProvider router={router} />
          </ToastProvider>
        </DataSourceContext>
      </QueryClientProvider>
    </I18nextProvider>,
  )
  return { router, user: userEvent.setup() }
}
