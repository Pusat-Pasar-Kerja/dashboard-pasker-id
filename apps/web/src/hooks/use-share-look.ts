import type { ColorMode, Locale } from '@dashboard/shared'
import { useEffect, useSyncExternalStore } from 'react'
import { useI18n } from '../i18n/use-locale'
import { applyA11y, DEFAULT_A11Y, readA11y, type Theme } from '../lib/a11y'

const THEME_OF: Record<ColorMode, Theme> = { LIGHT: 'light', DARK: 'dark', AUTO: 'system' }

/** The language the page on screen was shared in; the default of the site stays out of it. */
let shared: Locale | null = null
const listeners = new Set<() => void>()
const share = (locale: Locale | null) => {
  shared = locale
  for (const listener of listeners) listener()
}
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const useSharedLocale = (): Locale | null => useSyncExternalStore(subscribe, () => shared)

/**
 * A shared page may have its own language and colours (set by the admin who shared it). A
 * theme the visitor chose in the accessibility menu always wins. Nothing is stored, and the
 * visitor's own look comes back when they leave the page.
 */
export function useShareLook(look: { locale: Locale | null; mode: ColorMode } | null) {
  const i18n = useI18n()
  const locale = look?.locale ?? null
  const mode = look?.mode ?? null

  useEffect(() => {
    if (!locale) return
    const before = i18n.language
    share(locale)
    if (before !== locale) void i18n.changeLanguage(locale)
    return () => {
      // Only when the visitor did not change it meanwhile.
      if (before !== locale && i18n.language === locale) void i18n.changeLanguage(before)
      share(null)
    }
  }, [locale, i18n])

  useEffect(() => {
    if (!mode) return
    const own = readA11y()
    if (own.theme !== DEFAULT_A11Y.theme) return
    const apply = () => applyA11y({ ...own, theme: THEME_OF[mode] })
    apply()
    const device = window.matchMedia?.('(prefers-color-scheme: dark)')
    if (mode === 'AUTO') device?.addEventListener('change', apply)
    return () => {
      device?.removeEventListener('change', apply)
      applyA11y(readA11y())
    }
  }, [mode])
}
