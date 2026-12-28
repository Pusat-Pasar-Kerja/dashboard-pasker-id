import type { PublicShareDto, ToolbarButton } from '@dashboard/shared'
import { ExternalLink } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams, useSearchParams } from 'react-router'
import { BundleView } from '../board/BundleView'
import { publicSource } from '../board/source'
import { BrandLogo } from '../components/brand/BrandLogo'
import { ErrorState, LoadingState } from '../components/ui/States'
import { useShareLook } from '../hooks/use-share-look'
import { useLocale } from '../i18n/use-locale'
import { siteBase } from '../lib/download'
import { embedCode } from '../lib/embed-code'
import { sizeOwnFrame } from '../lib/own-frame'
import { useDataSource } from '../services/use-data-source'
import { FitBox } from './FitBox'
import { bundleTitle, isGone, useCountedShare, useShare } from './share'
import { NotShown } from './SharePage'

const THEMES = { terang: 'LIGHT', gelap: 'DARK', otomatis: 'AUTO' } as const

/** Website that shows this page in a frame, without its path. */
function hostSite(): string {
  if (window.parent === window) return ''
  try {
    return document.referrer ? new URL(document.referrer).hostname : ''
  } catch {
    return ''
  }
}

/**
 * Tells the page around the iframe how high this one is, so the frame has no scrollbar and
 * no empty strip. An open list may reach below the page and then counts too. A shrunk
 * dashboard (Muat Semua) asks for the highest frame it may have instead. The heights the
 * link has in the app go along, so a code installed before they changed follows them.
 */
function useSendHeight(
  active: boolean,
  fixed: number | null = null,
  min: number | null = null,
  maks: number | null = null,
) {
  useEffect(() => {
    if (!active || window.parent === window) return
    let frame = 0
    let sent = 0
    const measure = () => {
      frame = 0
      if (document.fullscreenElement) return
      const bottoms = [...document.querySelectorAll('[data-popover]')].map(
        (panel) => panel.getBoundingClientRect().bottom + window.scrollY + 12,
      )
      const height =
        fixed ?? Math.ceil(Math.max(document.body.getBoundingClientRect().height, ...bottoms))
      if (height === sent || height < 1) return
      sent = height
      const link = { ...(min && { min }), ...(maks && { maks }) }
      sizeOwnFrame(height, undefined, link)
      window.parent.postMessage({ jenis: 'pasker-tinggi', tinggi: height, ...link }, '*')
    }
    const soon = () => {
      frame ||= window.requestAnimationFrame(measure)
    }
    const onMessage = (event: MessageEvent) => {
      const asked = (event.data as { jenis?: unknown } | null)?.jenis
      if (event.source !== window.parent || asked !== 'pasker-tanya-tinggi') return
      sent = 0
      soon()
    }
    const size = new ResizeObserver(soon)
    size.observe(document.body)
    const panels = new MutationObserver(soon)
    panels.observe(document.body, { childList: true, subtree: true })
    window.addEventListener('message', onMessage)
    document.addEventListener('fullscreenchange', soon)
    soon()
    return () => {
      window.cancelAnimationFrame(frame)
      size.disconnect()
      panels.disconnect()
      window.removeEventListener('message', onMessage)
      document.removeEventListener('fullscreenchange', soon)
    }
  }, [active, fixed, min, maks])
}

/** A dashboard inside another website: no header, no menu, as wide as its container. */
export function EmbedPage() {
  const { slug = '' } = useParams()
  const share = useShare(slug)
  const sizing = share.data?.sizing
  // Muat Semua: shrunk until all of it shows, set per link so frames already placed follow.
  const fit = sizing?.fit === 'FIT'
  const [scale, setScale] = useState(1)
  useSendHeight(
    !sizing || sizing.code === 'AUTO',
    fit && scale < 1 ? (sizing?.max ?? null) : null,
    sizing?.min ?? null,
    sizing?.max ?? null,
  )
  // The frame grows with the page and has no scroll bar, so no room is kept for one.
  useEffect(() => {
    const root = document.documentElement
    root.dataset.embed = ''
    return () => {
      delete root.dataset.embed
    }
  }, [])
  return (
    <main className={fit ? undefined : 'p-1'}>
      {share.isPending ? (
        <div className="p-4">
          <LoadingState rows={6} />
        </div>
      ) : share.isError ? (
        isGone(share.error) ? (
          <NotShown withLink={false} />
        ) : (
          <ErrorState error={share.error} onRetry={() => void share.refetch()} />
        )
      ) : fit ? (
        <FitBox onScale={setScale}>
          <div className="p-1">
            <EmbeddedView key={slug} share={share.data} />
          </div>
        </FitBox>
      ) : (
        <EmbeddedView key={slug} share={share.data} />
      )}
    </main>
  )
}

function EmbeddedView({ share }: { share: PublicShareDto }) {
  const { t } = useTranslation()
  const ds = useDataSource()
  const [params] = useSearchParams()
  // The website around it may ask for its own language and colours: ?bahasa=en&tema=gelap.
  const asked = { locale: params.get('bahasa'), theme: params.get('tema') ?? '' }
  const locale = asked.locale === 'id' || asked.locale === 'en' ? asked.locale : share.locale
  const mode = asked.theme in THEMES ? THEMES[asked.theme as keyof typeof THEMES] : share.color_mode
  useShareLook(useMemo(() => ({ locale, mode }), [locale, mode]))
  const title = bundleTitle(share.bundle, useLocale())
  useEffect(() => {
    document.title = title
  }, [title])

  const theme = share.bundle.kind === 'WORKSHEET' ? null : share.bundle.theme
  const see = !theme || theme.background === 'PLAIN'
  useEffect(() => {
    if (!see) return
    const { body } = document
    const before = body.style.backgroundColor
    body.style.backgroundColor = 'transparent'
    return () => {
      body.style.backgroundColor = before
    }
  }, [see])

  const [host] = useState(hostSite)
  const onDownload = useCountedShare(share.slug, host)
  const sourceFor = useCallback(
    (slide?: string) => publicSource(ds, share.slug, slide),
    [ds, share.slug],
  )
  const shareFor = useCallback(
    (search: string) => ({
      title,
      url: `${siteBase()}lihat/${share.slug}${search ? `?${search}` : ''}`,
      shortUrl: share.short_url,
      embedCode: embedCode({ siteUrl: siteBase(), slug: share.slug, title, sizing: share.sizing }),
    }),
    [share, title],
  )
  // A frame without permission for it cannot fill the screen; its page can.
  const toolbar = useMemo(
    (): ToolbarButton[] =>
      share.toolbar.filter((button) => button !== 'FULLSCREEN' || document.fullscreenEnabled),
    [share.toolbar],
  )
  return (
    <>
      <BundleView
        bundle={share.bundle}
        stamps={share.stamps}
        sourceFor={sourceFor}
        toolbar={toolbar}
        downloads={share.toolbar.includes('DOWNLOAD')}
        shareFor={shareFor}
        onDownload={onDownload}
      />
      <footer className="mt-3 flex flex-wrap items-center justify-between gap-3 px-1">
        <a
          href={siteBase()}
          target="_blank"
          rel="noopener noreferrer"
          // As tall as the link beside it, so a thumb can hit it too.
          className="inline-flex min-h-11 items-center rounded"
          aria-label={t('public.embed.home')}
        >
          <BrandLogo size="sm" />
        </a>
        <a
          href={`${siteBase()}lihat/${share.slug}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-brand-700 hover:bg-brand-50"
        >
          {t('public.embed.full')}
          <ExternalLink aria-hidden="true" className="size-4" />
        </a>
      </footer>
    </>
  )
}
