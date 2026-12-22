import { FileQuestion } from 'lucide-react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { ButtonLink } from '../components/ui/Button'

export function NotFoundPage({
  reason = 'page',
  visitor = false,
}: {
  reason?: 'page' | 'item'
  /** Signed out: the way back is the gallery, not the workspaces. */
  visitor?: boolean
}) {
  const { t } = useTranslation()
  const title = t('pages.notFound.title')
  useEffect(() => {
    document.title = `${title} · DashBoard oleh Pasker ID`
  }, [title])
  return (
    <div className="flex flex-col items-center gap-4 px-4 py-16 text-center">
      <FileQuestion aria-hidden="true" className="size-12 text-line-strong" />
      <h1 className="text-2xl font-bold text-brand-800">{title}</h1>
      <p className="max-w-md text-ink-muted">
        {reason === 'item' ? t('pages.notFound.item') : t('pages.notFound.body')}
      </p>
      <ButtonLink to={visitor ? '/' : '/ruang'} variant="primary">
        {visitor ? t('pages.notFound.home') : t('nav.allSpaces')}
      </ButtonLink>
    </div>
  )
}
