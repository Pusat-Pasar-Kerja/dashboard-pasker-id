import { lstat, readdir, statfs } from 'node:fs/promises'
import { join } from 'node:path'
import {
  HEALTH_LIMITS,
  lateMargin,
  type DatasetHealthDto,
  type DatasetProblem,
  type SnapshotStatus,
  type SourceKind,
  type SystemHealthDto,
} from '@dashboard/shared'
import { iso, select, selectOne, type Db } from '../db/tx.js'
import type { Services } from '../services.js'

/*
 * "Kesehatan Sistem" for administrators. Everything here only reads: no folder, file or row is
 * ever changed. Server folders stay on the server; the page gets a backup's own name only.
 */

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const WIB = 7 * HOUR

type BackupLine = SystemHealthDto['backup']
type DiskLine = SystemHealthDto['disk']
type DatabaseLine = SystemHealthDto['database']
type LastStatus = Exclude<SnapshotStatus, 'EXPIRED'>

/**
 * A finished backup of ops/dashboard.sh: the time it started (WIB), then its label. The script
 * writes into "<name>.part" first and renames the folder once everything is in it.
 */
const BACKUP_NAME = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})-[A-Za-z0-9_-]+$/

/** The moment in a backup's name, or null when the name is not one of a finished backup. */
export function backupTime(name: string): Date | null {
  if (!BACKUP_NAME.test(name)) return null
  const text = name.replace(BACKUP_NAME, '$1-$2-$3T$4:$5:$6')
  const wib = new Date(`${text}Z`)
  // A day or hour that does not exist is no backup: Date would roll it over instead.
  if (Number.isNaN(wib.getTime()) || !wib.toISOString().startsWith(text)) return null
  return new Date(wib.getTime() - WIB)
}

const errorCode = (error: unknown) =>
  error && typeof error === 'object' && 'code' in error ? String(error.code) : ''

/** Bytes of the files in a folder and below it. Links count as links and are never followed. */
async function bytesOf(path: string): Promise<number> {
  const info = await lstat(path)
  if (!info.isDirectory()) return info.size
  let total = 0
  for (const name of await readdir(path)) total += await bytesOf(join(path, name))
  return total
}

/** The newest finished backup in `dir`; PERLU when there is none or it is too old. */
export async function readBackup(dir: string | null, now: Date): Promise<BackupLine> {
  const nothing = { name: null, created_at: null, bytes: null }
  if (!dir) return { state: 'PERLU', problem: 'NOT_SET', ...nothing }
  let names: string[]
  try {
    const entries = await readdir(dir, { withFileTypes: true })
    names = entries.filter((e) => e.isDirectory() && backupTime(e.name)).map((e) => e.name)
  } catch (error) {
    const problem = errorCode(error) === 'ENOENT' ? 'MISSING' : 'UNREADABLE'
    return { state: 'PERLU', problem, ...nothing }
  }
  // The names start with the time, so the last one in order is the newest, as in the script.
  const name = names.sort().at(-1)
  const created = name ? backupTime(name) : null
  if (!name || !created) return { state: 'PERLU', problem: 'NONE', ...nothing }
  const old = now.getTime() - created.getTime() >= HEALTH_LIMITS.backupHours * HOUR
  return {
    state: old ? 'PERLU' : 'OK',
    problem: old ? 'OLD' : null,
    name,
    created_at: created.toISOString(),
    bytes: await bytesOf(join(dir, name)).catch(() => null),
  }
}

/** Free space as `df` counts it: what the account of the application may still fill. */
export function diskLine(free: number, total: number): DiskLine {
  const low = free < HEALTH_LIMITS.diskFreeBytes
  return {
    state: low ? 'PERLU' : 'OK',
    problem: low ? 'LOW' : null,
    free_bytes: free,
    total_bytes: total,
  }
}

/** The disk of the data folder (STORAGE_DIR), where data copies and uploads grow. */
export async function readDisk(dir: string): Promise<DiskLine> {
  try {
    const info = await statfs(dir)
    return diskLine(info.bavail * info.bsize, info.blocks * info.bsize)
  } catch {
    return { state: 'PERLU', problem: 'UNREADABLE', free_bytes: null, total_bytes: null }
  }
}

/** Tables of this application's own database only; views take no room of their own. */
const DATABASE_BYTES = `
  SELECT COALESCE(SUM(data_length + index_length), 0) AS bytes
    FROM information_schema.tables
   WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'`

export async function readDatabase(
  db: Db,
  logError: (error: unknown) => void,
): Promise<DatabaseLine> {
  try {
    const row = await selectOne<{ bytes: string | number | null }>(db, DATABASE_BYTES)
    return { state: 'OK', problem: null, bytes: Number(row?.bytes ?? 0) }
  } catch (error) {
    logError(error)
    return { state: 'PERLU', problem: 'UNREADABLE', bytes: null }
  }
}

/** What decides whether a dataset needs a look. */
export interface RefreshFacts {
  source_kind: SourceKind
  refresh_interval_minutes: number | null
  next_refresh_at: Date | null
  created_at: Date
  last_success_at: Date | null
  last_status: LastStatus | null
}

