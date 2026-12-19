import { RotateCw, TriangleAlert } from 'lucide-react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useRouteError } from 'react-router'
import { Button } from '../components/ui/Button'

const TRIED = 'dp.reloaded'

/** A page whose code is no longer on the server: a new version came out while it was open. */
const isOldVersion = (error: unknown) =>
  error instanceof Error &&
  /dynamically imported module|importing a module script|module script failed/i.test(error.message)

/** The last resort for a page that cannot be shown. After an update it simply loads again. */
export function BrokenPage() {
  const { t } = useTranslation()
  const error = useRouteError()
  const reload = isOldVersion(error)
  useEffect(() => {
    if (!reload) return
    try {
      const now = Date.now()
      if (now - Number(sessionStorage.getItem(TRIED) ?? 0) < 30_000) return
      sessionStorage.setItem(TRIED, String(now))
      window.location.reload()
    } catch {
      // No storage (a frame on another website): the button below still works.
    }
  }, [reload])
  return (
    <main className="flex min-h-80 flex-col items-center justify-center gap-4 px-4 py-16 text-center">
      <TriangleAlert aria-hidden="true" className="size-12 text-line-strong" />
      <h1 className="text-2xl font-bold text-brand-800">{t('pages.broken.title')}</h1>
      <p className="max-w-md text-ink-muted">{t('pages.broken.body')}</p>
      <Button icon={RotateCw} onClick={() => window.location.reload()}>
        {t('actions.reload')}
      </Button>
    </main>
  )
}
