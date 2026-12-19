import {
  CLASSIFICATIONS,
  formatDay,
  NO_VALUE,
  SOURCE_KINDS,
  type DatasetListItem,
} from '@dashboard/shared'
import { DatabaseZap } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { ButtonLink } from '../../components/ui/Button'
import { FilterBar, SearchField, SelectFilter } from '../../components/ui/Filters'
import { PageHeader } from '../../components/ui/PageHeader'
import { ResponsiveTable } from '../../components/ui/ResponsiveTable'
import { Section } from '../../components/ui/Section'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { ClassificationBadge, PeopleBadge, SourceBadge, StateBadge } from '../../data/badges'
import { SpacePage, type Space } from '../../data/SpacePage'
import { useDatasets } from '../../hooks/queries'
import { inLocale, useLocale } from '../../i18n/use-locale'
import { formatNumber } from '../../lib/format'
import { spacePath } from '../../lib/home'

export function DatasetsPage() {
  const { t } = useTranslation()
  return (
    <SpacePage>
      {(space) => (
        <>
          <PageHeader
            title={t('nav.data')}
            subtitle={space.canEdit ? t('data.list.intro') : t('data.list.introReader')}
            crumbs={[{ label: space.name, to: spacePath(space.code) }, { label: t('nav.data') }]}
            actions={
              space.canEdit && (
                <ButtonLink to={spacePath(space.code, 'data/baru')} icon={DatabaseZap}>
                  {t('data.new.title')}
                </ButtonLink>
              )
            }
          />
          <DatasetList space={space} />
        </>
      )}
    </SpacePage>
  )
}

const STATES = ['HELD', 'FAILED', 'NONE_YET'] as const
const stateOf = (dataset: DatasetListItem) =>
  dataset.attention ?? (dataset.row_count === null ? 'NONE_YET' : 'READY')

function DatasetList({ space: { code, canEdit } }: { space: Space }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const datasets = useDatasets(code)
  // In the address, so a filtered list can be sent to a colleague and survives "back".
  const [params, setParams] = useSearchParams()
  const at = (name: string) => params.get(name) ?? ''
  const put = (name: string, value: string) =>
    setParams(
      (now) => {
        const next = new URLSearchParams(now)
        if (value) next.set(name, value)
        else next.delete(name)
        return next
      },
      { replace: true, preventScrollReset: true },
    )
  if (datasets.isPending) return <LoadingState />
  if (datasets.isError) {
    return <ErrorState error={datasets.error} onRetry={() => void datasets.refetch()} />
  }
  if (datasets.data.length === 0) {
    return (
      <Section>
        <EmptyState
          title={canEdit ? t('data.list.emptyTitle') : t('data.list.emptyReaderTitle')}
          description={canEdit ? t('data.list.empty') : t('data.list.emptyReader')}
          action={
            canEdit ? (
              <ButtonLink to={spacePath(code, 'data/baru')} icon={DatabaseZap}>
                {t('data.new.title')}
              </ButtonLink>
            ) : undefined
          }
        />
      </Section>
    )
  }

  const words = at('q').toLowerCase()
  const shown = datasets.data.filter(
    (d) =>
      (!words ||
        [d.name, d.name_en, d.description, d.source_label].some((text) =>
          text?.toLowerCase().includes(words),
        )) &&
      (!at('jenis') || d.source_kind === at('jenis')) &&
      (!at('klasifikasi') || d.classification_code === at('klasifikasi')) &&
      (!at('keadaan') || stateOf(d) === at('keadaan')),
  )
  const filtered = ['q', 'jenis', 'klasifikasi', 'keadaan'].some((name) => at(name))
  const reset = () => setParams({}, { replace: true })
  const rowsOf = (d: DatasetListItem) =>
    d.row_count === null ? NO_VALUE : formatNumber(d.row_count, locale)
  const used = (d: DatasetListItem) => t('data.list.usedBy', { count: d.worksheet_count })

  return (
    <>
      <FilterBar onReset={filtered ? reset : undefined}>
        <SearchField
          label={t('filters.keyword')}
          placeholder={t('data.list.searchPlaceholder')}
          value={at('q')}
          onSearch={(value) => put('q', value)}
        />
        <SelectFilter
          label={t('data.list.kind')}
          value={at('jenis')}
          onChange={(value) => put('jenis', value)}
          options={SOURCE_KINDS.map((kind) => ({ value: kind, label: t(`data.kind.${kind}`) }))}
        />
        <SelectFilter
          label={t('data.protect.classification')}
          value={at('klasifikasi')}
          onChange={(value) => put('klasifikasi', value)}
          options={CLASSIFICATIONS.map((value) => ({
            value,
            label: t(`data.classification.${value}`),
          }))}
        />
        {canEdit && (
          <SelectFilter
            label={t('data.list.state')}
            value={at('keadaan')}
            onChange={(value) => put('keadaan', value)}
            options={STATES.map((value) => ({ value, label: t(`data.attention.${value}`) }))}
          />
        )}
      </FilterBar>
      <Section>
        {shown.length === 0 ? (
          <EmptyState filtered description={t('states.noSearchResult')} />
        ) : (
          <ResponsiveTable
            caption={t('data.list.caption')}
            rows={shown}
            rowKey={(d) => d.id}
            rowLink={(d) => spacePath(code, `data/${d.id}`)}
            primary={(d) => ({ title: inLocale(locale, d.name, d.name_en) })}
            cardFields={(d) => (
              <>
                <StateBadge dataset={d} />
                <ClassificationBadge value={d.classification_code} />
                {d.is_people && <PeopleBadge />}
                {d.row_count !== null && (
                  <span className="w-full text-xs text-ink-muted tabular-nums">
                    {t('data.rows', { count: d.row_count, rows: rowsOf(d) })}
                    {d.stamp.as_of &&
                      ` · ${t('data.asOf', { date: formatDay(d.stamp.as_of, locale) })}`}
                  </span>
                )}
              </>
            )}
            columns={[
              {
                key: 'name',
                header: t('fields.name'),
                className: 'w-[34%] break-words',
                render: (d) => inLocale(locale, d.name, d.name_en),
              },
              {
                key: 'source',
                header: t('data.list.source'),
                hideBelow: 'lg',
                render: (d) => (
                  <span className="flex flex-col items-start gap-1">
                    <SourceBadge value={d.source_kind} />
                    <span className="text-xs break-words text-ink-muted">{d.source_label}</span>
                  </span>
                ),
              },
              {
                key: 'protection',
                header: t('data.protect.classification'),
                render: (d) => (
                  <span className="flex flex-wrap gap-1">
                    <ClassificationBadge value={d.classification_code} />
                    {d.is_people && <PeopleBadge />}
                  </span>
                ),
              },
              {
                key: 'rows',
                header: t('data.list.rows'),
                className: 'text-right tabular-nums whitespace-nowrap',
                render: rowsOf,
              },
              {
                key: 'as_of',
                header: t('data.list.asOf'),
                className: 'whitespace-nowrap',
                render: (d) => formatDay(d.stamp.as_of, locale),
              },
              ...(canEdit
                ? [
                    {
                      key: 'used',
                      header: t('data.list.used'),
                      hideBelow: 'xl' as const,
                      className: 'whitespace-nowrap',
                      render: used,
                    },
                    {
                      key: 'state',
                      header: t('fields.status'),
                      render: (d: DatasetListItem) => <StateBadge dataset={d} />,
                    },
                  ]
                : []),
            ]}
          />
        )}
      </Section>
    </>
  )
}
