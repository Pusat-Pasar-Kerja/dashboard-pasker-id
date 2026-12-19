import { useEffect } from 'react'
import { usePublicSettings } from './queries'

/** Names the browser tab of a page without a PageHeader: "Masuk · Dashboard Pasker ID". */
export function usePageTitle(title: string): void {
  const siteName = usePublicSettings().data?.['site.name'] ?? 'Dashboard Pasker ID'
  useEffect(() => {
    document.title = `${title} · ${siteName}`
  }, [title, siteName])
}
