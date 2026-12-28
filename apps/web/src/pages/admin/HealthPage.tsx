import {
  formatWib,
  type DatasetHealthDto,
  type HealthState,
  type Locale,
  type SystemHealthDto,
} from '@dashboard/shared'
import { useQuery } from '@tanstack/react-query'
import type { TFunction } from 'i18next'
import {
  CircleCheck,
  Database,
  DatabaseBackup,
  HardDrive,
  PackageCheck,
  RotateCw,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge, type Tone } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { PageHeader } from '../../components/ui/PageHeader'
import { ResponsiveTable } from '../../components/ui/ResponsiveTable'
import { Section } from '../../components/ui/Section'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { SnapshotBadge } from '../../data/badges'
import { isRefreshChoice } from '../../data/schedule'
import { inLocale, useLocale } from '../../i18n/use-locale'
import { serverText } from '../../lib/api-errors'
import { formatBytes, formatNumber } from '../../lib/format'
import { ADMIN_HOME, spacePath } from '../../lib/home'
import { useDataSource } from '../../services/use-data-source'

type VersionLine = Omit<SystemHealthDto['version'], 'problem'> & {
  problem: SystemHealthDto['version']['problem'] | 'MISMATCH'
}

/**
 * The version line as this page sees it. The screens come from the browser's copy and the
 * figures from the server, so a page loaded before an update, or a server left running the
 * old version after one, shows here as PERLU.
 */
function seenVersion(line: SystemHealthDto['version'], screens: string): VersionLine {
  if (line.problem || line.value === screens) return line
  return { state: 'PERLU', problem: 'MISMATCH', value: line.value }
}

/** The five lines of the page, in the order they stand on it. */
const LINES = ['version', 'backup', 'disk', 'database', 'datasets'] as const

const LOOK: Record<HealthState, { tone: Tone; icon: LucideIcon }> = {
  OK: { tone: 'success', icon: CircleCheck },
  PERLU: { tone: 'warning', icon: TriangleAlert },
}

/** The words, not only the colour: OK or PERLU. */
function HealthBadge({ state }: { state: HealthState }) {
  const { t } = useTranslation()
  return <Badge {...LOOK[state]} label={t(`admin.health.state.${state}`)} />
}

const GB = 1024 ** 3

/**
 * GB with one decimal from 1 GB up, smaller sizes in MB. `down` never rounds up, so 4,99 GB
 * free does not read as 5 GB next to PERLU.
 */
function sizeText(bytes: number, locale: Locale, down = false): string {
  if (bytes < GB) return formatBytes(bytes, locale)
  const tenths = (bytes / GB) * 10
  return `${formatNumber((down ? Math.floor(tenths) : Math.round(tenths)) / 10, locale)} GB`
}

/** The commands the server team runs from the folder of the application. */
const COMMAND = {
  status: 'bash ops/dashboard.sh status',
  restart: 'bash ops/dashboard.sh restart',
  backup: 'bash ops/dashboard.sh backup',
  logs: 'bash ops/dashboard.sh logs',
} as const

/** "Kesehatan Sistem": what an administrator looks at first, each line OK or PERLU. */
export function HealthPage() {
  const { t } = useTranslation()
  const locale = useLocale()
  const ds = useDataSource()
  const health = useQuery({ queryKey: ['system-health'], queryFn: () => ds.getSystemHealth() })
  const again = () => void health.refetch()
  return (
    <>
      <PageHeader
        title={t('nav.health')}
        subtitle={t('admin.health.subtitle')}
        crumbs={[{ label: t('nav.adminSection'), to: ADMIN_HOME }, { label: t('nav.health') }]}
        actions={
          <>
            <p aria-live="polite" className="text-sm text-ink-muted">
              {health.data &&
                t('admin.health.checkedAt', { time: formatWib(health.data.checked_at, locale) })}
            </p>
            <Button variant="secondary" icon={RotateCw} loading={health.isFetching} onClick={again}>
              {t('admin.health.check')}
            </Button>
          </>
        }
      />
      {health.isPending ? (
        <LoadingState />
      ) : health.isError ? (
        <Section>
          <ErrorState error={health.error} onRetry={again} />
        </Section>
      ) : (
        <Report health={health.data} />
      )}
    </>
  )
}

