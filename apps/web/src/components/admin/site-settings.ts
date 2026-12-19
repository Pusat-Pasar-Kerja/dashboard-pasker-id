import {
  SITE_SETTING_KEYS,
  SITE_SETTINGS,
  type SiteSettingKey,
  type SiteSettings,
  type SiteSettingsUpdate,
} from '@dashboard/shared'
import { sitesOf } from './share-form'

/** The form holds text for every setting: numbers as typed, one website per line. */
export type SettingsDraft = Record<SiteSettingKey, string>

export type NumberSetting = {
  [K in SiteSettingKey]: SiteSettings[K] extends number ? K : never
}[SiteSettingKey]

/** Name of each setting in the texts (pages.adminSettings.*). */
export const SETTING_TEXT = {
  'site.name': 'siteName',
  'site.announcement': 'announcement',
  'site.default_locale': 'defaultLocale',
  'site.support_contact': 'supportContact',
  'site.short_link_base': 'shortLinkBase',
  'public.enabled': 'publicEnabled',
  'public.title': 'publicTitle',
  'public.title_en': 'publicTitleEn',
  'public.intro': 'publicIntro',
  'public.intro_en': 'publicIntroEn',
  'embed.allowed_origins': 'origins',
  'auth.session_hours': 'sessionHours',
  'auth.idle_minutes': 'idleMinutes',
  'auth.remember_days': 'rememberDays',
  'recovery.link_hours': 'linkHours',
  'retention.snapshot_count': 'snapshotCount',
  'retention.revision_count': 'revisionCount',
  'retention.trash_days': 'trashDays',
} as const satisfies Record<SiteSettingKey, string>

export const isNumberSetting = (key: SiteSettingKey): key is NumberSetting =>
  typeof SITE_SETTINGS[key].default === 'number'

/** The same limits as the server, read from the rules both sides share. */
export function limitsOf(key: NumberSetting): { min: number; max: number } {
  const { minValue, maxValue } = SITE_SETTINGS[key].schema
  return { min: minValue ?? 0, max: maxValue ?? Number.MAX_SAFE_INTEGER }
}

export const draftOfSettings = (values: SiteSettings): SettingsDraft =>
  Object.fromEntries(
    SITE_SETTING_KEYS.map((key) => {
      const value = values[key]
      return [key, Array.isArray(value) ? value.join('\n') : String(value)]
    }),
  ) as SettingsDraft

function valueOf(key: SiteSettingKey, text: string): unknown {
  // An emptied number field is a mistake, not a zero.
  if (isNumberSetting(key)) return text.trim() === '' ? null : Number(text)
  if (key === 'public.enabled') return text === 'true'
  if (key === 'embed.allowed_origins') return sitesOf(text)
  return text.trim()
}

/** Only what differs from the stored values is sent and ends up in the activity log. */
export const changedSettings = (draft: SettingsDraft, values: SiteSettings): SiteSettingsUpdate =>
  Object.fromEntries(
    SITE_SETTING_KEYS.map((key) => [key, valueOf(key, draft[key])] as const).filter(
      ([key, value]) => JSON.stringify(value) !== JSON.stringify(values[key]),
    ),
  )

/**
 * Someone else saved something meanwhile: their value is taken over, except where this form
 * already holds a change of its own.
 */
export function rebase(
  draft: SettingsDraft,
  before: SiteSettings,
  after: SiteSettings,
): SettingsDraft {
  const old = draftOfSettings(before)
  const fresh = draftOfSettings(after)
  return Object.fromEntries(
    SITE_SETTING_KEYS.map((key) => [key, draft[key] === old[key] ? fresh[key] : draft[key]]),
  ) as SettingsDraft
}
