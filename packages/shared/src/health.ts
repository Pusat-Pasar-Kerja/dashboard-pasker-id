import type { IdString } from './api.js'
import type { SnapshotStatus, SourceKind } from './enums.js'

/**
 * "Kesehatan Sistem": five things an administrator looks at first. Each says OK or PERLU, the
 * words `bash ops/dashboard.sh status` prints on the server. The page only reads.
 */
export const HEALTH_STATES = ['OK', 'PERLU'] as const
export type HealthState = (typeof HEALTH_STATES)[number]

/** When a line turns PERLU. The backup rule is the one of report_backup in ops/dashboard.sh. */
export const HEALTH_LIMITS = {
  /** The newest complete backup may be at most this old. */
  backupHours: 48,
  /** Free space on the disk that holds the data folder (STORAGE_DIR). */
  diskFreeBytes: 5 * 1024 ** 3,
} as const

/** Why a line says PERLU; the screens translate the code. */
export const VERSION_PROBLEMS = ['UNKNOWN'] as const
export type VersionProblem = (typeof VERSION_PROBLEMS)[number]
export const BACKUP_PROBLEMS = ['NOT_SET', 'MISSING', 'UNREADABLE', 'NONE', 'OLD'] as const
export type BackupProblem = (typeof BACKUP_PROBLEMS)[number]
export const DISK_PROBLEMS = ['UNREADABLE', 'LOW'] as const
export type DiskProblem = (typeof DISK_PROBLEMS)[number]
export const DATABASE_PROBLEMS = ['UNREADABLE'] as const
export type DatabaseProblem = (typeof DATABASE_PROBLEMS)[number]
/** In this order of weight: a failed or held refresh says more than lateness alone. */
export const DATASET_PROBLEMS = ['FAILED', 'HELD', 'LATE'] as const
export type DatasetProblem = (typeof DATASET_PROBLEMS)[number]

const HOUR = 60
const DAY = 24 * HOUR

/**
 * Minutes a scheduled dataset may run past its schedule before it counts as late: half the
 * schedule, at least an hour (a refresh may wait behind two others and read for a while), at
 * most a day. Every hour: late after 2 hours; every day: after 36 hours; every week: 8 days.
 */
export const lateMargin = (minutes: number): number => Math.min(Math.max(minutes / 2, HOUR), DAY)

export interface HealthLine<P extends string> {
  state: HealthState
  /** Why it says PERLU; null when it says OK. */
  problem: P | null
}

/** A refresh as its last attempt ended, or is still going. */
export interface RefreshResult {
  status: Exclude<SnapshotStatus, 'EXPIRED'>
  /** When it ended, or started while it still runs. */
  at: string
  error_message: string | null
}

export interface DatasetHealthDto extends HealthLine<DatasetProblem> {
  id: IdString
  name: string
  name_en: string | null
  workspace: { code: string; name: string; name_en: string | null }
  source_kind: SourceKind
  /** null = refreshed with the button, or by sending a new file. */
  refresh_interval_minutes: number | null
  last_success_at: string | null
  /** The newest refresh that was not thrown away; null before the first one. */
  last_result: RefreshResult | null
}

export interface SystemHealthDto {
  /** When the server looked. */
  checked_at: string
  version: HealthLine<VersionProblem> & { value: string }
  backup: HealthLine<BackupProblem> & {
    /** The folder's own name ("20261223-024500-nightly"), never where it is. */
    name: string | null
    /** Read from the name, which carries the time in WIB. */
    created_at: string | null
    bytes: number | null
  }
  disk: HealthLine<DiskProblem> & { free_bytes: number | null; total_bytes: number | null }
  /** Data and indexes of this application's own database, nothing else on the server. */
  database: HealthLine<DatabaseProblem> & { bytes: number | null }
  /** Every dataset outside the trash and archived workspaces, the ones that say PERLU first. */
  datasets: { state: HealthState; items: DatasetHealthDto[] }
}
