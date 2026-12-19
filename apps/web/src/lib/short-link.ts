import { shortLinkUrl } from '@dashboard/shared'
import { usePublicSettings } from '../hooks/queries'
import { siteBase } from './download'

/**
 * Where short links start: the address an administrator set (a shorter domain, if there is
 * one), else this website's own address.
 */
export function useShortBase(): string {
  const configured = usePublicSettings().data?.['site.short_link_base']?.trim()
  if (!configured) return siteBase()
  return configured.endsWith('/') ? configured : `${configured}/`
}

/** The full short link (for QR codes and copying). */
export const shortUrl = (base: string, code: string) => shortLinkUrl(base, code)

/** The same link as people read and type it, without "https://". */
export const readableUrl = (url: string) => url.replace(/^https?:\/\//, '')
