import {
  CLASSIFICATIONS,
  COLOR_MODES,
  FIT_CODES,
  isOneOf,
  LOCALES,
  ROW_ACCESS,
  ROW_LEVELS,
  SIZING_CODES,
  SOURCE_KINDS,
  SYSTEM_ROLES,
  TOOLBAR_BUTTONS,
  VISIBILITIES,
  WORKSPACE_ROLES,
  type AuditChange,
  type AuditLogEntry,
  type Locale,
  type SiteSettingKey,
} from '@dashboard/shared'
import type { TFunction } from 'i18next'
import { formatBytes } from '../../lib/format'
import { SETTING_TEXT } from './site-settings'

/** Every kind of entry the server writes; the filters offer them in this order. */
export const AUDIT_ACTIONS = [
  'CREATE',
  'UPDATE',
  'DELETE',
  'RESTORE',
  'PURGE',
  'PUBLISH',
  'REQUEST_PUBLIC',
  'REQUEST_CANCEL',
  'REQUEST_REJECT',
  'PUBLIC_ON',
  'PUBLIC_OFF',
  'REFRESH',
  'SNAPSHOT_APPROVE',
  'SNAPSHOT_REJECT',
  'VIEW_ROWS',
  'REVEAL_IDENTITY',
  'REQUEST_ROWS',
  'CANCEL_ROWS',
  'APPROVE_ROWS',
  'RETRY_ROWS',
  'REJECT_ROWS',
  'EXPORT',
  'DOWNLOAD_ROWS',
  'IMPORT',
  'UPDATE_FROM_FILE',
  'SQL_RUN',
  'GRANT',
  'REVOKE',
  'STATUS_CHANGE',
  'LOGIN',
  'LOGOUT',
  'PASSWORD_CHANGE',
  'PASSWORD_RESET',
  'TWO_FACTOR_ON',
  'TWO_FACTOR_OFF',
  'TWO_FACTOR_RESET',
  'TWO_FACTOR_BACKUP_CODES',
  'TWO_FACTOR_MOVE',
] as const
export type AuditAction = (typeof AUDIT_ACTIONS)[number]

// Also the order of the type filter on the activity log: the same as the workspace menu.
export const AUDIT_ENTITIES = [
  'worksheet',
  'dashboard',
  'story',
  'dataset',
  'relation',
  'file',
  'connection',
  'workspace',
  'workspace_member',
  'user',
  'recovery_request',
  'reset_link',
  'system_setting',
] as const
export type AuditEntity = (typeof AUDIT_ENTITIES)[number]

const isAction = isOneOf(AUDIT_ACTIONS)
const isEntity = isOneOf(AUDIT_ENTITIES)
const TRASHED: AuditEntity[] = ['dashboard', 'worksheet', 'story', 'dataset']

/** Names of people by account number, for entries that only hold the number. */
export type People = ReadonlyMap<string, string>

const valueAt = (entry: AuditLogEntry, field: string, side: 'old' | 'new' = 'new') =>
  entry.changes.find((change) => change.field === field)?.[side] ?? null
const has = (entry: AuditLogEntry, field: string, side: 'old' | 'new' = 'new') =>
  valueAt(entry, field, side) !== null

/**
 * One action code covers several things a person did (turning a link off and taking a page
 * back are both PUBLIC_OFF), so the sentence also looks at what was recorded.
 */
