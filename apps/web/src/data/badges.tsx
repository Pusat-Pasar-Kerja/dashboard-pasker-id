import type {
  Classification,
  DatasetListItem,
  SnapshotStatus,
  SourceKind,
  WorkspaceRole,
} from '@dashboard/shared'
import {
  Archive,
  CircleCheck,
  CircleDashed,
  CircleX,
  Eye,
  FileSpreadsheet,
  Globe,
  Hand,
  Lock,
  LockKeyhole,
  PencilLine,
  RotateCw,
  SquareTerminal,
  Table2,
  UsersRound,
  type LucideIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge, type Tone } from '../components/ui/Badge'

interface Look {
  tone: Tone
  icon: LucideIcon
}

const CLASSIFICATION: Record<Classification, Look> = {
  TERBUKA: { tone: 'success', icon: Globe },
  TERBATAS: { tone: 'info', icon: Lock },
  TERTUTUP: { tone: 'neutral', icon: LockKeyhole },
}

export function ClassificationBadge({ value }: { value: Classification }) {
  const { t } = useTranslation()
  return <Badge {...CLASSIFICATION[value]} label={t(`data.classification.${value}`)} />
}

const SOURCE: Record<SourceKind, LucideIcon> = {
  FILE: FileSpreadsheet,
  TABLE: Table2,
  SQL: SquareTerminal,
}

export function SourceBadge({ value }: { value: SourceKind }) {
  const { t } = useTranslation()
  return <Badge tone="muted" icon={SOURCE[value]} label={t(`data.kind.${value}`)} />
}

export function PeopleBadge() {
  const { t } = useTranslation()
  return <Badge tone="brand" icon={UsersRound} label={t('data.people')} />
}

const SNAPSHOT: Record<SnapshotStatus, Look> = {
  RUNNING: { tone: 'info', icon: RotateCw },
  READY: { tone: 'success', icon: CircleCheck },
  HELD: { tone: 'warning', icon: Hand },
  FAILED: { tone: 'danger', icon: CircleX },
  EXPIRED: { tone: 'muted', icon: Archive },
}

export function SnapshotBadge({ value }: { value: SnapshotStatus }) {
  const { t } = useTranslation()
  return <Badge {...SNAPSHOT[value]} label={t(`data.snapshot.${value}`)} />
}

/** Whether the data can be used, or what stands in the way. */
export function StateBadge({ dataset }: { dataset: DatasetListItem }) {
  const { t } = useTranslation()
  if (dataset.attention) {
    return (
      <Badge {...SNAPSHOT[dataset.attention]} label={t(`data.attention.${dataset.attention}`)} />
    )
  }
  return dataset.row_count === null ? (
    <Badge tone="muted" icon={CircleDashed} label={t('data.attention.NONE_YET')} />
  ) : (
    <Badge {...SNAPSHOT.READY} label={t('data.snapshot.READY')} />
  )
}

/** What somebody may do in a workspace. */
export function RoleBadge({ value }: { value: WorkspaceRole }) {
  const { t } = useTranslation()
  return (
    <Badge
      tone={value === 'EDITOR' ? 'brand' : 'neutral'}
      icon={value === 'EDITOR' ? PencilLine : Eye}
      label={t(`codes.role.${value}`)}
    />
  )
}
