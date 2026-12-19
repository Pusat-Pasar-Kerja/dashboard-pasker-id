import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { usePublicSettings } from '../hooks/queries'
import { readStoredLocale } from '../i18n'

/**
 * The default language from the site settings. It applies only to a visitor who never chose a
 * language on this device; a chosen one, or the one of a signed-in profile, always wins.
 * Renders nothing.
 */
export function SiteDefaultLocale() {
  const { i18n } = useTranslation()
  const settings = usePublicSettings()
  const siteLocale = settings.data?.['site.default_locale']
  useEffect(() => {
    if (!siteLocale || readStoredLocale()) return
    if (i18n.resolvedLanguage !== siteLocale) void i18n.changeLanguage(siteLocale)
  }, [siteLocale, i18n])
  return null
}
