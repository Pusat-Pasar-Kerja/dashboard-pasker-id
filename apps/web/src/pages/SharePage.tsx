import type { PublicShareDto } from '@dashboard/shared'
import { ArrowRight, MonitorOff } from 'lucide-react'
import { useCallback, useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { BundleView } from '../board/BundleView'
import { publicSource } from '../board/source'
import { ButtonLink } from '../components/ui/Button'
import { ErrorState, LoadingState } from '../components/ui/States'
import { usePublicSettings } from '../hooks/queries'
import { useShareLook } from '../hooks/use-share-look'
import { useLocale } from '../i18n/use-locale'
import { PAGE_WIDTH } from '../layout/frame'
import { PublicSiteLayout } from '../layout/PublicSiteLayout'
import { siteBase } from '../lib/download'
import { embedCode } from '../lib/embed-code'
import { useDataSource } from '../services/use-data-source'
import { bundleTitle, isGone, useCountedShare, useShare } from './share'

export function NotShown({ withLink = true }: { withLink?: boolean }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-16 text-center">
      <span
        aria-hidden="true"
        className="inline-flex size-14 items-center justify-center rounded-full bg-brand-50 text-brand-700"
      >
        <MonitorOff className="size-7" />
      </span>
      <h1 className="text-xl font-bold text-brand-800">{t('public.share.goneTitle')}</h1>
      <p className="max-w-md text-sm text-ink-muted">{t('public.share.goneBody')}</p>
      {withLink && (
        <ButtonLink to="/" icon={ArrowRight}>
          {t('public.share.toGallery')}
        </ButtonLink>
      )}
    </div>
  )
}

/** A dashboard everyone may see, on its own page. */
export function SharePage() {
  const { slug = '' } = useParams()
  const share = useShare(slug)
  return (
    <PublicSiteLayout width={PAGE_WIDTH.board}>
      {share.isPending ? (
        <LoadingState rows={8} />
      ) : share.isError ? (
        isGone(share.error) ? (
          <NotShown />
        ) : (
          <ErrorState error={share.error} onRetry={() => void share.refetch()} />
        )
      ) : (
        <SharedView key={slug} share={share.data} />
      )}
    </PublicSiteLayout>
  )
}

function SharedView({ share }: { share: PublicShareDto }) {
  const { t } = useTranslation()
  const ds = useDataSource()
  const siteName = usePublicSettings().data?.['site.name'] ?? 'DashBoard oleh Pasker ID'
  useShareLook(useMemo(() => ({ locale: share.locale, mode: share.color_mode }), [share]))
  const locale = useLocale()
  const title = bundleTitle(share.bundle, locale)
  useEffect(() => {
    document.title = `${title} · ${siteName}`
  }, [title, siteName])
  const onDownload = useCountedShare(share.slug, '')
  const sourceFor = useCallback(
    (slide?: string) => publicSource(ds, share.slug, slide),
    [ds, share.slug],
  )
  const shareFor = useCallback(
    (search: string) => ({
      title,
      url: `${siteBase()}lihat/${share.slug}${search ? `?${search}` : ''}`,
      shortUrl: share.short_url,
      embedCode: embedCode({
        siteUrl: siteBase(),
        slug: share.slug,
        title,
        sizing: share.sizing,
      }),
    }),
    [share, title],
  )
  return (
    <>
      <p className="sr-only" role="status">
        {t('public.share.opened', { title })}
      </p>
      <BundleView
        bundle={share.bundle}
        stamps={share.stamps}
        sourceFor={sourceFor}
        toolbar={share.toolbar}
        downloads={share.toolbar.includes('DOWNLOAD')}
        shareFor={shareFor}
        onDownload={onDownload}
      />
    </>
  )
}
