import { formatWib, type ContentListItem } from '@dashboard/shared'
import {
  Archive,
  ArrowRight,
  ChartColumn,
  CircleCheck,
  CircleX,
  Hand,
  Hourglass,
  LayoutDashboard,
  MessageSquareWarning,
  Table2,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Sketch } from '../../components/Sketch'
import { Badge } from '../../components/ui/Badge'
import { ButtonLink } from '../../components/ui/Button'
import { PageHeader } from '../../components/ui/PageHeader'
import { PASTEL_CHIP, pastelFor } from '../../components/ui/pastel'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { RoleBadge } from '../../data/badges'
import { SpacePage, type Space } from '../../data/SpacePage'
import { newest, todosOf, type Todo } from '../../data/space/todos'
import { KIND_PATH } from '../../hooks/content'
import { useContentList, useCurrentUser, useDatasets } from '../../hooks/queries'
import { inLocale, useLocale } from '../../i18n/use-locale'
import { formatNumber } from '../../lib/format'
import { spacePath } from '../../lib/home'
import { StatusBadges } from '../../publish/StatusBadges'

/** The first page of a workspace: what to do next for editors, what to look at for readers. */
export function SpaceHomePage() {
  return <SpacePage>{(space) => <SpaceHome space={space} />}</SpacePage>
}

function SpaceHome({ space }: { space: Space }) {
  const { t } = useTranslation()
  const { workspace, canEdit, isAdmin } = space
  const me = useCurrentUser()
  const several = isAdmin || (me.data?.workspaces.length ?? 0) > 1
  return (
    <>
      <PageHeader
        title={space.name}
        subtitle={workspace.description}
        // With one workspace, /ruang only leads back here: the trail names the place instead.
        crumbs={[
          several ? { label: t('nav.allSpaces'), to: '/ruang' } : { label: t('nav.space') },
          { label: space.name },
        ]}
        badges={
          <>
            <span
              className={`rounded-md px-2 py-0.5 text-xs font-bold ${PASTEL_CHIP[pastelFor(space.code)]}`}
            >
              {space.code}
            </span>
            {workspace.is_archived ? (
              <Badge tone="muted" icon={Archive} label={t('data.space.archived')} />
            ) : (
              !isAdmin && <RoleBadge value={workspace.role_code} />
            )}
          </>
        }
      />
      {workspace.is_archived && (
        <p className="mb-6 flex items-start gap-3 rounded-xl bg-neutral-soft p-4 text-sm">
          <Archive aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-neutral" />
          <span>{t('data.space.archivedBody')}</span>
        </p>
      )}
      <div className="space-y-8">
        {canEdit && <Attention code={space.code} />}
        {canEdit && <Steps space={space} />}
        <Newest space={space} />
      </div>
    </>
  )
}

const LOOK: Record<Todo['kind'], { icon: LucideIcon; tone: string }> = {
  HELD: { icon: Hand, tone: 'bg-warning-soft text-warning' },
  FAILED: { icon: CircleX, tone: 'bg-danger-soft text-danger' },
  REJECTED: { icon: MessageSquareWarning, tone: 'bg-danger-soft text-danger' },
  PENDING: { icon: Hourglass, tone: 'bg-info-soft text-info' },
}
/** More than this is a wall; the rest opens with one click. */
const FEW = 4

/** Only there when something waits for a person. */
function Attention({ code }: { code: string }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const [all, setAll] = useState(false)
  const datasets = useDatasets(code)
  const charts = useContentList(code, 'WORKSHEET')
  const dashboards = useContentList(code, 'DASHBOARD')
  const stories = useContentList(code, 'STORY')
  const todos = todosOf(datasets.data ?? [], [
    ...(charts.data ?? []),
    ...(dashboards.data ?? []),
    ...(stories.data ?? []),
  ])
  if (todos.length === 0) return null
  const text = (todo: Todo): { name: string; body: string } => {
    switch (todo.kind) {
      case 'HELD':
      case 'FAILED':
        return {
          name: inLocale(locale, todo.dataset.name, todo.dataset.name_en),
          body: t(`data.todo.${todo.kind}`),
        }
      case 'REJECTED': {
        const { title, title_en: titleEn, rejected } = todo.content
        return {
          name: inLocale(locale, title, titleEn),
          body: rejected?.decision_note
            ? t('data.todo.REJECTED_NOTE', { note: rejected.decision_note })
            : t('data.todo.REJECTED'),
        }
      }
      case 'PENDING': {
        const { title, title_en: titleEn, pending } = todo.content
        return {
          name: inLocale(locale, title, titleEn),
          body: t('data.todo.PENDING', { time: formatWib(pending?.requested_at, locale) }),
        }
      }
    }
  }
  return (
    <section aria-labelledby="attention" className="animate-fade-in">
      <h2 id="attention" className="mb-3 text-lg font-bold">
        {t('data.todo.title')}{' '}
        <span className="text-base font-normal text-ink-muted tabular-nums">({todos.length})</span>
      </h2>
      <ul className="space-y-2">
        {(all ? todos : todos.slice(0, FEW)).map((todo) => {
          const { icon: Icon, tone } = LOOK[todo.kind]
          const { name, body } = text(todo)
          return (
            <li key={todo.key}>
              <Link
                to={spacePath(code, todo.page)}
                className="group flex items-start gap-3 rounded-xl border border-line bg-surface p-3 shadow-xs hover:border-brand-500 sm:items-center sm:p-4"
              >
                <span
                  className={`inline-flex size-9 shrink-0 items-center justify-center rounded-lg ${tone}`}
                >
                  <Icon aria-hidden="true" className="size-4.5" />
                </span>
                <span className="min-w-0 flex-1 text-sm">
                  <span className="block font-semibold break-words group-hover:underline">
                    {name}
                  </span>
                  <span className="mt-0.5 block break-words text-ink-muted">{body}</span>
                </span>
                <ArrowRight
                  aria-hidden="true"
                  className="mt-2.5 size-4 shrink-0 text-ink-muted sm:mt-0"
                />
              </Link>
            </li>
          )
        })}
      </ul>
      {todos.length > FEW && (
        <button
          type="button"
          aria-expanded={all}
          onClick={() => setAll(!all)}
          className="mt-2 inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-semibold text-brand-700 hover:underline"
        >
          {all ? t('data.todo.fewer') : t('data.todo.all', { total: todos.length })}
        </button>
      )}
    </section>
  )
}

