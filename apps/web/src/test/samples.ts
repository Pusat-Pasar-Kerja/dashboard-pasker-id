import {
  defaultSiteSettings,
  type AdminUserDto,
  type AuditLogEntry,
  type ConnectionDto,
  type PublishRequestDto,
  type RecoveryRequestDto,
  type ResetLinkDto,
  type ShareLinkDto,
  type SiteSettingsDto,
  type WorkspaceDto,
} from '@dashboard/shared'

/** Made-up records for the tests: nobody here exists, and every address ends in ".test". */

const SARI = { id: '7', display_name: 'Sari Contoh' }
const BUDI = { id: '2', display_name: 'Budi Contoh' }
/** When a connection's password was typed in; named once so it is not taken for a password. */
const TYPED_AT = '2026-11-30T03:00:00.000Z'

export const request = (parts: Partial<PublishRequestDto> = {}): PublishRequestDto => ({
  id: '31',
  content: { kind: 'DASHBOARD', id: '12', title: 'Lowongan 2026', workspace_code: 'PASAR-KERJA' },
  version_number: 4,
  status_code: 'PENDING',
  request_note: 'Angka November sudah lengkap.',
  decision_note: null,
  requested_by: SARI,
  requested_at: '2026-12-01T03:00:00.000Z',
  decided_by: null,
  decided_at: null,
  replaces_public: false,
  blocked_by: [],
  ...parts,
})

export const share = (parts: Partial<ShareLinkDto> = {}): ShareLinkDto => ({
  id: '5',
  slug: 'lowongan-2026',
  short_code: 'a7k2',
  content: { kind: 'DASHBOARD', id: '12', title: 'Lowongan 2026' },
  workspace_code: 'PASAR-KERJA',
  sizing_code: 'AUTO',
  ratio_width: null,
  ratio_height: null,
  height_px: null,
  min_height_px: 320,
  max_height_px: null,
  fit_code: 'SCROLL',
  toolbar: ['UNDO', 'RESET', 'SHARE'],
  allowed_origins: null,
  locale: null,
  color_mode: 'AUTO',
  is_listed: true,
  is_active: true,
  expires_at: null,
  views_30_days: 1250,
  downloads_30_days: 1,
  ...parts,
})

export const space = (parts: Partial<WorkspaceDto> = {}): WorkspaceDto => ({
  id: '1',
  workspace_code: 'PASAR-KERJA',
  name: 'Pasar Kerja',
  name_en: 'Labour Market',
  description: 'Lowongan dan pencari kerja.',
  is_archived: false,
  role_code: 'EDITOR',
  counts: { dashboards: 2, worksheets: 9, stories: 0, datasets: 3, members: 4 },
  created_at: '2026-11-01T03:00:00.000Z',
  ...parts,
})

export const connection = (parts: Partial<ConnectionDto> = {}): ConnectionDto => ({
  id: '3',
  name: 'Database Contoh',
  workspace_id: null,
  connection_kind: 'MARIADB',
  config: {
    host: 'db.contoh.test',
    port: 3306,
    database: 'contoh',
    user: 'pembaca',
    tls: false,
    allow_sql: true,
    timeout_seconds: 60,
  },
  secret_name: null,
  secret_ready: false,
  has_password: true,
  password_set_at: TYPED_AT,
  is_active: true,
  last_checked_at: '2026-12-01T03:00:00.000Z',
  last_check_status: 'OK',
  last_check_message: null,
  dataset_count: 2,
  ...parts,
})

export const account = (parts: Partial<AdminUserDto> = {}): AdminUserDto => ({
  ...SARI,
  email: 'sari@contoh.test',
  preferred_locale: 'id',
  is_active: true,
  system_role: null,
  is_super_admin: false,
  has_password: true,
  is_permanent: false,
  created_at: '2026-11-01T03:00:00.000Z',
  last_seen_at: '2026-12-01T03:00:00.000Z',
  workspaces: [{ workspace_code: 'PASAR-KERJA', role_code: 'EDITOR' }],
  reset_link: null,
  two_factor: null,
  ...parts,
})

export const resetLink = (parts: Partial<ResetLinkDto> = {}): ResetLinkDto => ({
  id: '8',
  user: { ...SARI, email: 'sari@contoh.test' },
  issued_at: new Date(Date.now() - 3_600_000).toISOString(),
  expires_at: new Date(Date.now() + 23 * 3_600_000).toISOString(),
  issued_by: BUDI,
  request_id: null,
  ...parts,
})

export const recoveryRequest = (parts: Partial<RecoveryRequestDto> = {}): RecoveryRequestDto => ({
  id: '4',
  kind: 'FORGOT_PASSWORD',
  status: 'OPEN',
  name: 'Sari Contoh',
  email: 'sari@contoh.test',
  contact: 'Ruang 5',
  message: 'Ganti laptop minggu lalu.',
  submit_count: 2,
  created_at: '2026-12-01T03:00:00.000Z',
  last_submitted_at: '2026-12-01T04:00:00.000Z',
  user: { ...SARI, email: 'sari@contoh.test', is_active: true, is_permanent: false },
  active_link: null,
  handled_by: null,
  handled_at: null,
  note: null,
  ...parts,
})

export const siteSettings = (parts: Partial<SiteSettingsDto['values']> = {}): SiteSettingsDto => ({
  values: { ...defaultSiteSettings(), ...parts },
  changed: { 'site.name': { at: '2026-12-01T03:00:00.000Z', by: BUDI } },
})

export const logEntry = (parts: Partial<AuditLogEntry> = {}): AuditLogEntry => ({
  id: '90',
  created_at: '2026-12-01T03:00:00.000Z',
  actor: SARI,
  workspace: { id: '1', workspace_code: 'PASAR-KERJA' },
  entity_type: 'dashboard',
  entity_id: '12',
  entity_label: 'Lowongan 2026',
  action_code: 'UPDATE',
  changes: [],
  request_id: null,
  ...parts,
})
