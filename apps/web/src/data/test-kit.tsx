import type {
  CurrentUser,
  DatasetDetail,
  DatasetFieldDto,
  DatasetListItem,
  GrantDto,
  ImportDatasetMatch,
  ImportPreview,
  RowRequestDto,
  RowsPage,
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
  // Administrators have it on; editors have no reminder here, so pages show only their work.
  two_factor: {
    enabled: admin,
    enabled_at: admin ? '2026-12-01T00:00:00.000Z' : null,
    required: admin,
    must_set_up: false,
    remind: false,
    available: true,
    backup_codes_left: admin ? 10 : null,
  },
})

export const snapshot = (more: Partial<SnapshotDto> = {}): SnapshotDto => ({
  id: '90',
  trigger_code: 'MANUAL',
  status_code: 'READY',
  is_current: true,
  data_as_of: '2026-12-01',
  row_count: 1200,
  row_change_percent: null,
  lost_cells: [],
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
  exact_people: false,
  row_access_code: 'NONE',
  mask_order: [],
  live_rows: null,
  drop_alert_percent: 30,
  refresh_interval_minutes: null,
  next_refresh_at: null,
  fields: [field(), total()],
  relations: [],
  can_view_rows: false,
  row_level: 'NONE',
  latest: snapshot(),
  ...more,
})

/** One page of rows as a reader at level 1 sees them; the columns match dataset(). */
export const rowsPage = (more: Partial<RowsPage> = {}): RowsPage => ({
  columns: [
    { id: '51', label: 'Provinsi', label_en: null, type: 'TEXT', format: {} },
    { id: '52', label: 'Jumlah', label_en: null, type: 'INTEGER', format: {} },
  ],
  rows: [
    ['Bali', 25],
    ['Riau', 31],
  ],
  total: 2,
  page: 1,
  page_size: 50,
  withheld: 0,
  masked: false,
  stamp: { as_of: '2026-12-01', refreshed_at: '2026-12-02T01:00:00.000Z' },
  level: 'MASKED',
  hidden_identity: [],
  revealed: false,
  sortable: true,
  ignored: [],
  people: false,
  ...more,
})

export const grant = (more: Partial<GrantDto> = {}): GrantDto => ({
  id: '30',
  user: { id: '8', display_name: 'Pembaca Contoh', email: 'pembaca@example.test' },
  purpose: 'Bahan rapat wilayah',
  expires_at: '2027-01-10T16:59:59.000Z',
  expired: false,
  granted_by: null,
  granted_at: '2026-12-19T00:00:00.000Z',
  level: 'MASKED',
  ...more,
})

/** A request for a file of detail rows that waits for an administrator. */
export const rowRequest = (more: Partial<RowRequestDto> = {}): RowRequestDto => ({
  id: '70',
  dataset: { id: '5', name: 'Lowongan Contoh', is_people: false },
  workspace: { id: '1', name: 'Ruang Contoh' },
  requester: { id: '8', display_name: 'Pembaca Contoh', email: 'pembaca@example.test' },
  purpose: 'Bahan rapat evaluasi wilayah Januari',
  origin: null,
  filters_text: 'Provinsi: Bali',
  filters: [{ field: '51', op: 'IN', values: ['Bali'] }],
  level: 'MASKED',
  rows: 1250,
  status: 'WAITING',
  real_identity: false,
  decided_by: null,
  decided_at: null,
  note: null,
  failure: null,
  file_bytes: null,
  ready_at: null,
  expires_at: null,
  downloads: 0,
  created_at: '2026-12-21T03:00:00.000Z',
  can_download: false,
  ...more,
})

/** One dataset of a file to import, found here by its name with every column it uses. */
export const datasetMatch = (more: Partial<ImportDatasetMatch> = {}): ImportDatasetMatch => ({
  ref: 'lowongan-contoh',
  name: 'Lowongan Contoh',
  name_en: null,
  source_kind: 'TABLE',
  table: 'lowongan_contoh',
  chosen: '5',
  match: 'NAME',
  same_name: 1,
  fields: [
    { key: 'provinsi', label: 'Provinsi', label_en: 'Province', formula: null, found: true },
    { key: 'jumlah', label: 'Jumlah Lowongan', label_en: null, formula: null, found: true },
  ],
  unlinked: [],
  ...more,
})

/** What the server read in a file of one dashboard with two charts. */
export const importPreview = (more: Partial<ImportPreview> = {}): ImportPreview => ({
  kind: 'DASHBOARD',
  title: 'Pasar Kerja Contoh',
  title_en: null,
  exported_at: '2026-12-21T03:00:00.000Z',
  counts: { worksheets: 2, dashboards: 1, stories: 0, pictures: 0 },
  datasets: [datasetMatch()],
  same_title: [],
  left_out: [],
  refusals: [],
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
