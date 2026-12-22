import {
  WHOLE_LIST,
  type BoundQuery,
  type BundleWorksheet,
  type ChartList,
  type Locale,
} from '@dashboard/shared'
import { keepPreviousData, skipToken, useQuery } from '@tanstack/react-query'
import { Database, Search, TriangleAlert } from 'lucide-react'
import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { CardMessage } from '../charts/CardMessage'
import { isGone } from '../data/gone'
import { dimLabel, figure, memberText } from '../charts/shape'
import { useChartWords } from '../charts/words'
import { CloseButton } from '../components/ui/CloseButton'
import { Pagination } from '../components/ui/Pagination'
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States'
import { useDebounced } from '../hooks/use-debounced'
import { useLocale } from '../i18n/use-locale'
import { formatNumber } from '../lib/format'
import { useBoard } from './board-context'
import { Overlay } from './Overlay'
import { hasList } from './source'
import { sourceLines } from './source-lines'

/** The list changes with a new snapshot only, as the chart does. */
const FRESH_MS = 5 * 60_000
const HEAD =
  'sticky top-0 z-10 border-b border-line-strong bg-brand-50 px-3 py-2 text-xs font-bold text-brand-800'
const CELL = 'border-b border-line px-3 py-1.5 align-top'

/**
 * "Lihat Semua": the whole list behind a chart that keeps only its largest members, ranked as
 * the chart ranks them, under the same choices of the page and with the same protection.
 */
export function SeeAll({
  itemKey,
  bound,
  title,
  onClose,
}: {
  itemKey: string
  bound: BoundQuery & { worksheet: BundleWorksheet }
  title: string
  onClose: () => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const board = useBoard()
  const { source, state } = board
  const [typed, setTyped] = useState('')
  const search = useDebounced(typed.trim(), 300)
  const [page, setPage] = useState(1)
  // Another search starts at the first page again.
  const [searched, setSearched] = useState(search)
  if (searched !== search) {
    setSearched(search)
    setPage(1)
  }
  const ask = source.list
  const answer = useQuery({
    queryKey: [
      'see-all',
      source.id,
      itemKey,
      JSON.stringify([bound.dataset_id, bound.query]),
      search,
      page,
      locale,
    ],
    queryFn: ask ? () => ask(itemKey, state, bound, { search, page, locale }) : skipToken,
    placeholderData: keepPreviousData,
    staleTime: FRESH_MS,
  })
  const list = hasList(answer.data) ? answer.data : null
  // Each page is read from its top.
  const region = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    region.current?.scrollTo?.({ top: 0 })
  }, [list?.page, search])

  const lines = sourceLines(board, locale, t, { worksheets: [bound.worksheet] })
  const label = t('board.seeAll.openFor', { title })
  let body: ReactNode
  if (answer.isPending) {
    body = <LoadingState rows={6} />
  } else if (answer.isError && isGone(answer.error)) {
    // The data began hiding small groups after the page was opened: the list is gone for
    // good, so a retry would only fail again.
    body = <CardMessage icon={Database} body={t('board.seeAll.gone')} />
  } else if (answer.isError) {
    body = <ErrorState error={answer.error} onRetry={() => void answer.refetch()} />
  } else if (answer.data && 'error' in answer.data) {
    body = <CardMessage icon={TriangleAlert} body={t(`board.problem.${answer.data.error}`)} alert />
  } else if (list && list.rows.length === 0) {
    body = search ? (
      <EmptyState filtered description={t('states.noSearchResult')} />
    ) : list.masked > 0 ? (
      <EmptyState title={t('chart.allMasked')} description={t('chart.allMaskedBody')} />
    ) : (
      <EmptyState
        title={t('chart.empty')}
        description={
          list.stamp.people
            ? t('chart.emptyPeople', { count: list.stamp.people.min })
            : t('chart.emptyBody')
        }
      />
    )
  } else if (list) {
    body = (
      <ListTable
        list={list}
        caption={t('board.seeAll.caption', { title })}
        busy={answer.isPlaceholderData}
        region={region}
      />
    )
  }

  // A steady height, so the dialog does not jump while somebody searches or turns pages.
  return (
    <Overlay
      label={label}
      onClose={onClose}
      className="flex h-[min(46rem,100%)] max-w-3xl flex-col p-4 sm:p-6"
    >
      <header className="flex shrink-0 items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-lg leading-snug font-bold break-words text-brand-800">{title}</h2>
          <p className="text-sm text-ink-muted" aria-live="polite">
            {list &&
              (search
                ? t('board.seeAll.found', { count: list.total })
                : t('board.seeAll.lead', { count: list.members }))}
          </p>
        </div>
        <CloseButton onClick={onClose} first={false} />
      </header>
      <div className="relative mt-3 shrink-0">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted"
        />
        <input
          type="search"
          data-autofocus
          value={typed}
          maxLength={WHOLE_LIST.search}
          onChange={(event) => setTyped(event.target.value)}
          aria-label={t('board.seeAll.search', { name: firstName(list, locale) })}
          placeholder={t('board.seeAll.searchPlaceholder')}
          className="min-h-11 w-full rounded-lg border border-line-strong bg-surface pr-3 pl-9 text-sm"
        />
      </div>
      <div className="mt-3 flex min-h-0 flex-1 flex-col">{body}</div>
      {list && list.rows.length > 0 && (
        <Pagination
          page={list.page}
          pageSize={list.page_size}
          total={list.total}
          onPageChange={setPage}
        />
      )}
      <Notes list={list} lines={lines} />
    </Overlay>
  )
}

