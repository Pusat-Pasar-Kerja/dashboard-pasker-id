import type { ContentBundle, Locale } from '@dashboard/shared'
import { useQuery } from '@tanstack/react-query'
import { useCallback, useEffect } from 'react'
import { inLocale } from '../i18n/use-locale'
import { ApiClientError } from '../services/api-client'
import { useDataSource } from '../services/use-data-source'

export const bundleTitle = (bundle: ContentBundle, locale: Locale) =>
  bundle.kind === 'WORKSHEET'
    ? inLocale(locale, bundle.worksheet.title, bundle.worksheet.title_en)
    : inLocale(locale, bundle.title, bundle.title_en)

export function useShare(slug: string) {
  const ds = useDataSource()
  return useQuery({
    queryKey: ['public', 'share', slug],
    queryFn: () => ds.getShare(slug),
    retry: (count, error) => count < 2 && !(error instanceof ApiClientError && error.status < 500),
    staleTime: 60_000,
  })
}

/** One view per opening; the server keeps only a number per day and website. */
export function useCountedShare(slug: string | null, host: string) {
  const ds = useDataSource()
  useEffect(() => {
    if (slug) void ds.countUse(slug, 'VIEW', host).catch(() => undefined)
  }, [ds, slug, host])
  return useCallback(() => {
    if (slug) void ds.countUse(slug, 'DOWNLOAD', host).catch(() => undefined)
  }, [ds, slug, host])
}

export const isGone = (error: unknown) =>
  error instanceof ApiClientError && (error.status === 404 || error.status === 403)
