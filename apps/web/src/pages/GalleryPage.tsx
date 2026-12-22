import { formatDay, type ContentKind, type GalleryItem } from '@dashboard/shared'
import { useQuery } from '@tanstack/react-query'
import { BookOpenText, ChartColumn, Eye, LayoutDashboard, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { Sketch } from '../components/Sketch'
import { SearchField } from '../components/ui/Filters'
import { EmptyState, ErrorState } from '../components/ui/States'
import { usePublicSettings } from '../hooks/queries'
import { inLocale, useLocale } from '../i18n/use-locale'
import { PAGE_GUTTER, PAGE_WIDTH } from '../layout/frame'
import { PublicSiteLayout } from '../layout/PublicSiteLayout'
import { useDataSource } from '../services/use-data-source'

const KIND_ICON: Record<ContentKind, LucideIcon> = {
  DASHBOARD: LayoutDashboard,
  WORKSHEET: ChartColumn,
  STORY: BookOpenText,
}
const SORTS = ['newest', 'popular', 'name'] as const
type Sort = (typeof SORTS)[number]

/** The front page: every dashboard that is shown to the public, like a small library. */
export function GalleryPage() {
  const { t } = useTranslation()
  const locale = useLocale()
  const ds = useDataSource()
  const sortId = useId()
  const settings = usePublicSettings().data
  const siteName = settings?.['site.name'] ?? 'DashBoard oleh Pasker ID'
  const [params, setParams] = useSearchParams()
  const words = params.get('cari') ?? ''
  const sort = SORTS.find((s) => s === params.get('urut')) ?? 'newest'
  const gallery = useQuery({
    queryKey: ['public', 'gallery'],
    queryFn: () => ds.getGallery(),
    staleTime: 60_000,
  })
  useEffect(() => {
    document.title = `${t('public.gallery.title')} · ${siteName}`
  }, [t, siteName])

  const change = (name: string, value: string, standard = '') =>
    setParams(
      (now) => {
        const next = new URLSearchParams(now)
        if (value && value !== standard) next.set(name, value)
        else next.delete(name)
        return next
      },
      { replace: true, preventScrollReset: true },
    )

  const items = useMemo(() => {
    const asked = words.toLowerCase().split(/\s+/).filter(Boolean)
    const found = (gallery.data ?? []).filter((item) => {
      const text = [
        item.title,
        item.title_en,
        item.description,
        item.description_en,
        ...item.sources,
      ]
        .join(' ')
        .toLowerCase()
      return asked.every((word) => text.includes(word))
    })
    const name = (item: GalleryItem) => inLocale(locale, item.title, item.title_en)
    const order: Record<Sort, (a: GalleryItem, b: GalleryItem) => number> = {
      newest: (a, b) => (b.published_at ?? '').localeCompare(a.published_at ?? ''),
      popular: (a, b) => b.views - a.views,
      name: (a, b) => name(a).localeCompare(name(b), locale),
    }
    return found.sort(order[sort])
  }, [gallery.data, words, sort, locale])

  const off = settings?.['public.enabled'] === false
  return (
    <PublicSiteLayout bare>
      <section className="board-banner text-white">
        <div className={`mx-auto ${PAGE_WIDTH.reading} ${PAGE_GUTTER} py-10 sm:py-14`}>
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
            {t('public.gallery.title')}
          </h1>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-white/90 sm:text-base">
            {t('public.gallery.lead')}
          </p>
        </div>
      </section>
      <div className={`mx-auto ${PAGE_WIDTH.reading} ${PAGE_GUTTER} py-8`}>
        {off ? (
          <EmptyState
            title={t('public.gallery.offTitle')}
            description={t('public.gallery.offBody')}
          />
        ) : gallery.isError ? (
          <ErrorState error={gallery.error} onRetry={() => void gallery.refetch()} />
        ) : gallery.isPending ? (
          <GallerySkeleton />
        ) : gallery.data.length === 0 ? (
          <EmptyState
            title={t('public.gallery.emptyTitle')}
            description={t('public.gallery.emptyBody')}
          />
        ) : (
          <>
            <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
              <SearchField
                label={t('public.gallery.search')}
                placeholder={t('public.gallery.searchPlaceholder')}
                value={words}
                onSearch={(value) => change('cari', value)}
              />
              <div className="flex items-end gap-4 max-sm:w-full">
                <p role="status" className="pb-3 text-sm text-ink-muted">
                  {t('public.gallery.count', { count: items.length })}
                </p>
                <div className="max-sm:flex-1">
                  <label htmlFor={sortId} className="mb-1 block text-xs font-medium text-ink-muted">
                    {t('public.gallery.sort')}
                  </label>
                  <select
                    id={sortId}
                    value={sort}
                    onChange={(event) => change('urut', event.target.value, 'newest')}
                    className="min-h-11 rounded-lg border border-line-strong bg-surface px-3 text-sm max-sm:w-full"
                  >
                    {SORTS.map((name) => (
                      <option key={name} value={name}>
                        {t(`public.gallery.${name}`)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
            {items.length === 0 ? (
              <EmptyState filtered description={t('public.gallery.none')} />
            ) : (
              <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((item) => (
                  <li key={item.slug}>
                    <GalleryCard item={item} />
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </PublicSiteLayout>
  )
}

function GalleryCard({ item }: { item: GalleryItem }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const Icon = KIND_ICON[item.kind]
  return (
    <Link
      to={`/lihat/${item.slug}`}
      className="group card-pasker flex h-full flex-col overflow-hidden rounded-2xl hover:-translate-y-0.5 hover:shadow-lg"
    >
      <span className="block border-b border-line bg-canvas px-4 pt-4">
        <Sketch items={item.sketch} palette={item.palette} className="rounded-t-lg" />
      </span>
      <span className="flex flex-1 flex-col gap-2 p-5">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700">
          <Icon aria-hidden="true" className="size-4" />
          {t(`board.kind.${item.kind}`)}
        </span>
        <span className="text-base leading-snug font-bold break-words text-brand-800 group-hover:underline">
          {inLocale(locale, item.title, item.title_en)}
        </span>
        {item.description && (
          <span className="line-clamp-4 text-sm leading-relaxed text-ink-muted">
            {inLocale(locale, item.description, item.description_en)}
          </span>
        )}
        <span className="mt-auto block space-y-1 pt-3 text-xs text-ink-muted">
          {item.sources.length > 0 && (
            <span className="line-clamp-2 block">
              {t('public.gallery.sources', { list: item.sources.join(', ') })}
            </span>
          )}
          <span className="flex flex-wrap items-center justify-between gap-2">
            {item.stamp.as_of && (
              <span>
                {t('public.gallery.asOf', { date: formatDay(item.stamp.as_of, locale, true) })}
              </span>
            )}
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Eye aria-hidden="true" className="size-3.5" />
              {t('public.gallery.views', { count: item.views })}
            </span>
          </span>
        </span>
      </span>
    </Link>
  )
}

function GallerySkeleton() {
  const { t } = useTranslation()
  return (
    <div role="status" className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      <span className="sr-only">{t('states.loading')}</span>
      {Array.from({ length: 6 }, (_, i) => (
        <div
          key={i}
          aria-hidden="true"
          className="h-80 animate-soft-pulse rounded-2xl bg-neutral-soft"
        />
      ))}
    </div>
  )
}
