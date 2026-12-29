import { formatWib, type ContentKind, type ContentListItem } from '@dashboard/shared'
import { useMutation } from '@tanstack/react-query'
import {
  BookOpenText,
  ChartColumn,
  Copy,
  EllipsisVertical,
  Eye,
  FileDown,
  FileUp,
  LayoutDashboard,
  PencilLine,
  Plus,
  Trash2,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Sketch } from '../../components/Sketch'
import { Button, ButtonLink } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/Dialog'
import { FilterBar, SearchField, SelectFilter } from '../../components/ui/Filters'
import { PageHeader } from '../../components/ui/PageHeader'
import { ActionMenu } from '../../components/ui/Popover'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { useToast } from '../../components/ui/toast-context'
import { KIND_PATH, useContentChanged } from '../../hooks/content'
import { useContentList } from '../../hooks/queries'
import { useSpace } from '../../hooks/use-space'
import { inLocale, useLocale } from '../../i18n/use-locale'
import { apiErrorText } from '../../lib/api-errors'
import { spacePath } from '../../lib/home'
import { StatusBadges } from '../../publish/StatusBadges'
import { useDataSource } from '../../services/use-data-source'
import { ImportDialog } from '../../transfer/ImportDialog'
import { saveContentFile } from '../../transfer/save-content-file'

const ICON: Record<ContentKind, LucideIcon> = {
  DASHBOARD: LayoutDashboard,
  WORKSHEET: ChartColumn,
  STORY: BookOpenText,
}
const STATES = ['PRIVATE', 'USER_ONLY', 'PUBLIC', 'PENDING'] as const

export const DashboardListPage = () => <ContentListPage key="DASHBOARD" kind="DASHBOARD" />
export const WorksheetListPage = () => <ContentListPage key="WORKSHEET" kind="WORKSHEET" />
export const StoryListPage = () => <ContentListPage key="STORY" kind="STORY" />

