import type { DatasetListItem } from '@dashboard/shared'
import { ChartColumn } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams, useSearchParams } from 'react-router'
import { ButtonLink } from '../../components/ui/Button'
import { PageHeader } from '../../components/ui/PageHeader'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { Tabs, type TabItem } from '../../components/ui/Tabs'
import { ClassificationBadge, PeopleBadge, StateBadge } from '../../data/badges'
import type { PartProps } from '../../data/detail/EditForm'
import { Facts } from '../../data/detail/Facts'
import { FieldsTab } from '../../data/detail/FieldsTab'
import { OverviewTab } from '../../data/detail/OverviewTab'
import { RelationsTab } from '../../data/detail/RelationsTab'
import { RowsTab } from '../../data/detail/RowsTab'
import { RulesTab } from '../../data/detail/RulesTab'
import { StateBanner } from '../../data/detail/StateBanner'
import { UpdatesTab } from '../../data/detail/UpdatesTab'
import { isGone } from '../../data/gone'
import { RowsView } from '../../data/rows/RowsView'
import { SpacePage, type Space } from '../../data/SpacePage'
import { useLiveDataset } from '../../data/use-dataset'
import { useDatasets } from '../../hooks/queries'
import { inLocale, useLocale } from '../../i18n/use-locale'
import { spacePath } from '../../lib/home'
import { NotFoundPage } from '../NotFoundPage'

export function DatasetPage() {
  const { id = '' } = useParams()
  return (
    <SpacePage>
      {(space) =>
        space.canEdit ? (
          <EditorView key={id} space={space} id={id} />
        ) : (
          <ReaderView key={id} space={space} id={id} />
        )
      }
    </SpacePage>
  )
}

function Header({
  space,
  dataset,
  editor,
}: {
  space: Space
  dataset: DatasetListItem
  editor: boolean
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const name = inLocale(locale, dataset.name, dataset.name_en)
  return (
    <PageHeader
      title={name}
      crumbs={[
        { label: space.name, to: spacePath(space.code) },
        { label: t('nav.data'), to: spacePath(space.code, 'data') },
        { label: name },
      ]}
      badges={
        <>
          <ClassificationBadge value={dataset.classification_code} />
          {dataset.is_people && <PeopleBadge />}
          {editor && <StateBadge dataset={dataset} />}
        </>
      }
      actions={
        editor &&
        dataset.row_count !== null && (
          <ButtonLink
            to={spacePath(space.code, `worksheet/baru?data=${dataset.id}`)}
            icon={ChartColumn}
          >
            {t('data.new.makeChart')}
          </ButtonLink>
        )
      }
    />
  )
}

const FIRST = 'ringkasan'
const UPDATES = 'pembaruan'

function EditorView({ space, id }: { space: Space; id: string }) {
  const { t } = useTranslation()
  const { code, isAdmin } = space
  const query = useLiveDataset(code, id)
  const [params, setParams] = useSearchParams()
  const wanted = params.get('tab') ?? FIRST
  const [editing, setEditing] = useState<string | null>(null)
  const [seen, setSeen] = useState(wanted)
  if (seen !== wanted) {
    // A form belongs to its tab: coming back later starts with reading again.
    setSeen(wanted)
    setEditing(null)
  }
  if (query.isPending) return <LoadingState />
  if (query.isError) {
    return isGone(query.error) ? (
      <NotFoundPage reason="item" />
    ) : (
      <ErrorState error={query.error} onRetry={() => void query.refetch()} />
    )
  }
  const dataset = query.data
  const open = (tab: string) => {
    // The first tab has no name in the address, so a plain link stays plain.
    void setParams(tab === FIRST ? {} : { tab }, { preventScrollReset: true })
  }
  const part: PartProps = { code, dataset, isAdmin, editing, onEdit: setEditing }
  const tabs: TabItem[] = [
    { id: FIRST, label: t('nav.overview'), content: <OverviewTab {...part} /> },
    {
      id: 'kolom',
      label: t('data.tab.fields'),
      count: dataset.fields.length,
      content: <FieldsTab {...part} />,
    },
    {
      id: UPDATES,
      label: t('data.tab.updates'),
      content: <UpdatesTab code={code} dataset={dataset} />,
    },
    {
      id: 'hubungan',
      label: t('data.tab.relations'),
      count: dataset.relations.length,
      content: <RelationsTab code={code} dataset={dataset} />,
    },
    ...(isAdmin || dataset.can_view_rows
      ? [{ id: 'baris', label: t('data.tab.rows'), content: <RowsTab {...part} /> }]
      : []),
    ...(isAdmin
      ? [
          {
            id: 'akses',
            label: t('data.tab.rules'),
            content: <RulesTab code={code} dataset={dataset} />,
          },
        ]
      : []),
  ]
  const active = tabs.some((tab) => tab.id === wanted) ? wanted : FIRST
  return (
    <>
      <Header space={space} dataset={dataset} editor />
      <Facts dataset={dataset} />
      <StateBanner dataset={dataset} onOpen={active === UPDATES ? null : () => open(UPDATES)} />
      <Tabs label={t('data.tab.label')} tabs={tabs} active={active} onChange={open} />
    </>
  )
}

/** Readers come for the rows they were given; the rest of the data page is for editors. */
function ReaderView({ space, id }: { space: Space; id: string }) {
  const datasets = useDatasets(space.code)
  if (datasets.isPending) return <LoadingState />
  if (datasets.isError) {
    return <ErrorState error={datasets.error} onRetry={() => void datasets.refetch()} />
  }
  const dataset = datasets.data.find((item) => item.id === id)
  if (!dataset) return <NotFoundPage reason="item" />
  return (
    <>
      <Header space={space} dataset={dataset} editor={false} />
      <RowsView code={space.code} dataset={dataset} />
    </>
  )
}