/** The name of the first category, for the search box: "Cari Jabatan". */
function firstName(list: ChartList | null, locale: Locale): string {
  const dim = list?.dims[0]
  return dim ? dimLabel(dim, locale) : ''
}

function ListTable({
  list,
  caption,
  busy,
  region,
}: {
  list: ChartList
  caption: string
  busy: boolean
  region: RefObject<HTMLDivElement | null>
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const words = useChartWords()
  return (
    <div
      ref={region}
      tabIndex={0}
      role="region"
      aria-label={caption}
      aria-busy={busy}
      className={`min-h-0 overflow-auto rounded-lg border border-line transition-opacity duration-150 ${
        busy ? 'opacity-60' : ''
      }`}
    >
      <table className="w-full border-separate border-spacing-0 text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col" className={`${HEAD} w-0 text-right whitespace-nowrap`}>
              {t('board.seeAll.rank')}
            </th>
            {list.dims.map((dim, d) => (
              <th key={`d${d}`} scope="col" className={`${HEAD} text-left`}>
                {dimLabel(dim, locale)}
              </th>
            ))}
            {list.measures.map((measure, m) => (
              <th key={`m${m}`} scope="col" className={`${HEAD} text-right`}>
                {dimLabel(measure, locale) || words.rows}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {list.rows.map((row) => (
            <tr key={JSON.stringify(row.d)} className="odd:bg-surface even:bg-canvas/60">
              <td className={`${CELL} text-right text-ink-muted tabular-nums`}>
                {formatNumber(row.r, locale)}
              </td>
              {row.d.map((key, d) => (
                <td key={`d${d}`} className={`${CELL} break-words`}>
                  {list.dims[d] ? memberText(list.dims[d], key, locale, words) : key}
                </td>
              ))}
              {row.m.map((value, m) => (
                <td key={`m${m}`} className={`${CELL} text-right tabular-nums`}>
                  {row.x === 1 && value === null ? (
                    <abbr title={t('chart.maskedCell')} className="no-underline">
                      ***
                    </abbr>
                  ) : (
                    figure(value, list.measures[m]?.format ?? {}, locale)
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** What was left out to protect people, and where the figures come from. */
function Notes({
  list,
  lines,
}: {
  list: ChartList | null
  lines: { name: string | null; text: string }[]
}) {
  const { t } = useTranslation()
  const notes = [
    list && list.masked > 0 && t('chart.masked', { count: list.masked }),
    list?.rows.some((row) => row.x === 1) && t('chart.maskedSome'),
  ].filter((note): note is string => Boolean(note))
  if (notes.length === 0 && lines.length === 0) return null
  return (
    <footer className="mt-3 shrink-0 space-y-1 text-xs leading-relaxed text-ink-muted">
      {notes.map((note) => (
        <p key={note}>{note}</p>
      ))}
      {lines.map((line) => (
        <p key={`${line.name ?? ''} ${line.text}`} className="flex items-start gap-2">
          <Database aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
          <span className="min-w-0 break-words">
            {line.name && <span className="font-semibold text-ink">{line.name} · </span>}
            {line.text}
          </span>
        </p>
      ))}
    </footer>
  )
}