export function sentenceKey(entry: AuditLogEntry) {
  const action: AuditAction = isAction(entry.action_code) ? entry.action_code : 'UPDATE'
  const { entity_type: type } = entry
  const on = valueAt(entry, 'is_active')
  if (type === 'workspace_member') {
    if (action === 'CREATE') return 'MEMBER_ADD'
    return action === 'DELETE' ? 'MEMBER_REMOVE' : 'MEMBER_CHANGE'
  }
  if (action === 'DELETE' && isEntity(type) && TRASHED.includes(type)) return 'TRASH'
  if (action === 'LOGOUT' && has(entry, 'scope')) return 'LOGOUT_OTHERS'
  if (action === 'LOGIN') {
    const step = valueAt(entry, 'second_step')
    if (step === 'APP_CODE') return 'LOGIN_APP_CODE'
    if (step === 'BACKUP_CODE') return 'LOGIN_BACKUP_CODE'
  }
  if (action === 'PUBLISH') {
    return valueAt(entry, 'visibility') === 'PRIVATE' ? 'UNPUBLISH' : 'PUBLISH'
  }
  if (action === 'PUBLIC_ON' && on !== null) return 'LINK_ON'
  if (action === 'PUBLIC_OFF' && on !== null) return 'LINK_OFF'
  if (action === 'REFRESH' && !entry.actor) {
    return valueAt(entry, 'status') === 'HELD' ? 'REFRESH_HELD' : 'REFRESH_AUTO'
  }
  // Files are now made by the website after an approval; older entries were downloads.
  if (action === 'EXPORT' && !entry.actor) return 'EXPORT_READY'
  if (action === 'GRANT') return has(entry, 'purpose') ? 'GRANT_ROWS' : 'GRANT_RULE'
  if (action === 'REVOKE' && type === 'dataset') {
    return has(entry, 'rule', 'old') ? 'REVOKE_RULE' : 'REVOKE_ROWS'
  }
  if (action === 'UPDATE') {
    if (type === 'user' && entry.actor?.id === entry.entity_id) return 'OWN_PROFILE'
    if (type === 'workspace' && typeof valueAt(entry, 'is_archived') === 'boolean') {
      return valueAt(entry, 'is_archived') ? 'ARCHIVE' : 'UNARCHIVE'
    }
    if ((type === 'user' || type === 'connection') && typeof on === 'boolean') {
      return on ? 'TURN_ON' : 'TURN_OFF'
    }
    const content = type === 'dashboard' || type === 'worksheet' || type === 'story'
    if (content && !has(entry, 'version')) return 'LINK_UPDATE'
  }
  return action
}

/** The thing itself with its name, e.g. `dashboard "Pasar Kerja 2026"`. */
function thingOf(t: TFunction, entry: AuditLogEntry): string {
  if (!isEntity(entry.entity_type)) return t('admin.audit.unknownThing')
  const left = valueAt(entry, 'left')
  const right = valueAt(entry, 'right')
  const name =
    entry.entity_type === 'relation'
      ? left && right
        ? t('admin.audit.pair', { left: String(left), right: String(right) })
        : null
      : entry.entity_label
  return name
    ? t(`admin.audit.thing.${entry.entity_type}`, { name })
    : t(`admin.audit.nameless.${entry.entity_type}`)
}

/** Who did it; entries without an account come from the website itself or from a visitor. */
export function actorOf(t: TFunction, entry: AuditLogEntry): string {
  if (entry.actor) return entry.actor.display_name
  // A command on the server (create-admin, protect-admin): someone with access to the server.
  if (entry.request_id?.startsWith('cli:')) return t('admin.audit.serverTeam')
  if (['REFRESH', 'PURGE', 'EXPORT'].includes(entry.action_code)) return t('admin.system')
  if (entry.action_code === 'PASSWORD_RESET') return t('admin.audit.accountOwner')
  if (entry.entity_type === 'recovery_request') return t('admin.audit.visitor')
  return t('admin.deletedAccount')
}

/** What happened, to be read right after the name of the person. */
export function sentenceOf(t: TFunction, entry: AuditLogEntry): string {
  const role = valueAt(entry, 'role_code')
  return t(`admin.audit.did.${sentenceKey(entry)}`, {
    thing: thingOf(t, entry),
    name: entry.entity_label ?? t('admin.audit.someone'),
    space: entry.workspace?.workspace_code ?? '-',
    role: isOneOf(WORKSPACE_ROLES)(role) ? t(`codes.role.${role}`) : '-',
  })
}