/** Dashboards, charts or stories of one workspace. */
function ContentListPage({ kind }: { kind: ContentKind }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { code, workspace, canEdit } = useSpace()
  const list = useContentList(code, kind)
  const [params, setParams] = useSearchParams()
  const words = params.get('cari') ?? ''
  const state = params.get('status') ?? ''
  const change = (name: string, value: string) =>
    setParams(
      (now) => {
        const next = new URLSearchParams(now)
        if (value) next.set(name, value)
        else next.delete(name)
        return next
      },
      { replace: true, preventScrollReset: true },
    )
  const items = (list.data ?? []).filter(
    (item) =>
      [item.title, item.title_en, item.description, item.dataset_name]
        .join(' ')
        .toLowerCase()
        .includes(words.toLowerCase()) &&
      (!state || (state === 'PENDING' ? item.pending !== null : item.visibility_code === state)),
  )
  const path = `${spacePath(code)}/${KIND_PATH[kind]}`
  const [importing, setImporting] = useState(false)
  const create = canEdit ? (
    <>
      <Button variant="secondary" icon={FileUp} onClick={() => setImporting(true)}>
        {t('board.transfer.import')}
      </Button>
      <ButtonLink to={`${path}/baru`} icon={Plus}>
        {t(`board.list.create.${kind}`)}
      </ButtonLink>
    </>
  ) : null
  return (
    <>
      {canEdit && <ImportDialog open={importing} code={code} onClose={() => setImporting(false)} />}
      <PageHeader
        title={t(`board.list.title.${kind}`)}
        subtitle={t(`board.list.lead.${kind}`)}
        crumbs={[
          {
            label: workspace.data
              ? inLocale(locale, workspace.data.name, workspace.data.name_en)
              : code,
            to: spacePath(code),
          },
          { label: t(`board.list.title.${kind}`) },
        ]}
        actions={list.data && list.data.length > 0 ? create : null}
      />
      {list.isPending ? (
        <LoadingState rows={6} />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : list.data.length === 0 ? (
        <EmptyState
          title={t(`board.list.empty.${kind}`)}
          description={canEdit ? t(`board.list.emptyBody.${kind}`) : t('board.list.emptyReader')}
          action={create && <div className="flex flex-wrap justify-center gap-2">{create}</div>}
        />
      ) : (
        <>
          <FilterBar onReset={words || state ? () => setParams({}, { replace: true }) : undefined}>
            <SearchField
              label={t('board.list.search')}
              placeholder={t('board.list.searchPlaceholder')}
              value={words}
              onSearch={(value) => change('cari', value)}
            />
            {canEdit && (
              <SelectFilter
                label={t('board.list.state')}
                value={state}
                options={STATES.map((value) => ({
                  value,
                  label:
                    value === 'PENDING' ? t('board.status.pending') : t(`board.status.${value}`),
                }))}
                onChange={(value) => change('status', value)}
              />
            )}
          </FilterBar>
          {items.length === 0 ? (
            <EmptyState filtered description={t('states.noSearchResult')} />
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {items.map((item) => (
                <li key={item.id} className="relative">
                  <ContentCard item={item} path={path} canEdit={canEdit} locale={locale} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
  )
}

function ContentCard({
  item,
  path,
  canEdit,
  locale,
}: {
  item: ContentListItem
  path: string
  canEdit: boolean
  locale: 'id' | 'en'
}) {
  const { t } = useTranslation()
  const title = inLocale(locale, item.title, item.title_en)
  const Icon = ICON[item.kind]
  return (
    <>
      <Link
        to={`${path}/${item.id}`}
        className="group card-pasker flex h-full flex-col overflow-hidden rounded-2xl hover:-translate-y-0.5 hover:shadow-lg"
      >
        <span className="block border-b border-line bg-canvas px-4 pt-4">
          <Sketch items={item.sketch} className="rounded-t-lg" />
        </span>
        <span className="flex flex-1 flex-col gap-2 p-4">
          <span className="flex flex-wrap gap-1.5">
            <StatusBadges state={item} editor={canEdit} />
          </span>
          <span className="flex items-start gap-2 pr-9 leading-snug font-bold break-words text-brand-800 group-hover:underline">
            <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-ink-muted" />
            <span className="min-w-0">{title}</span>
          </span>
          {item.description && (
            <span className="line-clamp-4 text-sm text-ink-muted">{item.description}</span>
          )}
          <span
            className={`mt-auto flex min-h-11 items-end text-xs text-ink-muted ${canEdit ? 'pr-11' : ''}`}
          >
            <span>
              {item.kind === 'WORKSHEET'
                ? item.dataset_name
                : t(`board.list.parts.${item.kind}`, { count: item.parts })}
              {' · '}
              {t('board.list.updated', { time: formatWib(item.updated_at, locale) })}
            </span>
          </span>
        </span>
      </Link>
      {canEdit && <CardMenu item={item} title={title} path={path} />}
    </>
  )
}

function CardMenu({ item, title, path }: { item: ContentListItem; title: string; path: string }) {
  const { t } = useTranslation()
  const { code, isAdmin } = useSpace()
  const ds = useDataSource()
  const navigate = useNavigate()
  const changed = useContentChanged()
  const { show } = useToast()
  const [removing, setRemoving] = useState(false)
  const [updating, setUpdating] = useState(false)
  const copy = useMutation({
    mutationFn: () =>
      ds.copyContent(code, item.kind, item.id, t('board.list.copyOf', { title: item.title })),
    onSuccess: (detail) => {
      changed(code, detail)
      show(t('board.list.copied'))
      void navigate(`${path}/${detail.id}/ubah`)
    },
    onError: (error) => show(apiErrorText(t, error), 'error'),
  })
  const download = useMutation({
    mutationFn: () => ds.exportContent(code, item.kind, item.id),
    onSuccess: (file) => {
      const leftOut = saveContentFile(file, title)
      show(
        leftOut > 0
          ? t('board.transfer.downloadedLeftOut', { count: leftOut })
          : t('board.transfer.downloaded'),
      )
    },
    onError: (error) => show(apiErrorText(t, error), 'error'),
  })
  const remove = useMutation({
    mutationFn: () => ds.deleteContent(code, item.kind, item.id),
    onSuccess: () => {
      changed(code)
      setRemoving(false)
      show(t('board.list.removed'))
    },
    onError: (error) => {
      setRemoving(false)
      show(apiErrorText(t, error), 'error')
    },
  })
  return (
    <span className="absolute right-2 bottom-2">
      <ActionMenu
        label={t('board.list.menu', { title })}
        actions={[
          {
            label: t('actions.open'),
            icon: Eye,
            onSelect: () => void navigate(`${path}/${item.id}`),
          },
          {
            label: t('actions.edit'),
            icon: PencilLine,
            onSelect: () => void navigate(`${path}/${item.id}/ubah`),
          },
          { label: t('actions.duplicate'), icon: Copy, onSelect: () => copy.mutate() },
          {
            label: t('board.transfer.download'),
            icon: FileDown,
            disabled: download.isPending,
            onSelect: () => download.mutate(),
          },
          // A dashboard can take a changed file back and keep its address and embed codes.
          ...(item.kind === 'DASHBOARD'
            ? [
                {
                  label: t('board.transfer.update'),
                  icon: FileUp,
                  onSelect: () => setUpdating(true),
                },
              ]
            : []),
          {
            label: t('actions.delete'),
            icon: Trash2,
            danger: true,
            separated: true,
            // Taking something off the public page is for administrators.
            disabled: item.visibility_code === 'PUBLIC' && !isAdmin,
            onSelect: () => setRemoving(true),
          },
        ]}
        trigger={(props) => (
          <button
            type="button"
            {...props}
            aria-label={t('board.list.menu', { title })}
            className="inline-flex size-11 items-center justify-center rounded-full text-ink-muted hover:bg-brand-50 hover:text-brand-700 aria-expanded:bg-brand-50"
          >
            <EllipsisVertical aria-hidden="true" className="size-4" />
          </button>
        )}
      />
      {item.kind === 'DASHBOARD' && (
        <ImportDialog
          open={updating}
          code={code}
          target={{ id: item.id, title }}
          onClose={() => setUpdating(false)}
        />
      )}
      <ConfirmDialog
        open={removing}
        title={t('board.list.removeTitle', { title })}
        body={
          item.visibility_code === 'PUBLIC'
            ? t('board.list.removePublic')
            : t('board.list.removeBody')
        }
        confirmLabel={t('actions.delete')}
        busy={remove.isPending}
        onCancel={() => setRemoving(false)}
        onConfirm={() => remove.mutate()}
      />
    </span>
  )
}