function Report({ health }: { health: SystemHealthDto }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const version = seenVersion(health.version, __APP_VERSION__)
  const lines = { ...health, version }
  const needs = LINES.filter((line) => lines[line].state === 'PERLU')
  const { backup, disk, database } = health
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface p-4 shadow-xs sm:p-5">
        <HealthBadge state={needs.length > 0 ? 'PERLU' : 'OK'} />
        <p className="min-w-0 flex-1 text-sm font-medium">
          {needs.length === 0
            ? t('admin.health.allOk')
            : t('admin.health.needs', {
                count: needs.length,
                names: needs.map((line) => t(`admin.health.${line}.title`)).join(', '),
              })}
        </p>
      </div>

      <ul aria-label={t('admin.health.results')} className="grid gap-4 md:grid-cols-2">
        <Card
          icon={PackageCheck}
          title={t('admin.health.version.title')}
          state={version.state}
          value={version.problem === 'UNKNOWN' ? t('admin.health.version.unknown') : version.value}
          detail={t('admin.health.version.note')}
          rule={t('admin.health.version.rule')}
          advice={
            version.problem &&
            t(`admin.health.version.problem.${version.problem}`, {
              screens: __APP_VERSION__,
              server: version.value,
            })
          }
          command={version.problem && COMMAND.status}
        />
        <Card
          icon={DatabaseBackup}
          title={t('admin.health.backup.title')}
          state={backup.state}
          value={
            backup.created_at
              ? formatWib(backup.created_at, locale)
              : backup.problem && backup.problem !== 'OLD'
                ? t(`admin.health.backup.value.${backup.problem}`)
                : null
          }
          detail={
            backup.name && (
              <>
                <span className="font-mono break-all">{backup.name}</span>
                {backup.bytes !== null && ` · ${sizeText(backup.bytes, locale)}`}
              </>
            )
          }
          rule={t('admin.health.backup.rule')}
          advice={backup.problem && t(`admin.health.backup.problem.${backup.problem}`)}
          command={
            backup.problem === 'NOT_SET'
              ? COMMAND.restart
              : backup.problem && backup.problem !== 'UNREADABLE'
                ? COMMAND.backup
                : null
          }
        />
        <Card
          icon={HardDrive}
          title={t('admin.health.disk.title')}
          state={disk.state}
          value={
            disk.free_bytes === null
              ? t('admin.health.disk.unknown')
              : sizeText(disk.free_bytes, locale, true)
          }
          detail={
            disk.total_bytes !== null &&
            t('admin.health.disk.of', { total: sizeText(disk.total_bytes, locale) })
          }
          rule={t('admin.health.disk.rule')}
          advice={disk.problem && t(`admin.health.disk.problem.${disk.problem}`)}
        />
        <Card
          icon={Database}
          title={t('admin.health.database.title')}
          state={database.state}
          value={
            database.bytes === null
              ? t('admin.health.database.unknown')
              : sizeText(database.bytes, locale)
          }
          detail={t('admin.health.database.note')}
          rule={t('admin.health.database.rule')}
          advice={database.problem && t(`admin.health.database.problem.${database.problem}`)}
          command={database.problem && COMMAND.logs}
        />
      </ul>

      <Datasets datasets={health.datasets} />
    </div>
  )
}

function Card({
  icon: Icon,
  title,
  state,
  value,
  detail,
  rule,
  advice,
  command,
}: {
  icon: LucideIcon
  title: string
  state: HealthState
  value: ReactNode
  detail?: ReactNode
  rule: string
  /** What to do, only while the line says PERLU. */
  advice: string | null
  command?: string | null
}) {
  const { t } = useTranslation()
  return (
    <li className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-4 shadow-xs sm:p-5">
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700"
        >
          <Icon className="size-5" />
        </span>
        <h2 className="min-w-0 flex-1 text-base font-semibold break-words">{title}</h2>
        <HealthBadge state={state} />
      </div>
      <div className="space-y-1">
        <p className="text-xl font-bold break-words text-ink tabular-nums">{value}</p>
        {detail && <p className="text-sm break-words text-ink-muted">{detail}</p>}
      </div>
      {advice && (
        <div className="space-y-2 rounded-lg border border-warning/25 bg-warning-soft p-3 text-sm text-ink">
          <p>{advice}</p>
          {command && (
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>{t('admin.health.command')}</span>
              <code className="rounded bg-surface px-1.5 py-0.5 font-mono text-xs break-all">
                {command}
              </code>
            </p>
          )}
        </div>
      )}
      <p className="mt-auto text-xs text-ink-muted">{rule}</p>
    </li>
  )
}

