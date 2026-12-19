import {
  formatDay,
  formatWib,
  type DatasetListItem,
  type QueryFilter,
  type RowsPage,
} from '@dashboard/shared'
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import { FileSpreadsheet, FileText, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/ui/Button'
import { Pagination } from '../../components/ui/Pagination'
import { Section } from '../../components/ui/Section'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { useToast } from '../../components/ui/toast-context'
import { inLocale, useLocale } from '../../i18n/use-locale'
import { apiErrorText } from '../../lib/api-errors'
import { saveFile } from '../../lib/download'
import { formatNumber } from '../../lib/format'
import { useDataSource } from '../../services/use-data-source'
import type { RowSort } from './cell'
import { CSV_ROWS, EXCEL_ROWS, fileName, workbookOf } from './export'
import { RowFilters } from './RowFilters'
import { RowsTable } from './RowsTable'
import { useFilterText } from './use-filter-text'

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
  const [filters, setFilters] = useState<QueryFilter[]>([])
  const [sort, setSort] = useState<RowSort | null>(null)
  const [page, setPage] = useState(1)
  const question = { filters, sort }
  const rows = useQuery({
    queryKey: ['rows', code, dataset.id, question, page],
    queryFn: () => ds.getRows(code, dataset.id, { ...question, page, page_size: PAGE_SIZE }),
    placeholderData: keepPreviousData,
    enabled: dataset.row_count !== null,
  })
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
    return (
      <Section>
        <ErrorState error={rows.error} onRetry={() => void rows.refetch()} />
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
        <Downloads code={code} dataset={dataset} name={name} data={data} question={question} />
      }
    >
      <div className="space-y-4">
        {data.masked && (
          <div className="flex items-start gap-3 rounded-xl bg-info-soft p-4 text-sm text-info">
            <ShieldCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
            <div className="min-w-0 space-y-1">
              <p className="font-semibold">{t('data.row.maskedTitle')}</p>
              <p>{t('data.row.maskedBody')}</p>
              {data.withheld > 0 && (
                <p>
                  {t('data.row.withheld', {
                    count: data.withheld,
                    people: formatNumber(data.withheld, locale),
                  })}
                </p>
              )}
            </div>
          </div>
        )}
        <RowFilters
          columns={data.columns}
          filters={filters}
          onChange={(next) => start(() => setFilters(next))}
        />
        {data.rows.length === 0 ? (
          <EmptyState filtered={filters.length > 0} description={t('data.row.nothing')} />
        ) : (
          <>
            <RowsTable
              page={data}
              sort={sort}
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
    </Section>
  )
}

function Downloads({
  code,
  dataset,
  name,
  data,
  question,
}: {
  code: string
  dataset: Shown
  name: string
  data: RowsPage
  question: { filters: QueryFilter[]; sort: RowSort | null }
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const ds = useDataSource()
  const toast = useToast()
  const filterText = useFilterText()
  const save = useMutation({
    mutationFn: async (kind: 'CSV' | 'EXCEL') => {
      const file = await ds.exportRows(code, dataset.id, question)
      if (kind === 'CSV') return saveFile(file.blob, file.filename ?? fileName(name, 'csv'))
      // What a reader needs when the workbook has left the website.
      const about: [string, string][] = [
        [t('fields.name'), name],
        [t('data.about.source'), dataset.source_label],
        [
          t('data.list.asOf'),
          data.stamp.as_of ? formatDay(data.stamp.as_of, locale, true) : t('data.asOfUnknown'),
        ],
        [t('data.row.savedAt'), formatWib(new Date().toISOString(), locale)],
        ...question.filters.map((filter): [string, string] => [
          t('data.row.filter'),
          filterText(filter, data.columns),
        ]),
        ...(data.masked
          ? [[t('data.row.protection'), t('data.row.maskedBody')] as [string, string]]
          : []),
      ]
      saveFile(
        workbookOf(
          await file.blob.text(),
          data.columns,
          { data: t('nav.data'), about: t('data.row.aboutSheet') },
          about,
        ),
        fileName(name, 'xlsx'),
      )
    },
    onSuccess: () => toast.show(t('data.row.saved')),
    onError: (error) => toast.show(apiErrorText(t, error), 'error'),
  })
  const none = data.total === 0
  const tooMany = (limit: number) => data.total > limit
  return (
    <div className="flex flex-col items-start gap-1 sm:items-end">
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          icon={FileSpreadsheet}
          loading={save.isPending && save.variables === 'EXCEL'}
          disabled={none || tooMany(EXCEL_ROWS) || save.isPending}
          onClick={() => save.mutate('EXCEL')}
        >
          {t('data.row.excel')}
        </Button>
        <Button
          variant="secondary"
          icon={FileText}
          loading={save.isPending && save.variables === 'CSV'}
          disabled={none || tooMany(CSV_ROWS) || save.isPending}
          onClick={() => save.mutate('CSV')}
        >
          {t('data.row.csv')}
        </Button>
      </div>
      {tooMany(EXCEL_ROWS) && (
        <p className="max-w-xs text-xs text-ink-muted sm:text-right">
          {t(tooMany(CSV_ROWS) ? 'data.row.tooManyCsv' : 'data.row.tooManyExcel', {
            excel: formatNumber(EXCEL_ROWS, locale),
            csv: formatNumber(CSV_ROWS, locale),
          })}
        </p>
      )}
    </div>
  )
}