/** From data to a dashboard in three steps; the first one still to do stands out. */
function Steps({ space }: { space: Space }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { counts } = space.workspace
  const steps = [
    { key: 'data', icon: Table2, count: counts.datasets, page: 'data' },
    { key: 'chart', icon: ChartColumn, count: counts.worksheets, page: 'worksheet' },
    { key: 'dashboard', icon: LayoutDashboard, count: counts.dashboards, page: 'dashboard' },
  ] as const
  const next = steps.find((step) => step.count === 0)?.key
  return (
    <section aria-labelledby="steps">
      <h2 id="steps" className="mb-3 text-lg font-bold">
        {t('data.step.title')}
      </h2>
      <ol className="grid gap-4 md:grid-cols-3">
        {steps.map(({ key, icon: Icon, count, page }, i) => {
          const done = count > 0
          return (
            <li
              key={key}
              aria-current={key === next ? 'step' : undefined}
              className={`flex flex-col gap-3 rounded-2xl border bg-surface p-5 shadow-xs ${
                key === next ? 'border-brand-600 ring-1 ring-brand-600' : 'border-line'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex size-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                  <Icon aria-hidden="true" className="size-5" />
                </span>
                <span className="flex items-center gap-1 text-xs font-semibold text-ink-muted">
                  {done && <CircleCheck aria-hidden="true" className="size-4 text-success" />}
                  {t('data.step.number', { n: i + 1 })}
                </span>
              </div>
              <div className="space-y-1">
                <h3 className="font-bold break-words">{t(`data.step.${key}.title`)}</h3>
                <p className="text-sm text-ink-muted">{t(`data.step.${key}.body`)}</p>
              </div>
              <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
                <ButtonLink
                  to={spacePath(space.code, `${page}/baru`)}
                  variant={key === next ? 'primary' : 'secondary'}
                >
                  {t(`data.step.${key}.create`)}
                </ButtonLink>
                {done && (
                  <Link
                    to={spacePath(space.code, page)}
                    className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-700 hover:underline"
                  >
                    {t(`data.step.${key}.list`, { count, number: formatNumber(count, locale) })}
                  </Link>
                )}
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

const SHOWN = 6

function Newest({ space }: { space: Space }) {
  const { t } = useTranslation()
  const { code, canEdit } = space
  const dashboards = useContentList(code, 'DASHBOARD')
  const all = dashboards.data ?? []
  // The steps above already tell an editor how to make the first one.
  if (canEdit && dashboards.data?.length === 0) return null
  return (
    <section aria-labelledby="newest">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="newest" className="text-lg font-bold">
          {t('data.newest.title')}
        </h2>
        {all.length > SHOWN && (
          <Link
            to={spacePath(code, 'dashboard')}
            className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-brand-700 hover:underline"
          >
            {t('actions.viewAll')}
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        )}
      </div>
      {dashboards.isPending ? (
        <LoadingState rows={4} />
      ) : dashboards.isError ? (
        <ErrorState error={dashboards.error} onRetry={() => void dashboards.refetch()} />
      ) : all.length === 0 ? (
        <div className="rounded-xl border border-line bg-surface">
          <EmptyState title={t('data.newest.noneTitle')} description={t('data.newest.none')} />
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {newest(all, SHOWN).map((item) => (
            <li key={item.id}>
              <DashboardCard code={code} item={item} editor={canEdit} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function DashboardCard({
  code,
  item,
  editor,
}: {
  code: string
  item: ContentListItem
  editor: boolean
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  return (
    <Link
      to={spacePath(code, `${KIND_PATH.DASHBOARD}/${item.id}`)}
      className="group card-pasker flex h-full flex-col overflow-hidden rounded-2xl hover:-translate-y-0.5 hover:shadow-lg"
    >
      <span className="block border-b border-line bg-canvas px-4 pt-4">
        <Sketch items={item.sketch} className="rounded-t-lg" />
      </span>
      <span className="flex flex-1 flex-col gap-2 p-4">
        <span className="flex flex-wrap gap-1.5">
          <StatusBadges state={item} editor={editor} />
        </span>
        <span className="leading-snug font-bold break-words text-brand-800 group-hover:underline">
          {inLocale(locale, item.title, item.title_en)}
        </span>
        {item.description && (
          <span className="line-clamp-4 text-sm text-ink-muted">{item.description}</span>
        )}
        <span className="mt-auto block pt-2 text-xs text-ink-muted">
          {t('board.list.updated', { time: formatWib(item.updated_at, locale) })}
        </span>
      </span>
    </Link>
  )
}