/**
 * Late: a scheduled refresh has not succeeded for longer than its schedule plus the margin of
 * lateMargin(). Counted from the newest success, or from the run before the planned one when
 * that is later, so a schedule set a moment ago on old data gets its first run first. A
 * dataset back from the trash has no planned run at all, and turns late from its last success.
 */
export function isLate(facts: RefreshFacts, now: Date): boolean {
  const minutes = facts.refresh_interval_minutes
  if (minutes === null || facts.source_kind === 'FILE') return false
  const step = minutes * MINUTE
  const since = Math.max(
    (facts.last_success_at ?? facts.created_at).getTime(),
    facts.next_refresh_at ? facts.next_refresh_at.getTime() - step : 0,
  )
  return now.getTime() - since > step + lateMargin(minutes) * MINUTE
}

/** Why a dataset needs a look, the weightiest reason first; null when it is fine. */
export function datasetProblem(facts: RefreshFacts, now: Date): DatasetProblem | null {
  if (facts.last_status === 'FAILED' || facts.last_status === 'HELD') return facts.last_status
  return isLate(facts, now) ? 'LATE' : null
}

interface DatasetRow {
  id: string | number
  name: string
  name_en: string | null
  source_kind: SourceKind
  refresh_interval_minutes: number | string | null
  next_refresh_at: Date | null
  created_at: Date
  workspace_code: string
  workspace_name: string
  workspace_name_en: string | null
  last_success_at: Date | null
  /** The newest refresh that was not thrown away, as in the list of datasets. */
  last_id: string | number | null
}

interface LastRow {
  id: string | number
  status_code: LastStatus
  started_at: Date
  finished_at: Date | null
  error_message: string | null
}

/** Datasets outside the trash in active workspaces: the ones the scheduled refreshes serve. */
const DATASETS = `
  SELECT d.id, d.name, d.name_en, d.source_kind, d.refresh_interval_minutes, d.next_refresh_at,
         d.created_at, w.workspace_code, w.name AS workspace_name, w.name_en AS workspace_name_en,
         (SELECT MAX(s.finished_at) FROM dataset_snapshots s
           WHERE s.dataset_id = d.id AND s.status_code = 'READY') AS last_success_at,
         (SELECT l.id FROM dataset_snapshots l
           WHERE l.dataset_id = d.id AND l.status_code <> 'EXPIRED'
           ORDER BY l.id DESC LIMIT 1) AS last_id
    FROM datasets d
    JOIN workspaces w ON w.id = d.workspace_id AND w.is_archived = 0
   WHERE d.deleted_at IS NULL
   ORDER BY w.name, d.name, d.id`

const WEIGHT: Record<DatasetProblem, number> = { FAILED: 0, HELD: 1, LATE: 2 }

export async function readDatasets(db: Db, now: Date): Promise<SystemHealthDto['datasets']> {
  const rows = await select<DatasetRow>(db, DATASETS)
  // A second look by primary key, so no snapshot table is scanned once per dataset.
  const ids = rows.flatMap((row) => (row.last_id === null ? [] : [String(row.last_id)]))
  const lasts = ids.length
    ? await select<LastRow>(
        db,
        `SELECT id, status_code, started_at, finished_at, error_message
           FROM dataset_snapshots WHERE id IN (?)`,
        [ids],
      )
    : []
  const lastOf = new Map(lasts.map((last) => [String(last.id), last]))
  const items = rows.map((row): DatasetHealthDto => {
    const minutes =
      row.refresh_interval_minutes === null ? null : Number(row.refresh_interval_minutes)
    const last = row.last_id === null ? undefined : lastOf.get(String(row.last_id))
    const problem = datasetProblem(
      { ...row, refresh_interval_minutes: minutes, last_status: last?.status_code ?? null },
      now,
    )
    return {
      id: String(row.id),
      name: row.name,
      name_en: row.name_en,
      workspace: {
        code: row.workspace_code,
        name: row.workspace_name,
        name_en: row.workspace_name_en,
      },
      source_kind: row.source_kind,
      refresh_interval_minutes: minutes,
      last_success_at: iso(row.last_success_at),
      last_result: last
        ? {
            status: last.status_code,
            at: iso(last.finished_at ?? last.started_at) as string,
            error_message: last.error_message,
          }
        : null,
      state: problem ? 'PERLU' : 'OK',
      problem,
    }
  })
  // A stable sort: the order of workspace and name stays within each group.
  const weight = (item: DatasetHealthDto) => (item.problem ? WEIGHT[item.problem] : 3)
  items.sort((a, b) => weight(a) - weight(b))
  return { state: items.some((item) => item.problem) ? 'PERLU' : 'OK', items }
}

/** All five lines at once; the version is the one of the running API. */
export async function systemHealth(
  services: Services,
  version: string,
  now = new Date(),
): Promise<SystemHealthDto> {
  const { config, pool, logError } = services
  const [backup, disk, database, datasets] = await Promise.all([
    readBackup(config.backupDir, now),
    readDisk(config.storageDir),
    readDatabase(pool, logError),
    readDatasets(pool, now),
  ])
  const known = version !== '' && version !== 'unknown'
  return {
    checked_at: now.toISOString(),
    version: { state: known ? 'OK' : 'PERLU', problem: known ? null : 'UNKNOWN', value: version },
    backup,
    disk,
    database,
    datasets,
  }
}