/** "Setiap Hari", also for a schedule that is not among the choices. */
function scheduleText(t: TFunction, item: DatasetHealthDto): string {
  const minutes = item.refresh_interval_minutes
  if (item.source_kind === 'FILE') return t('data.schedule.byFile')
  if (minutes === null) return t('data.schedule.never')
  return isRefreshChoice(minutes)
    ? t(`data.schedule.every.${minutes}`)
    : t('data.schedule.everyMinutes', { count: minutes })
}

/** Why a dataset says PERLU, in a sentence; null when it is fine. */
function reasonText(t: TFunction, item: DatasetHealthDto): string | null {
  if (!item.problem) return null
  if (item.problem === 'FAILED') {
    return serverText(t, item.last_result?.error_message) ?? t('errors.INTERNAL_ERROR')
  }
  return t(`admin.health.datasets.problem.${item.problem}`)
}

function Datasets({ datasets }: { datasets: SystemHealthDto['datasets'] }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const success = (item: DatasetHealthDto) =>
    item.last_success_at
      ? formatWib(item.last_success_at, locale)
      : t('admin.health.datasets.never')
  const state = (item: DatasetHealthDto) => {
    const reason = reasonText(t, item)
    return (
      <span className="flex flex-col items-start gap-1">
        <HealthBadge state={item.state} />
        {reason && <span className="text-xs break-words text-ink">{reason}</span>}
      </span>
    )
  }
  return (
    <Section
      title={t('admin.health.datasets.title')}
      description={t('admin.health.datasets.intro')}
      action={<HealthBadge state={datasets.state} />}
    >
      {datasets.items.length === 0 ? (
        <EmptyState
          title={t('admin.health.datasets.emptyTitle')}
          description={t('admin.health.datasets.empty')}
        />
      ) : (
        <ResponsiveTable
          caption={t('admin.health.datasets.caption')}
          rows={datasets.items}
          rowKey={(item) => item.id}
          rowLink={(item) => spacePath(item.workspace.code, `data/${item.id}`)}
          primary={(item) => ({
            code: inLocale(locale, item.workspace.name, item.workspace.name_en),
            title: inLocale(locale, item.name, item.name_en),
          })}
          cardFields={(item) => {
            const reason = reasonText(t, item)
            return (
              <>
                <HealthBadge state={item.state} />
                {item.last_result && <SnapshotBadge value={item.last_result.status} />}
                {reason && <span className="w-full text-xs text-ink">{reason}</span>}
                <span className="w-full text-xs text-ink-muted">
                  {t('admin.health.datasets.lastSuccess')}: {success(item)}
                </span>
                <span className="w-full text-xs text-ink-muted">
                  {t('admin.health.datasets.schedule')}: {scheduleText(t, item)}
                </span>
              </>
            )
          }}
          columns={[
            {
              key: 'name',
              header: t('fields.name'),
              className: 'w-[22%] break-words',
              render: (item) => inLocale(locale, item.name, item.name_en),
            },
            { key: 'state', header: t('fields.status'), className: 'w-[24%]', render: state },
            {
              key: 'workspace',
              header: t('admin.health.datasets.workspace'),
              hideBelow: 'lg',
              className: 'break-words',
              render: (item) => inLocale(locale, item.workspace.name, item.workspace.name_en),
            },
            {
              key: 'success',
              header: t('admin.health.datasets.lastSuccess'),
              className: 'whitespace-nowrap tabular-nums',
              render: success,
            },
            {
              key: 'schedule',
              header: t('admin.health.datasets.schedule'),
              hideBelow: 'xl',
              render: (item) => scheduleText(t, item),
            },
            {
              key: 'result',
              header: t('admin.health.datasets.lastResult'),
              render: (item) =>
                item.last_result ? (
                  <span className="flex flex-col items-start gap-1">
                    <SnapshotBadge value={item.last_result.status} />
                    <span className="text-xs whitespace-nowrap text-ink-muted tabular-nums">
                      {formatWib(item.last_result.at, locale)}
                    </span>
                  </span>
                ) : (
                  t('admin.health.datasets.never')
                ),
            },
          ]}
        />
      )}
    </Section>
  )
}
