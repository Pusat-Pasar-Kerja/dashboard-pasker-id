import { formatWib, type RowRequestDto, type RowRequestStatus } from '@dashboard/shared'
import {
  Archive,
  Ban,
  BadgeCheck,
  CircleX,
  FileDown,
  Hourglass,
  IdCard,
  LoaderCircle,
  ShieldCheck,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge, type Tone } from '../../components/ui/Badge'
import { DescriptionList } from '../../components/ui/Section'
import { useLocale } from '../../i18n/use-locale'
import { serverText } from '../../lib/api-errors'
import { formatBytes, formatNumber } from '../../lib/format'

/** Colour is never the only sign: every state has its own icon and words. */
const STATUS_LOOK: Record<RowRequestStatus, { tone: Tone; icon: LucideIcon }> = {
  WAITING: { tone: 'warning', icon: Hourglass },
  REJECTED: { tone: 'danger', icon: CircleX },
  CANCELLED: { tone: 'muted', icon: Ban },
  BUILDING: { tone: 'info', icon: LoaderCircle },
  READY: { tone: 'success', icon: BadgeCheck },
  FAILED: { tone: 'danger', icon: TriangleAlert },
  EXPIRED: { tone: 'neutral', icon: Archive },
}

/**
 * One request for a file of detail rows: what was asked, why, and where it stands. The
 * administrators' list and "Pengajuan Saya" add their own sentence and buttons.
 */
export function RowRequestCard({
  request,
  showRequester,
  sentence,
  actions,
  children,
}: {
  request: RowRequestDto
  /** The administrators' list names who asked; a person's own list does not. */
  showRequester: boolean
  /** Where the request stands, in a sentence for this reader. */
  sentence: string
  actions?: ReactNode
  /** Dialogs that belong to the buttons. */
  children?: ReactNode
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const look = STATUS_LOOK[request.status]
  const done = request.status === 'READY' || request.status === 'EXPIRED'
  const items = [
    ...(showRequester
      ? [
          {
            label: t('data.rowRequest.fact.requester'),
            value: `${request.requester.display_name} (${request.requester.email})`,
          },
        ]
      : []),
    { label: t('data.rowRequest.fact.asked'), value: formatWib(request.created_at, locale) },
    {
      label: t('data.rowRequest.fact.rows'),
      value: t('data.rows', { count: request.rows, rows: formatNumber(request.rows, locale) }),
    },
    {
      label: t('data.rowRequest.fact.filters'),
      value: request.filters_text ?? t('data.rowRequest.allRows'),
      wide: true,
    },
    ...(request.origin
      ? [{ label: t('data.rowRequest.fact.origin'), value: request.origin, wide: true }]
      : []),
    { label: t('data.rowRequest.fact.purpose'), value: request.purpose, wide: true },
    ...(request.decided_at
      ? [
          {
            label: t('data.rowRequest.fact.decided'),
            value: t('data.rowRequest.decidedBy', {
              name: request.decided_by?.display_name ?? t('admin.deletedAccount'),
              date: formatWib(request.decided_at, locale),
            }),
          },
        ]
      : []),
    ...(request.note
      ? [{ label: t('data.rowRequest.fact.note'), value: request.note, wide: true }]
      : []),
    ...(request.failure
      ? [
          {
            label: t('data.rowRequest.fact.failure'),
            value: serverText(t, request.failure) ?? t('errors.INTERNAL_ERROR'),
            wide: true,
          },
        ]
      : []),
    ...(request.file_bytes !== null
      ? [{ label: t('data.rowRequest.fact.size'), value: formatBytes(request.file_bytes, locale) }]
      : []),
    // While the file is there, the sentence above already gives the day it goes.
    ...(request.status === 'EXPIRED' && request.expires_at
      ? [{ label: t('data.rowRequest.fact.expires'), value: formatWib(request.expires_at, locale) }]
      : []),
    ...(done
      ? [
          {
            label: t('data.rowRequest.fact.downloads'),
            value: t('data.rowRequest.times', { count: request.downloads }),
          },
        ]
      : []),
  ]
  return (
    <li className="space-y-4 rounded-2xl border border-line bg-surface p-4 shadow-xs sm:p-5">
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700"
        >
          <FileDown className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold break-words">{request.dataset.name}</h2>
          <p className="text-sm break-words text-ink-muted">{request.workspace.name}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Badge
          tone={look.tone}
          icon={look.icon}
          label={t(`data.rowRequest.status.${request.status}`)}
        />
        {request.dataset.is_people && (
          <Badge
            tone={request.level === 'FULL' ? 'brand' : 'info'}
            icon={request.level === 'FULL' ? IdCard : ShieldCheck}
            label={t(`data.row.level.${request.level}`)}
          />
        )}
        {request.real_identity && (
          <Badge tone="warning" icon={IdCard} label={t('data.rowRequest.realIdentity')} />
        )}
      </div>
      <p className="text-sm">{sentence}</p>
      <DescriptionList items={items} />
      {actions && <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">{actions}</div>}
      {children}
    </li>
  )
}
