import { formatDay, type DatasetListItem, type QueryFilter } from '@dashboard/shared'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { CircleAlert, FileDown, RotateCw } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Switch } from '../../components/a11y/Switch'
import { Button } from '../../components/ui/Button'
import { Pagination } from '../../components/ui/Pagination'
import { Section } from '../../components/ui/Section'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { useCurrentUser } from '../../hooks/queries'
import { inLocale, useLocale } from '../../i18n/use-locale'
import { serverText } from '../../lib/api-errors'
import { formatNumber } from '../../lib/format'
import { ApiClientError } from '../../services/api-client'
import { useDataSource } from '../../services/use-data-source'
import { Notice } from '../detail/ProtectionPart'
import type { RowSort } from './cell'
import { RowFilters } from './RowFilters'
import { RowRequestDialog } from './RowRequestDialog'
import { LevelLine, MaskedNote, type RowsLevel } from './RowsNotes'
import { RowsTable } from './RowsTable'

const PAGE_SIZE = 50

type Shown = Pick<
  DatasetListItem,
  'id' | 'name' | 'name_en' | 'is_people' | 'source_label' | 'row_count'
>
/** The rows behind the charts, page by page, for people who may open them. */
export function RowsView({ code, dataset }: { code: string; dataset: Shown }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const ds = useDataSource()
  const isAdmin = Boolean(useCurrentUser().data?.is_admin)
  const [filters, setFilters] = useState<QueryFilter[]>([])
  const [sort, setSort] = useState<RowSort | null>(null)
  const [page, setPage] = useState(1)
  const [reveal, setReveal] = useState(false)
  const [asking, setAsking] = useState(false)
  // Only sent when asked for: every opening of names and NIK is written down.
  const question = { filters, sort, ...(reveal && { reveal }) }
  const rows = useQuery({
    queryKey: ['rows', code, dataset.id, question, page],
    queryFn: () => ds.getRows(code, dataset.id, { ...question, page, page_size: PAGE_SIZE }),
    placeholderData: keepPreviousData,
    enabled: dataset.row_count !== null,
  })
  // The columns the server kept back, remembered while they are shown: they go back behind
  // the switch, and their filters with them, when it is turned off.
  const kept = rows.data?.hidden_identity ?? []
  const [identity, setIdentity] = useState<readonly string[]>([])
  if (kept.length > 0 && kept.join() !== identity.join()) setIdentity(kept)
  const name = inLocale(locale, dataset.name, dataset.name_en)
  const start = (change: () => void) => {
    change()
    setPage(1)
  }

  if (dataset.row_count === null) {
    return (
      <Section>
        <EmptyState description={t('data.row.noFigures')} />
      </Section>
    )
  }
  if (rows.isPending) return <LoadingState rows={8} />
  if (rows.isError) {
    // A rule or a source table that cannot be read says which one, not only "no permission".
    const why =
      rows.error instanceof ApiClientError ? serverText(t, rows.error.details[0]?.message) : null
    return (
      <Section>
        {why ? (
          <div role="alert" className="flex flex-col items-center gap-3 px-4 py-10 text-center">
            <CircleAlert aria-hidden="true" className="size-10 text-danger" />
            <p className="font-semibold">{t('states.errorTitle')}</p>
            <p className="max-w-md text-sm text-ink-muted">{why}</p>
            <Button icon={RotateCw} onClick={() => void rows.refetch()}>
              {t('actions.retry')}
            </Button>
          </div>
        ) : (
          <ErrorState error={rows.error} onRetry={() => void rows.refetch()} />
        )}
        {(filters.length > 0 || sort) && (
          // A condition the server cannot answer must never lock anyone out.
          <p className="text-center">
            <Button
              variant="ghost"
              onClick={() =>
                start(() => {
                  setFilters([])
                  setSort(null)
                })
              }
            >
              {t('data.rowFilter.clear')}
            </Button>
          </p>
        )}
      </Section>
    )
  }
  const data = rows.data
  const level: RowsLevel = isAdmin ? 'ADMIN' : data.level
  // The level only changes what is seen in data about people, or where names are kept back.
  const showLevel = dataset.is_people || data.hidden_identity.length > 0 || data.revealed
  const canReveal = data.level === 'FULL' && (data.hidden_identity.length > 0 || data.revealed)
  const identityNames = data.columns
    .filter((column) => identity.includes(column.id))
    .map((column) => inLocale(locale, column.label, column.label_en))
    .join(', ')
  // A column the server keeps back can be neither searched nor filtered on.
  const filterable = data.columns.filter((column) => !data.hidden_identity.includes(column.id))
  return (
    <Section
      title={t('data.row.title')}
      description={[
        t('data.rows', { count: data.total, rows: formatNumber(data.total, locale) }),
        data.stamp.as_of
          ? t('data.asOf', { date: formatDay(data.stamp.as_of, locale) })
          : t('data.asOfUnknown'),
        t('data.sourceLine', { source: dataset.source_label }),
      ].join(' · ')}
      action={
        <Button
          variant="secondary"
          icon={FileDown}
          disabled={data.total === 0}
          onClick={() => setAsking(true)}
        >
          {t('data.rowRequest.ask')}
        </Button>
      }
    >
      <div className="space-y-4">
        {showLevel && <LevelLine level={level} people={dataset.is_people} />}
        {canReveal && (
          <Switch
            checked={reveal}
            onChange={(on) =>
              start(() => {
                setReveal(on)
                if (!on) setFilters((now) => now.filter((f) => !identity.includes(f.field)))
              })
            }
            label={t('data.row.reveal')}
            hint={t(reveal ? 'data.row.revealedHint' : 'data.row.revealHint', {
              columns: identityNames,
            })}
          />
        )}
        {data.masked && <MaskedNote withheld={data.withheld} />}
        {data.ignored.length > 0 && (
          <Notice text={t('data.row.ignored', { columns: data.ignored.join(', ') })} />
        )}
        <RowFilters
          columns={filterable}
          filters={filters}
          onChange={(next) => start(() => setFilters(next))}
        />
        {data.rows.length === 0 ? (
          <EmptyState filtered={filters.length > 0} description={t('data.row.nothing')} />
        ) : (
          <>
            {!data.sortable && <p className="text-xs text-ink-muted">{t('data.row.unsorted')}</p>}
            <RowsTable
              page={data}
              sort={data.sortable ? sort : null}
              onSort={(next) => start(() => setSort(next))}
              caption={t('data.row.caption', { name })}
              faded={rows.isPlaceholderData}
            />
            <Pagination
              page={data.page}
              pageSize={data.page_size}
              total={data.total}
              onPageChange={setPage}
            />
          </>
        )}
      </div>
      <RowRequestDialog
        open={asking}
        onClose={() => setAsking(false)}
        code={code}
        datasetId={dataset.id}
        name={name}
        filters={filters}
        columns={data.columns}
        rows={data.total}
        level={data.level}
        people={dataset.is_people}
        identity={identity.length > 0}
        inSource={data.has_identity === true}
      />
    </Section>
  )
}
