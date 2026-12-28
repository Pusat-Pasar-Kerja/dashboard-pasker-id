import {
  formatDay,
  PUBLIC_ROW_PAGES,
  publicSearchOf,
  rowsFiltersFor,
  type BundleField,
  type CanvasItem,
  type QueryFilter,
  type RowsPage,
} from '@dashboard/shared'
import { keepPreviousData, skipToken, useQuery } from '@tanstack/react-query'
import { FileDown, ListFilter, LogIn, Search, TriangleAlert } from 'lucide-react'
import { useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { CardMessage } from '../charts/CardMessage'
import { Switch } from '../components/a11y/Switch'
import { Button } from '../components/ui/Button'
import { Pagination } from '../components/ui/Pagination'
import { EmptyState, LoadingState } from '../components/ui/States'
import { Notice } from '../data/detail/ProtectionPart'
import type { RowColumn, RowSort } from '../data/rows/cell'
import { RowFilters } from '../data/rows/RowFilters'
import { RowRequestDialog } from '../data/rows/RowRequestDialog'
import { LevelLine, MaskedNote } from '../data/rows/RowsNotes'
import { RowsTable } from '../data/rows/RowsTable'
import { useFilterText } from '../data/rows/use-filter-text'
import { useCurrentUser } from '../hooks/queries'
import { inLocale, useLocale } from '../i18n/use-locale'
import { apiErrorText } from '../lib/api-errors'
import { ApiClientError } from '../services/api-client'
import { siteBase } from '../lib/download'
import { formatNumber } from '../lib/format'
import { useBoard } from './board-context'
import { cardFrame, useCardTint } from './card-look'
import { FieldInfo } from './FieldInfo'
import { layoutHeight, LEAVE_OUT, NeedsContext } from './measure'
import { fitKey } from './place'

/** Rows per page on a dashboard: enough to read, few enough to keep the page in view. */
const PAGE_SIZE = 10
const FRESH_MS = 60_000

/**
 * The rows behind the charts, at the bottom of a dashboard. They follow the filters and clicks
 * of the page; readers see them at their own level, and visitors only when switched on.
 */
export function RowsItem({ item }: { item: CanvasItem }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const filterText = useFilterText()
  const { bundle, state, source } = useBoard()
  const key = item.config.key
  const bound = useMemo(() => rowsFiltersFor(bundle, key, state), [bundle, key, state])
  const [search, setSearch] = useState<QueryFilter[]>([])
  const [sort, setSort] = useState<RowSort | null>(null)
  const [page, setPage] = useState(1)
  const [reveal, setReveal] = useState(false)
  const [asking, setAsking] = useState(false)
  const frame = cardFrame(useCardTint(item))
  // Another choice on the page starts the table at its first page again.
  const choice = JSON.stringify([bound?.filters ?? null, bound?.reference ?? null])
  const [seen, setSeen] = useState(choice)
  if (seen !== choice) {
    setSeen(choice)
    setPage(1)
  }
  // Only sent when asked for: every opening of names and NIK is written down.
  const ask = { filters: search, sort, page, page_size: PAGE_SIZE, ...(reveal && { reveal }) }
  const { columns, order, link_column } = item.config
  const table = { columns, order, link_column }
  const rows = useQuery({
    queryKey: ['board-rows', source.id, key, choice, ask, table],
    queryFn: bound ? () => source.rows(key, state, bound, ask, table) : skipToken,
    placeholderData: keepPreviousData,
    staleTime: FRESH_MS,
  })
  // The columns the server kept back, remembered while they are shown: they go back behind
  // the switch, and their searches with them, when it is turned off.
  const kept = rows.data?.hidden_identity ?? []
  const [identity, setIdentity] = useState<readonly string[]>([])
  if (kept.length > 0 && kept.join() !== identity.join()) setIdentity(kept)

  // The card grows with the table: its own border comes on top of what is inside it. Once the
  // rows are there the card fits them exactly; while paging it only grows, so "Berikutnya"
  // stays under the pointer. Other choices, another search or another width fit it again.
  const tell = useContext(NeedsContext)
  const inner = useRef<HTMLDivElement>(null)
  const reading = JSON.stringify([choice, search, sort, reveal])
  const settled = rows.data !== undefined && !rows.isPlaceholderData
  const fitted = useRef<{ at: string; height: number } | null>(null)
  useLayoutEffect(() => {
    const element = inner.current
    if (!element) return
    // A table taken off the page reports nothing more, so that it stays out.
    const measure = () => {
      if (!element.isConnected) return
      const height = Math.ceil(layoutHeight(element)) + 2
      tell(key, height)
      if (!settled) return
      const at = `${reading}|${element.offsetWidth}`
      const last = fitted.current
      const fit = last?.at === at ? Math.max(last.height, height) : height
      fitted.current = { at, height: fit }
      tell(fitKey(key), fit)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [key, tell, reading, settled])
  // The table shows only to those who may open its rows; for anybody else it is not there.
  const closed = rows.error instanceof ApiClientError && rows.error.status === 403
  useLayoutEffect(() => {
    if (closed) tell(key, LEAVE_OUT)
  }, [closed, key, tell])

  if (!bound || closed) return null
  const dataset = bundle.datasets[bound.dataset_id]
  const name = dataset ? inLocale(locale, dataset.name, dataset.name_en) : ''
  const place = source.place
  const isPublic = place.kind === 'PUBLIC'
  // A public page knows a dataset only by its source label, never by its own name.
  const title = item.config.title
    ? inLocale(locale, item.config.title, item.config.title_en)
    : isPublic
      ? t('board.rows.titlePublic')
      : t('board.rows.title', { name })
  const space = place.kind === 'WORKSPACE' ? place.code : null
  const data = rows.data
  const start = (change: () => void) => {
    change()
    setPage(1)
  }
  // The filters of the page may sit on columns the table leaves out: the data names them.
  const named: RowColumn[] = [...(data?.columns ?? []), ...Object.values(dataset?.fields ?? {})]
  const pageFilters = data?.page_filters ?? []

  let body: ReactNode
  if (rows.isPending) {
    body = <LoadingState rows={5} />
  } else if (rows.isError) {
    body = (
      <div className="space-y-2 py-6">
        <CardMessage
          icon={TriangleAlert}
          body={apiErrorText(t, rows.error)}
          alert
          action={
            <Button variant="ghost" onClick={() => void rows.refetch()}>
              {t('actions.retry')}
            </Button>
          }
        />
        {(search.length > 0 || sort) && (
          // A search the server cannot answer must never lock anyone out.
          <p className="text-center">
            <Button
              variant="ghost"
              onClick={() =>
                start(() => {
                  setSearch([])
                  setSort(null)
                })
              }
            >
              {t('data.rowFilter.clear')}
            </Button>
          </p>
        )}
      </div>
    )
  } else if (data) {
    body = (
      <RowsBody
        data={data}
        fields={dataset?.fields}
        isPublic={isPublic}
        // Visitors search only when the editor left it on; the server holds them to it.
        canSearch={!isPublic || publicSearchOf(item.config)}
        signIn={place.kind === 'PUBLIC' ? place.slug : null}
        draft={place.kind === 'DRAFT'}
        caption={isPublic ? title : t('data.row.caption', { name })}
        following={pageFilters.map((filter) => filterText(filter, named)).join('; ')}
        search={search}
        onSearch={(next) => start(() => setSearch(next))}
        sort={sort}
        onSort={(next) => start(() => setSort(next))}
        onPage={setPage}
        faded={rows.isPlaceholderData}
        hold={{ reading, settled }}
        reveal={{
          on: reveal,
          columns: named
            .filter((column) => identity.includes(column.id))
            .map((column) => inLocale(locale, column.label, column.label_en))
            .join(', '),
          onChange: (on) =>
            start(() => {
              setReveal(on)
              if (!on) setSearch((now) => now.filter((f) => !identity.includes(f.field)))
            }),
        }}
      />
    )
  }

  return (
    <section
      aria-label={title}
      aria-busy={rows.isFetching}
      className={`h-full rounded-2xl shadow-xs ${frame.className}`}
      style={frame.style}
    >
      <div ref={inner} className="space-y-3 p-3.5">
        <header className="flex flex-wrap items-start gap-x-3 gap-y-2">
          {/* On a phone the button goes below the title instead of squeezing it. */}
          <div className="min-w-0 flex-1 basis-56">
            {item.config.show_title !== false && (
              <h3 className="text-sm leading-snug font-bold break-words text-brand-800">{title}</h3>
            )}
            {data && (
              <p className="mt-0.5 text-xs leading-snug text-ink-muted">
                {[
                  t('data.rows', { count: data.total, rows: formatNumber(data.total, locale) }),
                  data.stamp.as_of
                    ? t('data.asOf', { date: formatDay(data.stamp.as_of, locale) })
                    : t('data.asOfUnknown'),
                ].join(' · ')}
              </p>
            )}
          </div>
          {space && data && (
            <Button
              variant="secondary"
              icon={FileDown}
              disabled={data.total === 0}
              onClick={() => setAsking(true)}
            >
              {t('data.rowRequest.ask')}
            </Button>
          )}
        </header>
        {body}
      </div>
      {space && data && (
        <RowRequestDialog
          open={asking}
          onClose={() => setAsking(false)}
          code={space}
          datasetId={bound.dataset_id}
          name={name}
          filters={[...pageFilters, ...search]}
          columns={named}
          rows={data.total}
          level={data.level}
          people={data.people}
          identity={identity.length > 0}
          inSource={data.has_identity === true}
          origin={inLocale(locale, bundle.title, bundle.title_en)}
        />
      )}
    </section>
  )
}

/** What the table holds once it has come: who sees what, the filters, the rows and pages. */
function RowsBody({
  data,
  fields,
  isPublic,
  canSearch,
  signIn,
  draft,
  caption,
  following,
  search,
  onSearch,
  sort,
  onSort,
  onPage,
  faded,
  hold,
  reveal,
}: {
  data: RowsPage
  /** The columns as the page knows them, with what each one means. */
  fields: Record<string, BundleField> | undefined
  isPublic: boolean
  canSearch: boolean
  /** On a public page: its address, for the way in to every row. */
  signIn: string | null
  draft: boolean
  caption: string
  /** The page's choices that reached the table, in words. */
  following: string
  search: QueryFilter[]
  onSearch: (next: QueryFilter[]) => void
  sort: RowSort | null
  onSort: (next: RowSort | null) => void
  onPage: (page: number) => void
  faded: boolean
  /** What the reader asked for, and whether its rows have come. */
  hold: { reading: string; settled: boolean }
  reveal: { on: boolean; columns: string; onChange: (on: boolean) => void }
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  // The search stays out of the way until a reader wants it, and open while it is in use.
  const [searching, setSearching] = useState(false)
  const showSearch = canSearch && (searching || search.length > 0)
  const showLevel = !isPublic && (data.people || data.hidden_identity.length > 0 || data.revealed)
  const canReveal =
    !isPublic && data.level === 'FULL' && (data.hidden_identity.length > 0 || data.revealed)
  // A visitor reads only so far from the top, as the editor chose; members read every row.
  const reach = isPublic
    ? Math.min(data.reach ?? Infinity, PUBLIC_ROW_PAGES * data.page_size)
    : Infinity
  const total = Math.min(data.total, reach)
  const more = data.total > reach
  // A column the server keeps back can be neither searched nor filtered on.
  const searchable = data.columns.filter((column) => !data.hidden_identity.includes(column.id))
  return (
    <div className="space-y-3">
      {draft && <p className="text-xs text-ink-muted">{t('board.rows.draft')}</p>}
      {showLevel && <SignedInLevel level={data.level} people={data.people} />}
      {canReveal && (
        <Switch
          checked={reveal.on}
          onChange={reveal.onChange}
          label={t('data.row.reveal')}
          hint={t(reveal.on ? 'data.row.revealedHint' : 'data.row.revealHint', {
            columns: reveal.columns,
          })}
        />
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        {following ? (
          <p className="flex min-w-0 flex-1 basis-56 items-start gap-2 text-xs text-ink-muted">
            <ListFilter aria-hidden="true" className="mt-px size-4 shrink-0 text-brand-700" />
            <span className="min-w-0 break-words">
              {t('board.rows.following', { filters: following })}
            </span>
          </p>
        ) : (
          <span />
        )}
        {canSearch && search.length === 0 && (
          <Button
            variant="ghost"
            icon={Search}
            aria-expanded={showSearch}
            onClick={() => setSearching(!searching)}
          >
            {t('board.rows.search')}
          </Button>
        )}
      </div>
      {data.ignored.length > 0 && (
        <Notice text={t('data.row.ignored', { columns: data.ignored.join(', ') })} />
      )}
      {data.masked && <MaskedNote withheld={data.withheld} />}
      {showSearch && <RowFilters columns={searchable} filters={search} onChange={onSearch} />}
      {data.rows.length === 0 ? (
        <EmptyState
          filtered={search.length > 0 || following !== ''}
          description={t('data.row.nothing')}
        />
      ) : (
        <>
          {/* Visitors of a table without search cannot sort it either; the source is not why. */}
          {!data.sortable && canSearch && (
            <p className="text-xs text-ink-muted">{t('data.row.unsorted')}</p>
          )}
          {/* Ten rows a page: the card grows with them, so the page scrolls only once. */}
          <HeldRows {...hold}>
            <RowsTable
              page={data}
              sort={data.sortable ? sort : null}
              onSort={onSort}
              caption={caption}
              faded={faded}
              bounded={false}
              info={(column) => (
                <FieldInfo
                  field={fields?.[column.id]}
                  name={inLocale(locale, column.label, column.label_en)}
                />
              )}
            />
          </HeldRows>
          <Pagination
            page={data.page}
            pageSize={data.page_size}
            total={total}
            onPageChange={onPage}
          />
          {isPublic && (
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
              <p className="min-w-0 flex-1 basis-56 text-xs text-ink-muted">
                {more &&
                  `${t('board.rows.publicReach', {
                    shown: formatNumber(reach, locale),
                    total: formatNumber(data.total, locale),
                  })} `}
                {t('board.rows.publicNote')}
              </p>
              {more && signIn && <SignInForAll slug={signIn} />}
            </div>
          )}
        </>
      )}
    </div>
  )
}

/**
 * The rows keep the most room they have taken for one reading at one width, so a shorter last
 * page leaves the pages under the pointer (owner, 28 December 2026). Another choice, search,
 * order or width lets go, and the rows fit again once they have come.
 */
function HeldRows({
  reading,
  settled,
  children,
}: {
  reading: string
  settled: boolean
  children: ReactNode
}) {
  const content = useRef<HTMLDivElement>(null)
  const [held, setHeld] = useState<{ at: string; height: number } | null>(null)
  useLayoutEffect(() => {
    const element = content.current
    if (!element || !settled) return
    const measure = () => {
      const at = `${reading}|${element.offsetWidth}`
      const height = Math.ceil(layoutHeight(element))
      setHeld((last) => {
        // Paging only adds room; another reading or width starts again from the rows.
        const top = last?.at === at ? Math.max(last.height, height) : height
        return last?.at === at && last.height === top ? last : { at, height: top }
      })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [reading, settled])
  const floor = held?.at.startsWith(`${reading}|`) ? held.height : 0
  return (
    <div style={floor > 0 ? { minHeight: floor } : undefined}>
      <div ref={content}>{children}</div>
    </div>
  )
}

/**
 * The way in to every row: signing in, then the same page in its workspace. Inside a frame on
 * another website it opens a new tab, where signing in works.
 */
function SignInForAll({ slug }: { slug: string }) {
  const { t } = useTranslation()
  const path = `lihat/${encodeURIComponent(slug)}/semua`
  const look =
    'inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-brand-700 hover:bg-brand-50'
  const content = (
    <>
      <LogIn aria-hidden="true" className="size-4 shrink-0" />
      {t('board.rows.signIn')}
    </>
  )
  if (window.parent !== window) {
    return (
      <a
        href={`${siteBase()}${path}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`${t('board.rows.signIn')} ${t('board.rows.newTab')}`}
        className={look}
      >
        {content}
      </a>
    )
  }
  return (
    <Link to={`/${path}`} className={look}>
      {content}
    </Link>
  )
}

/** In a workspace an administrator is told so, as on the data page. */
function SignedInLevel({ level, people }: { level: RowsPage['level']; people: boolean }) {
  const isAdmin = Boolean(useCurrentUser().data?.is_admin)
  return <LevelLine level={isAdmin ? 'ADMIN' : level} people={people} />
}