/** Field of an entry -> name of its text (admin.audit.field.*). */
const FIELD_TEXT = {
  name: 'name',
  title: 'title',
  display_name: 'name',
  name_en: 'nameEn',
  description: 'description',
  email: 'email',
  workspace_code: 'code',
  role_code: 'role',
  system_role: 'siteRole',
  is_active: 'active',
  is_listed: 'listed',
  preferred_locale: 'language',
  locale: 'language',
  host: 'host',
  port: 'port',
  database: 'database',
  user: 'dbUser',
  tls: 'tls',
  allow_sql: 'allowSql',
  timeout_seconds: 'timeout',
  secret_name: 'secret',
  // Only that the password of a connection changed, never what it is.
  credential: 'password',
  source_kind: 'sourceKind',
  is_people: 'people',
  classification_code: 'classification',
  min_cell_size: 'minCell',
  exact_people: 'exactPeople',
  row_access_code: 'rowAccess',
  rows: 'rows',
  // What came in with "Impor dari Berkas".
  file_name: 'fileName',
  worksheets: 'charts',
  dashboards: 'dashboards',
  stories: 'stories',
  pictures: 'pictures',
  filters: 'filters',
  searched: 'searched',
  page: 'page',
  version: 'version',
  visibility: 'visibility',
  note: 'note',
  purpose: 'purpose',
  expires_at: 'expires',
  user_id: 'person',
  field: 'column',
  values: 'allowed',
  valid_hours: 'validHours',
  status: 'status',
  kind: 'kind',
  days: 'trashDays',
  slug: 'slug',
  sizing_code: 'sizing',
  fit_code: 'fit',
  ratio_width: 'ratioWidth',
  ratio_height: 'ratioHeight',
  height_px: 'height',
  min_height_px: 'minHeight',
  max_height_px: 'maxHeight',
  toolbar: 'toolbar',
  allowed_origins: 'sites',
  color_mode: 'color',
  remember_device: 'remembered',
  second_step: 'secondStep',
  level: 'level',
  real_identity: 'realIdentity',
  requester: 'requester',
  ignored: 'ignored',
  live_rows: 'liveRows',
  bytes: 'size',
} as const

const isField = (field: string): field is keyof typeof FIELD_TEXT =>
  Object.hasOwn(FIELD_TEXT, field)
const isSetting = (field: string): field is SiteSettingKey => Object.hasOwn(SETTING_TEXT, field)

/** Already told by the sentence, or of no use to a reader. */
const TOLD: Partial<Record<ReturnType<typeof sentenceKey>, string[]>> = {
  ARCHIVE: ['is_archived'],
  UNARCHIVE: ['is_archived'],
  LINK_ON: ['is_active'],
  LINK_OFF: ['is_active'],
  TURN_ON: ['is_active'],
  TURN_OFF: ['is_active'],
  PUBLISH: ['visibility'],
  UNPUBLISH: ['visibility', 'version'],
  PUBLIC_ON: ['visibility'],
  REFRESH_AUTO: ['status'],
  REFRESH_HELD: ['status'],
  MEMBER_ADD: ['role_code'],
  LOGIN_APP_CODE: ['second_step'],
  LOGIN_BACKUP_CODE: ['second_step'],
}
/** Things that are gone: the sentence says which, the old values say nothing new. */
const GONE = ['DELETE', 'TRASH', 'PURGE', 'MEMBER_REMOVE', 'REVOKE', 'REVOKE_ROWS', 'REVOKE_RULE']

export interface AuditDetail {
  label: string
  before: string | null
  after: string
}

interface Reading {
  t: TFunction
  locale: Locale
  people: People
}

const DAY = /^\d{4}-\d{2}-\d{2}$/
/** What the server writes down when the password of a connection is typed or removed. */
const CREDENTIAL_CHANGES = ['SET', 'REPLACED', 'CLEARED'] as const
/** How the code of two-step verification was given. */
const SECOND_STEPS = ['APP_CODE', 'BACKUP_CODE'] as const

