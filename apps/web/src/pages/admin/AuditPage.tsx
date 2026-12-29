import { isOneOf, type AuditLogEntry, type Locale } from '@dashboard/shared'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  ArchiveRestore,
  Ban,
  CircleCheck,
  CircleX,
  Database,
  Download,
  Eye,
  FileArchive,
  FileUp,
  Globe,
  IdCard,
  KeyRound,
  ListChecks,
  LogIn,
  LogOut,
  Pencil,
  Plus,
  PowerOff,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  ShieldOff,
  Smartphone,
  Trash2,
  Undo2,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import {
  actorOf,
  AUDIT_ACTIONS,
  AUDIT_ENTITIES,
  detailsOf,
  sentenceOf,
  type AuditAction,
  type People,
} from '../../components/admin/audit-text'
import { dayOf } from '../../components/admin/share-form'
import { DateFilter, FilterBar, SelectFilter } from '../../components/ui/Filters'
import { PageHeader } from '../../components/ui/PageHeader'
import { Pagination } from '../../components/ui/Pagination'
import { Section } from '../../components/ui/Section'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { useAdminUsers } from '../../hooks/queries'
import { useLocale } from '../../i18n/use-locale'
import { DISPLAY_TIME_ZONE, formatDateTime } from '../../lib/format'
import { ADMIN_HOME } from '../../lib/home'
import { useDataSource } from '../../services/use-data-source'

const PAGE_SIZE = 25
/** Details shown before "show all". */
const SHORT = 4

const ICON: Record<AuditAction, LucideIcon> = {
  CREATE: Plus,
  UPDATE: Pencil,
  DELETE: Trash2,
  RESTORE: ArchiveRestore,
  PURGE: Trash2,
  PUBLISH: Send,
  REQUEST_PUBLIC: Send,
  REQUEST_CANCEL: Undo2,
  REQUEST_REJECT: CircleX,
  PUBLIC_ON: Globe,
  PUBLIC_OFF: PowerOff,
  REFRESH: RefreshCw,
  SNAPSHOT_APPROVE: CircleCheck,
  SNAPSHOT_REJECT: CircleX,
  VIEW_ROWS: Eye,
  REVEAL_IDENTITY: IdCard,
  REQUEST_ROWS: Send,
  CANCEL_ROWS: Undo2,
  APPROVE_ROWS: CircleCheck,
  RETRY_ROWS: RotateCcw,
  REJECT_ROWS: CircleX,
  EXPORT: FileArchive,
  DOWNLOAD_ROWS: Download,
  IMPORT: FileUp,
  UPDATE_FROM_FILE: FileUp,
  SQL_RUN: Database,
  GRANT: KeyRound,
  REVOKE: Ban,
  STATUS_CHANGE: ListChecks,
  LOGIN: LogIn,
  LOGOUT: LogOut,
  PASSWORD_CHANGE: KeyRound,
  PASSWORD_RESET: KeyRound,
  TWO_FACTOR_ON: ShieldCheck,
  TWO_FACTOR_OFF: ShieldOff,
  TWO_FACTOR_RESET: RotateCcw,
  TWO_FACTOR_BACKUP_CODES: ListChecks,
  TWO_FACTOR_MOVE: Smartphone,
}

const longDay = (iso: string, locale: Locale) =>
  new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'id-ID', {
    dateStyle: 'full',
    timeZone: DISPLAY_TIME_ZONE,
  }).format(new Date(iso))
const clock = (iso: string, locale: Locale) =>
  new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: DISPLAY_TIME_ZONE,
  }).format(new Date(iso))

function Entry({ entry, people }: { entry: AuditLogEntry; people: People }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const [all, setAll] = useState(false)
  const Icon = isOneOf(AUDIT_ACTIONS)(entry.action_code) ? ICON[entry.action_code] : Pencil
  const details = detailsOf(t, entry, locale, people)
  const shown = all ? details : details.slice(0, SHORT)
  return (
    <li className="flex items-start gap-3 py-4 first:pt-0 last:pb-0">
      <span
        aria-hidden="true"
        className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700"
      >
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-sm break-words">
          <strong className="font-semibold">{actorOf(t, entry)}</strong> {sentenceOf(t, entry)}
        </p>
        <p className="text-xs text-ink-muted">
          <time dateTime={entry.created_at} title={formatDateTime(entry.created_at, locale)}>
            {clock(entry.created_at, locale)}
          </time>
          {entry.workspace?.workspace_code && <> · {entry.workspace.workspace_code}</>}
        </p>
        {shown.length > 0 && (
          <dl className="space-y-0.5 text-xs">
            {shown.map((detail) => (
              <div key={detail.label} className="break-words">
                <dt className="inline text-ink-muted">{detail.label}: </dt>
                <dd className="inline">
                  {detail.before !== null && (
                    <>
                      <del className="text-ink-muted">{detail.before}</del>{' '}
                      <span aria-hidden="true">→</span>{' '}
                    </>
                  )}
                  <ins className="font-medium no-underline">{detail.after}</ins>
                </dd>
              </div>
            ))}
          </dl>
        )}
        {details.length > SHORT && !all && (
          <button
            type="button"
            onClick={() => setAll(true)}
            className="inline-flex min-h-9 items-center text-xs font-semibold text-brand-700 hover:underline pointer-coarse:min-h-11"
          >
            {t('admin.audit.more', { count: details.length - SHORT })}
          </button>
        )}
      </div>
    </li>
  )
}

