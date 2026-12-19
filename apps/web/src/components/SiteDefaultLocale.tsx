import { useEffect } from 'react'
import { usePublicSettings } from '../hooks/queries'
import { useSharedLocale } from '../hooks/use-share-look'
import { readStoredLocale } from '../i18n'
import { useI18n } from '../i18n/use-locale'

/**
 * The default language from the site settings. It applies only to a visitor who never chose a
 * language on this device; a chosen one, the one of a signed-in profile, or the one a page was
 * shared in always wins.
 * Renders nothing.
 */
export function SiteDefaultLocale() {
  const i18n = useI18n()
  const shared = useSharedLocale()
  const settings = usePublicSettings()
  const siteLocale = settings.data?.['site.default_locale']
  useEffect(() => {
    if (!siteLocale || shared || readStoredLocale()) return
    if (i18n.resolvedLanguage !== siteLocale) void i18n.changeLanguage(siteLocale)
  }, [siteLocale, shared, i18n])
  return null
}
