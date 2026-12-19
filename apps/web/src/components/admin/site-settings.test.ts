import { defaultSiteSettings, SITE_SETTING_KEYS, siteSettingsUpdateSchema } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import {
  changedSettings,
  draftOfSettings,
  isNumberSetting,
  limitsOf,
  rebase,
} from './site-settings'

const stored = defaultSiteSettings()

describe('site settings form', () => {
  it('sends only what differs, in the kind of value the server stores', () => {
    const draft = draftOfSettings(stored)
    expect(changedSettings(draft, stored)).toEqual({})
    const changes = changedSettings(
      {
        ...draft,
        'site.announcement': '  Perawatan hari Sabtu. ',
        'public.enabled': 'false',
        'auth.idle_minutes': '45',
        'embed.allowed_origins': 'https://contoh.test/',
      },
      stored,
    )
    expect(changes).toEqual({
      'site.announcement': 'Perawatan hari Sabtu.',
      'public.enabled': false,
      'auth.idle_minutes': 45,
      'embed.allowed_origins': ['https://contoh.test'],
    })
    expect(siteSettingsUpdateSchema.safeParse(changes).success).toBe(true)
  })

  it('takes an emptied number for a mistake, not for zero', () => {
    const changes = changedSettings(
      { ...draftOfSettings(stored), 'auth.remember_days': ' ' },
      stored,
    )
    expect(siteSettingsUpdateSchema.safeParse(changes).success).toBe(false)
  })

  it('shows the limits the server checks', () => {
    for (const key of SITE_SETTING_KEYS.filter(isNumberSetting)) {
      const { min, max } = limitsOf(key)
      for (const [value, allowed] of [
        [min, true],
        [max, true],
        [min - 1, false],
        [max + 1, false],
      ] as const) {
        expect(siteSettingsUpdateSchema.safeParse({ [key]: value }).success).toBe(allowed)
      }
    }
  })

  it('takes over what someone else saved, except in fields that were being changed', () => {
    const draft = { ...draftOfSettings(stored), 'site.name': 'Nama Saya' }
    const theirs = { ...stored, 'site.name': 'Nama Lain', 'auth.idle_minutes': 60 }
    const merged = rebase(draft, stored, theirs)
    expect(merged['site.name']).toBe('Nama Saya')
    expect(merged['auth.idle_minutes']).toBe('60')
    expect(changedSettings(merged, theirs)).toEqual({ 'site.name': 'Nama Saya' })
  })
})
