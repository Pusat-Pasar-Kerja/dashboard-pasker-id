import { useEffect } from 'react'
import { usePublicSettings } from './queries'

/** Names the browser tab of a page without a PageHeader: "Masuk · DashBoard oleh Pasker ID". */
export function usePageTitle(title: string): void {
  const siteName = usePublicSettings().data?.['site.name'] ?? 'DashBoard oleh Pasker ID'
  useEffect(() => {
    document.title = `${title} · ${siteName}`
  }, [title, siteName])
}