/** "Riwayat Aktivitas": who did what and when, in sentences. */
export function AuditPage() {
  const { t } = useTranslation()
  const locale = useLocale()
  const ds = useDataSource()
  const users = useAdminUsers()
  const [params, setParams] = useSearchParams()
  const pick = (name: string, known: RegExp) => {
    const value = params.get(name) ?? ''
    return known.test(value) ? value : ''
  }
  const type = AUDIT_ENTITIES.find((known) => known === params.get('jenis')) ?? ''
  const action = AUDIT_ACTIONS.find((known) => known === params.get('tindakan')) ?? ''
  const person = pick('orang', /^\d{1,20}$/)
  const from = pick('dari', /^\d{4}-\d{2}-\d{2}$/)
  const to = pick('sampai', /^\d{4}-\d{2}-\d{2}$/)
  const page = Math.max(1, Number(pick('halaman', /^\d{1,6}$/)) || 1)
  const filtered = Boolean(type || action || person || from || to)

  const filter = {
    entity_type: type,
    action,
    actor_id: person,
    from,
    to,
    page,
    page_size: PAGE_SIZE,
  }
  const logs = useQuery({
    queryKey: ['audit-logs', filter],
    queryFn: () => ds.listAuditLogs(filter),
    placeholderData: keepPreviousData,
  })

  /** A different filter starts at the first page again. */
  const set = (key: string, value: string) =>
    setParams(
      (before) => {
        const next = new URLSearchParams(before)
        if (value) next.set(key, value)
        else next.delete(key)
        if (key !== 'halaman') next.delete('halaman')
        return next
      },
      { replace: true },
    )

  const people = new Map((users.data ?? []).map((user) => [user.id, user.display_name]))
  const rows = logs.data?.data ?? []
  const days = [...new Set(rows.map((entry) => dayOf(entry.created_at)))].map((day) =>
    rows.filter((entry) => dayOf(entry.created_at) === day),
  )

  return (
    <>
      <PageHeader
        title={t('nav.audit')}
        subtitle={t('admin.audit.subtitle')}
        crumbs={[{ label: t('nav.adminSection'), to: ADMIN_HOME }, { label: t('nav.audit') }]}
      />
      <FilterBar onReset={filtered ? () => setParams({}, { replace: true }) : undefined}>
        <SelectFilter
          label={t('admin.audit.action.label')}
          value={action}
          onChange={(value) => set('tindakan', value)}
          options={AUDIT_ACTIONS.map((code) => ({
            value: code,
            label: t(`admin.audit.action.${code}`),
          }))}
        />
        <SelectFilter
          label={t('admin.audit.entity.label')}
          value={type}
          onChange={(value) => set('jenis', value)}
          options={AUDIT_ENTITIES.map((code) => ({
            value: code,
            label: t(`admin.audit.entity.${code}`),
          }))}
        />
        <SelectFilter
          label={t('admin.audit.person')}
          value={person}
          onChange={(value) => set('orang', value)}
          options={(users.data ?? []).map((user) => ({ value: user.id, label: user.display_name }))}
        />
        <DateFilter
          label={t('admin.audit.from')}
          value={from}
          max={to}
          onChange={(value) => set('dari', value)}
        />
        <DateFilter
          label={t('admin.audit.to')}
          value={to}
          min={from}
          onChange={(value) => set('sampai', value)}
        />
      </FilterBar>
      {logs.isPending ? (
        <LoadingState rows={8} />
      ) : logs.isError ? (
        <ErrorState error={logs.error} onRetry={() => void logs.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState
          filtered={filtered}
          title={filtered ? undefined : t('admin.audit.emptyTitle')}
          description={t(filtered ? 'admin.audit.none' : 'admin.audit.empty')}
        />
      ) : (
        <div className={logs.isPlaceholderData ? 'opacity-60 transition-opacity' : undefined}>
          <div className="space-y-5">
            {days.map((entries) => (
              <Section key={entries[0]?.id} title={longDay(entries[0]?.created_at ?? '', locale)}>
                <ul className="divide-y divide-line">
                  {entries.map((entry) => (
                    <Entry key={entry.id} entry={entry} people={people} />
                  ))}
                </ul>
              </Section>
            ))}
          </div>
          <Pagination
            page={logs.data.page}
            pageSize={logs.data.page_size}
            total={logs.data.total}
            onPageChange={(next) => {
              set('halaman', next > 1 ? String(next) : '')
              window.scrollTo(0, 0)
            }}
          />
        </div>
      )}
    </>
  )
}
