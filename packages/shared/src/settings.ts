import { z } from 'zod'
import type { IdString } from './api.js'
import { LOCALES } from './enums.js'

const address = z
  .string()
  .trim()
  .max(200)
  .refine((v) => v === '' || /^https?:\/\/[^\s/?#]+(\/[^\s?#]*)?$/.test(v), 'Not an address')

/** One web site, e.g. https://paskerid.kemnaker.go.id, as browsers write it in "Origin". */
export const originSchema = z
  .string()
  .trim()
  .max(200)
  .transform((v) => v.replace(/\/+$/, '').toLowerCase())
  .refine(
    (v) => /^https?:\/\/(\*\.)?[a-z0-9-]+(\.[a-z0-9-]+)*(:\d{1,5})?$/.test(v),
    'Not a site address',
  )

/**
 * Website settings an administrator changes from the admin pages. Stored in
 * `system_settings` (one JSON value per key); every key has a strict schema and a default, so
 * the site works with an empty table. Changes take effect within seconds, without a restart.
 */
export const SITE_SETTINGS = {
  'site.name': { schema: z.string().trim().min(1).max(80), default: 'DashBoard oleh Pasker ID' },
  /** Banner shown to every signed-in user; empty = no banner. */
  'site.announcement': { schema: z.string().trim().max(500), default: '' },
  /** Language for visitors who have not chosen one yet. */
  'site.default_locale': { schema: z.enum(LOCALES), default: 'id' as (typeof LOCALES)[number] },
  /** How to reach the administrators (shown on the login and account recovery pages). */
  'site.support_contact': { schema: z.string().trim().max(300), default: '' },
  /** Where short links start; empty = this website's own address. */
  'site.short_link_base': { schema: address, default: '' },
  /** Main switch of everything people see without signing in: gallery, links and iframes. */
  'public.enabled': { schema: z.boolean(), default: true },
  /** Title and opening line of the gallery. */
  'public.title': { schema: z.string().trim().max(120), default: '' },
  'public.title_en': { schema: z.string().trim().max(120), default: '' },
  'public.intro': { schema: z.string().trim().max(400), default: '' },
  'public.intro_en': { schema: z.string().trim().max(400), default: '' },
  /** Sites that may place an iframe when a link has no list of its own. */
  'embed.allowed_origins': {
    schema: z.array(originSchema).max(50),
    default: ['https://paskerid.kemnaker.go.id', 'https://*.kemnaker.go.id'] as string[],
  },
  'auth.session_hours': { schema: z.number().int().min(1).max(72), default: 12 },
  'auth.idle_minutes': { schema: z.number().int().min(5).max(1440), default: 120 },
  /** "Selalu login di perangkat ini" lasts this many days; 0 hides the option. */
  'auth.remember_days': { schema: z.number().int().min(0).max(90), default: 30 },
  /** How long a password reset link issued by an administrator stays valid. */
  'recovery.link_hours': { schema: z.number().int().min(1).max(168), default: 24 },
  /** Older data snapshots and saved versions are cleaned up; the ones in use always stay. */
  'retention.snapshot_count': { schema: z.number().int().min(1).max(60), default: 6 },
  'retention.revision_count': { schema: z.number().int().min(10).max(500), default: 50 },
  'retention.trash_days': { schema: z.number().int().min(7).max(365), default: 30 },
} as const

export type SiteSettingKey = keyof typeof SITE_SETTINGS
export type SiteSettings = { [K in SiteSettingKey]: z.infer<(typeof SITE_SETTINGS)[K]['schema']> }

export const SITE_SETTING_KEYS = Object.keys(SITE_SETTINGS) as SiteSettingKey[]

/** Keys anyone may read (login page, gallery); everything else is for administrators. */
export const PUBLIC_SITE_SETTING_KEYS = [
  'site.name',
  'site.announcement',
  'site.default_locale',
  'site.support_contact',
  'site.short_link_base',
  'public.enabled',
  'public.title',
  'public.title_en',
  'public.intro',
  'public.intro_en',
  'auth.remember_days',
] as const satisfies readonly SiteSettingKey[]

export type PublicSiteSettings = Pick<SiteSettings, (typeof PUBLIC_SITE_SETTING_KEYS)[number]>

export function defaultSiteSettings(): SiteSettings {
  return Object.fromEntries(
    SITE_SETTING_KEYS.map((key) => [key, structuredClone(SITE_SETTINGS[key].default)]),
  ) as SiteSettings
}

/** Partial update: only the keys that change; each validated by its own schema. */
export const siteSettingsUpdateSchema = z
  .object(
    Object.fromEntries(
      SITE_SETTING_KEYS.map((key) => [key, SITE_SETTINGS[key].schema.optional()]),
    ) as { [K in SiteSettingKey]: z.ZodOptional<(typeof SITE_SETTINGS)[K]['schema']> },
  )
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'Nothing to update')

export type SiteSettingsUpdate = z.input<typeof siteSettingsUpdateSchema>

export interface SiteSettingsDto {
  values: SiteSettings
  /** Last change per key (absent = still the default). */
  changed: Partial<
    Record<SiteSettingKey, { at: string; by: { id: IdString; display_name: string } | null }>
  >
}

/** Read a stored JSON value; anything invalid falls back to the default. */
export function settingValue<K extends SiteSettingKey>(key: K, stored: unknown): SiteSettings[K] {
  const parsed = SITE_SETTINGS[key].schema.safeParse(stored)
  return (parsed.success ? parsed.data : SITE_SETTINGS[key].default) as SiteSettings[K]
}