/** A recorded value in words. */
function wordOf({ t, locale, people }: Reading, field: string, value: unknown): string {
  if (value === null || value === undefined || value === '') return t('admin.audit.nothing')
  if (typeof value === 'boolean') return t(value ? 'admin.audit.yes' : 'admin.audit.no')
  if (field === 'bytes' && typeof value === 'number') return formatBytes(value, locale)
  if (typeof value === 'number') return new Intl.NumberFormat(locale).format(value)
  if (Array.isArray(value)) {
    if (value.length === 0) return t('admin.audit.nothing')
    return value.map((item) => wordOf({ t, locale, people }, field, item)).join(', ')
  }
  if (typeof value !== 'string') return JSON.stringify(value)
  if (field === 'user_id') return people.get(value) ?? t('admin.audit.someone')
  if (DAY.test(value)) {
    return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(
      new Date(value),
    )
  }
  if (field === 'system_role') {
    return t(`codes.systemRole.${isOneOf(SYSTEM_ROLES)(value) ? value : 'NONE'}`)
  }
  if (field === 'toolbar' && isOneOf(TOOLBAR_BUTTONS)(value)) return t(`board.toolbar.${value}`)
  if (isOneOf(WORKSPACE_ROLES)(value)) return t(`codes.role.${value}`)
  if (isOneOf(CLASSIFICATIONS)(value)) return t(`data.classification.${value}`)
  if (field === 'visibility' && isOneOf(VISIBILITIES)(value)) {
    return t(`board.status.${value}`)
  }
  if (field === 'row_access_code' && isOneOf(ROW_ACCESS)(value)) {
    return t(`data.rowAccess.${value}`)
  }
  if (field === 'level' && isOneOf(ROW_LEVELS)(value)) return t(`data.row.level.${value}`)
  if (field === 'source_kind' && isOneOf(SOURCE_KINDS)(value)) {
    return t(`data.kind.${value}`)
  }
  if (field === 'status' && isOneOf(['OPEN', 'RESOLVED', 'DISMISSED'] as const)(value)) {
    return t(`recovery.status.${value}`)
  }
  if (field === 'kind' && isOneOf(['FORGOT_PASSWORD', 'FORGOT_EMAIL'] as const)(value)) {
    return t(`recovery.kind.${value}`)
  }
  if (field === 'sizing_code' && isOneOf(SIZING_CODES)(value)) {
    return t(`admin.share.sizing.${value}`)
  }
  if (field === 'fit_code' && isOneOf(FIT_CODES)(value)) {
    return t(`admin.share.fit.${value}`)
  }
  if (field === 'color_mode' && isOneOf(COLOR_MODES)(value)) {
    return t(`admin.share.colorMode.${value}`)
  }
  if (field === 'credential' && isOneOf(CREDENTIAL_CHANGES)(value)) {
    return t(`admin.audit.credential.${value}`)
  }
  if (field === 'second_step' && isOneOf(SECOND_STEPS)(value)) {
    return t(`admin.audit.secondStep.${value}`)
  }
  if (/locale$/.test(field) && isOneOf(LOCALES)(value)) return t(`language.${value}`)
  return value
}

/** What exactly changed, in words. Account numbers and other technical values stay out. */
export function detailsOf(
  t: TFunction,
  entry: AuditLogEntry,
  locale: Locale,
  people: People,
): AuditDetail[] {
  const key = sentenceKey(entry)
  if (GONE.includes(key)) return []
  const reading = { t, locale, people }
  const told = TOLD[key] ?? []
  const isChange = entry.changes.some((change) => change.old !== null)
  const worthTelling = ({ field, old, new: next }: AuditChange) => {
    if (told.includes(field)) return false
    // Only the values that were sent are recorded, so "nothing" may mean "not touched".
    if (next === null && entry.entity_type === 'workspace') return false
    if (next === null && old === null) return false
    // The sentence already names it.
    return !(old === null && next === entry.entity_label)
  }
  return entry.changes.filter(worthTelling).flatMap(({ field, old, new: next }) => {
    const label = isSetting(field)
      ? t(`pages.adminSettings.${SETTING_TEXT[field]}`)
      : isField(field)
        ? t(`admin.audit.field.${FIELD_TEXT[field]}`)
        : null
    if (label === null) return []
    const before = isChange && old !== null ? wordOf(reading, field, old) : null
    return [{ label, before, after: wordOf(reading, field, next) }]
  })
}
