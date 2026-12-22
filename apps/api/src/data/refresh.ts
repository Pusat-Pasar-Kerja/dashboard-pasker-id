import {
  fieldLabel,
  type LostCells,
  type SnapshotDto,
  type SnapshotStatus,
  type UserRef,
} from '@dashboard/shared'
import { createHash } from 'node:crypto'
import { extname } from 'node:path'
import type { Pool } from 'mysql2/promise'
import type { AppConfig } from '../config/env.js'
import {
  execute,
  insertedId,
  iso,
  isoDate,
  parseJson,
  select,
  selectOne,
  withTransaction,
  type Db,
} from '../db/tx.js'
import { applySteps, convert, guessRole, guessType, privacyOf } from '../engine/build.js'
import {
  dayNumber,
  dayText,
  DAY_MS,
  encodeTable,
  makeTable,
  NO_DAY,
  type Column,
  type Table,
} from '../engine/table.js'
import type { PrivateStorage } from '../files/storage.js'
import { writeSystemAudit } from '../lib/audit.js'
import type { SettingsService } from '../settings/service.js'
import { openPassword, passwordBinding } from './connection-password.js'
import { readSource, tableSelect, type SourceAccess } from './mariadb.js'
import { DataProblem, rawKeys, readDataFile, type RawTable } from './raw.js'
import { loadMeta, type DataService, type DatasetMeta } from './service.js'

export interface RefreshOutcome {
  snapshotId: string
  status: SnapshotStatus
  dropped: string[]
}

export interface RefreshOptions {
  trigger: 'SCHEDULE' | 'MANUAL' | 'IMPORT'
  userId: string | null
  asOf?: string | null
  /** Rows that were already read (an upload just checked). */
  raw?: RawTable
}

/** A connection's address and password, or why it cannot be used. */
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '::1'])

export async function sourceAccess(
  db: Db,
  config: AppConfig,
  connectionId: string,
): Promise<SourceAccess> {
  const row = await selectOne<{
    config_json: unknown
    secret_name: string | null
    password_encrypted: string | null
    is_active: number
    connection_kind: string
  }>(
    db,
    `SELECT config_json, secret_name, password_encrypted, is_active, connection_kind
       FROM data_connections WHERE id = ?`,
    [connectionId],
  )
  if (!row || row.connection_kind !== 'MARIADB' || Number(row.is_active) !== 1) {
    throw new DataProblem('SOURCE_OFF')
  }
  const settings = parseJson<SourceAccess['config']>(row.config_json)
  if (!settings) throw new DataProblem('SOURCE_OFF')
  // This website's own database may lend out tables; mariadb.ts checks what the account sees.
  const own = config.db
  const shared =
    !!own &&
    settings.database.toLowerCase() === own.database.toLowerCase() &&
    (settings.host === own.host || (LOOPBACK.has(settings.host) && LOOPBACK.has(own.host))) &&
    settings.port === own.port
  return {
    config: settings,
    password: passwordOf(row, settings, config),
    own: own?.database,
    shared,
  }
}

/**
 * A password typed on the website comes first; otherwise the older way, the name of a SOURCE_
 * setting on the server. Typing one also drops that name (routes/admin.ts).
 */
function passwordOf(
  row: { secret_name: string | null; password_encrypted: string | null },
  settings: SourceAccess['config'],
  config: AppConfig,
): string {
  if (row.password_encrypted !== null) {
    const key = config.connectionKey()
    if (!key) throw new DataProblem('SOURCE_PASSWORD_KEY_MISSING')
    const password = openPassword(row.password_encrypted, key, passwordBinding(settings))
    if (password === null) throw new DataProblem('SOURCE_PASSWORD_UNREADABLE')
    return password
  }
  const password = row.secret_name ? config.sourceSecret(row.secret_name) : null
  if (password === null) throw new DataProblem('SOURCE_SECRET_MISSING', row.secret_name ?? '')
  return password
}

const DATE_NAME = /tanggal|tgl|periode|date|bulan|waktu/
const NOT_AS_OF = /tutup|berakhir|expired|kedaluwarsa|lahir|batas|closing|end/

/** The newest day the figures speak about, read from the data itself. */
export function guessAsOf(table: Table, today: number): string | null {
  let best: { day: number; score: number } | null = null
  for (const [key, column] of table.columns) {
    if (column.kind !== 'date' || NOT_AS_OF.test(key)) continue
    let latest = -Infinity
    let filled = 0
    for (const day of column.days) {
      if (day === NO_DAY) continue
      filled += 1
      if (day > latest) latest = day
    }
    if (latest === -Infinity || latest > today) continue
    const score = filled + (DATE_NAME.test(key) ? table.rows : 0)
    if (!best || score > best.score) best = { day: latest, score }
  }
  return best ? dayText(best.day) : null
}

export class Refresher {
  private readonly running = new Map<string, Promise<RefreshOutcome>>()
  private active = 0
  private readonly waiting: (() => void)[] = []

  constructor(
    private readonly pool: Pool,
    private readonly config: AppConfig,
    private readonly storage: PrivateStorage,
    private readonly data: DataService,
    private readonly settings: SettingsService,
    private readonly logError: (error: unknown) => void,
  ) {}

  isRunning = (datasetId: string) => this.running.has(datasetId)

  /** Everything that is being read right now (shutdown waits for it). */
  idle = () => Promise.allSettled([...this.running.values()]).then(() => undefined)

  /** Start a refresh, or join the one that is already busy with this dataset. */
  async start(datasetId: string, options: RefreshOptions) {
    const busy = this.running.get(datasetId)
    if (busy) return { snapshotId: null, done: busy }
    const inserted = await execute(
      this.pool,
      `INSERT INTO dataset_snapshots (dataset_id, trigger_code, status_code, started_by)
       VALUES (?, ?, 'RUNNING', ?)`,
      [datasetId, options.trigger, options.userId],
    )
    const snapshotId = insertedId(inserted)
    const done = this.turn(() => this.run(datasetId, snapshotId, options))
      .catch(async (error: unknown): Promise<RefreshOutcome> => {
        const problem = error instanceof DataProblem ? error : new DataProblem('INTERNAL')
        if (!(error instanceof DataProblem)) this.logError(error)
        await execute(
          this.pool,
          `UPDATE dataset_snapshots SET status_code = 'FAILED', error_message = ?,
                  finished_at = UTC_TIMESTAMP(3) WHERE id = ?`,
          [problem.message.slice(0, 1000), snapshotId],
        ).catch(this.logError)
        return { snapshotId, status: 'FAILED', dropped: [] }
      })
      .finally(() => {
        this.running.delete(datasetId)
        this.data.invalidate(datasetId)
      })
    this.running.set(datasetId, done)
    return { snapshotId, done }
  }

  /** Two at a time: reading is heavy on the source, building is heavy on this server. */
  private async turn<T>(work: () => Promise<T>): Promise<T> {
    if (this.active >= 2) await new Promise<void>((resolve) => this.waiting.push(resolve))
    this.active += 1
    try {
      return await work()
    } finally {
      this.active -= 1
      this.waiting.shift()?.()
    }
  }

  private async readRaw(meta: DatasetMeta): Promise<RawTable> {
    if (meta.source.kind === 'FILE') {
      const file = await selectOne<{ storage_path: string }>(
        this.pool,
        'SELECT storage_path FROM file_objects WHERE id = ? AND deleted_at IS NULL',
        [meta.source_file_id],
      )
      if (!file) throw new DataProblem('UNREADABLE_FILE')
      const bytes = await this.storage.read(file.storage_path)
      const ext = extname(file.storage_path) === '.xlsx' ? 'xlsx' : 'csv'
      return readDataFile(bytes, ext, meta.source).raw
    }
    const access = await sourceAccess(this.pool, this.config, meta.connection_id)
    return readSource(
      access,
      meta.source.kind === 'SQL'
        ? meta.source.sql
        : tableSelect(meta.source.table, meta.source.columns),
    )
  }

  private async run(
    datasetId: string,
    snapshotId: string,
    options: RefreshOptions,
  ): Promise<RefreshOutcome> {
    const meta = await loadMeta(this.pool, datasetId)
    if (!meta) throw new DataProblem('INTERNAL')
    const raw = options.raw ?? (await this.readRaw(meta))
    if (raw.rows === 0) throw new DataProblem('EMPTY')
    const { table, dropped, added, lost } = shape(meta, raw)
    if (table.rows === 0) throw new DataProblem('EMPTY')

    const file = await encodeTable(table)
    const path = this.storage.snapshotKey(datasetId, snapshotId)
    await this.storage.put(path, file)
    const asOf = options.asOf ?? guessAsOf(table, Math.floor(Date.now() / DAY_MS))
    const before = meta.snapshot?.rows ?? null
    const change = before ? ((table.rows - before) / before) * 100 : null
    const lostBefore = meta.snapshot ? await this.lostCellsOf(meta.snapshot.id) : null
    const held =
      (change !== null && change <= -meta.drop_alert_percent) || newlyLost(lost, lostBefore)
    const status: SnapshotStatus = held ? 'HELD' : 'READY'

    await withTransaction(this.pool, async (conn) => {
      await addFields(conn, datasetId, added, meta.fields.size)
      if (!held) {
        await execute(
          conn,
          'UPDATE dataset_snapshots SET current_dataset_id = NULL WHERE current_dataset_id = ?',
          [datasetId],
        )
      }
      await execute(
        conn,
        `UPDATE dataset_snapshots
            SET status_code = ?, current_dataset_id = ?, data_as_of = ?, file_path = ?,
                file_format = 'DPC1', file_bytes = ?, checksum_sha256 = ?, row_count = ?,
                row_change_percent = ?, lost_cells_json = ?, finished_at = UTC_TIMESTAMP(3)
          WHERE id = ?`,
        [
          status,
          held ? null : datasetId,
          asOf,
          path,
          file.length,
          createHash('sha256').update(file).digest('hex'),
          table.rows,
          change === null ? null : Math.max(-99999, Math.min(99999, change)).toFixed(2),
          JSON.stringify(meta.is_people ? lost.map((l) => ({ ...l, examples: [] })) : lost),
          snapshotId,
        ],
      )
      if (!held) {
        await execute(
          conn,
          "UPDATE datasets SET status_code = 'READY' WHERE id = ? AND status_code = 'DRAFT'",
          [datasetId],
        )
      }
      if (options.trigger === 'SCHEDULE') {
        await writeSystemAudit(conn, {
          workspaceId: meta.workspace_id,
          entityType: 'dataset',
          entityId: datasetId,
          action: 'REFRESH',
          newValues: { rows: table.rows, status },
        })
      }
    })
    if (!held) this.data.store.put(path, table)
    await this.keepNewest(datasetId)
    return { snapshotId, status, dropped }
  }

  /** What the copy in use could not read; null for copies made before this was recorded. */
  private async lostCellsOf(snapshotId: string): Promise<LostCells[] | null> {
    const row = await selectOne<{ lost_cells_json: unknown }>(
      this.pool,
      'SELECT lost_cells_json FROM dataset_snapshots WHERE id = ?',
      [snapshotId],
    )
    return lostCellsFrom(row?.lost_cells_json ?? null)
  }

  /** Use a held or older snapshot from now on. */
  async use(datasetId: string, snapshotId: string, userId: string): Promise<void> {
    await withTransaction(this.pool, async (conn) => {
      await execute(
        conn,
        'UPDATE dataset_snapshots SET current_dataset_id = NULL WHERE current_dataset_id = ?',
        [datasetId],
      )
      await execute(
        conn,
        `UPDATE dataset_snapshots
            SET approved_by = IF(status_code = 'HELD', ?, approved_by), status_code = 'READY',
                current_dataset_id = dataset_id
          WHERE id = ? AND dataset_id = ?`,
        [userId, snapshotId, datasetId],
      )
    })
    this.data.invalidate(datasetId)
  }

  /** Throw away a snapshot that was not accepted. */
  async discard(datasetId: string, snapshotId: string): Promise<void> {
    await this.expire(datasetId, [snapshotId])
  }

  private async keepNewest(datasetId: string): Promise<void> {
    const keep = (await this.settings.get())['retention.snapshot_count']
    const rows = await select<{ id: string }>(
      this.pool,
      `SELECT id FROM dataset_snapshots
        WHERE dataset_id = ? AND status_code = 'READY' AND current_dataset_id IS NULL
        ORDER BY id DESC LIMIT 1000 OFFSET ?`,
      [datasetId, Math.max(0, keep - 1)],
    )
    await this.expire(
      datasetId,
      rows.map((r) => String(r.id)),
    )
  }

  private async expire(datasetId: string, ids: string[]): Promise<void> {
    for (const id of ids) {
      const path = this.storage.snapshotKey(datasetId, id)
      await execute(
        this.pool,
        `UPDATE dataset_snapshots SET status_code = 'EXPIRED', file_path = NULL
          WHERE id = ? AND current_dataset_id IS NULL`,
        [id],
      )
      this.data.store.drop(path)
      await this.storage.remove(path)
    }
  }
}

interface NewField {
  key: string
  label: string
  type: ReturnType<typeof guessType>
}

/** Raw rows as the columns this dataset promised, cleaned and without personal data. */
export function shape(
  meta: Pick<DatasetMeta, 'fields' | 'prep_steps' | 'is_people' | 'people_field_key'>,
  raw: RawTable,
): { table: Table; dropped: string[]; added: NewField[]; lost: LostCells[] } {
  const keys = rawKeys(raw.headings)
  const dropped: string[] = []
  const columns = new Map<string, Column>()
  const labels = new Map<string, string>()
  raw.columns.forEach((column, i) => {
    const key = keys[i] as string
    if (privacyOf(key, column, meta.is_people, raw.origins?.[i]) === 'PERSONAL') {
      dropped.push(raw.headings[i] as string)
      return
    }
    columns.set(key, column)
    labels.set(key, raw.headings[i] as string)
  })
  const own = [...meta.fields.values()].filter((f) => !f.formula_text)
  const missing = own.filter((f) => !columns.has(f.key))
  if (missing.length > 0) {
    throw new DataProblem('MISSING_COLUMNS', missing.map((f) => f.label).join(', '))
  }
  const cleaned = applySteps(makeTable(raw.rows, columns), meta.prep_steps)
  const known = new Map(own.map((f) => [f.key, f]))
  const added: NewField[] = []
  const lost: LostCells[] = []
  const out = new Map<string, Column>()
  for (const [key, column] of cleaned.columns) {
    const field = known.get(key)
    const type = field?.type ?? guessType(column)
    const label = field?.label ?? fieldLabel(labels.get(key) ?? key)
    if (!field) added.push({ key, label, type })
    const converted = convert(column, type)
    if (converted.lost > 0) {
      lost.push({ field_key: key, label, cells: converted.lost, examples: converted.examples })
    }
    out.set(key, converted.column)
  }
  return { table: makeTable(cleaned.rows, out), dropped, added, lost }
}

export function lostCellsFrom(value: unknown): LostCells[] | null {
  const list = parseJson<unknown>(value)
  if (!Array.isArray(list)) return null
  return list.flatMap((item: Partial<LostCells> | null) =>
    item && typeof item.field_key === 'string' && typeof item.cells === 'number'
      ? [
          {
            field_key: item.field_key,
            label: typeof item.label === 'string' ? item.label : item.field_key,
            cells: item.cells,
            examples: Array.isArray(item.examples) ? item.examples.map(String) : [],
          },
        ]
      : [],
  )
}

/**
 * A column that read every cell in the copy in use and now loses some: the new copy waits until
 * somebody looks. Copies from before this was recorded cannot tell, so they hold nothing back.
 */
export function newlyLost(now: LostCells[], before: LostCells[] | null): boolean {
  if (before === null) return false
  const had = new Set(before.filter((l) => l.cells > 0).map((l) => l.field_key))
  return now.some((l) => l.cells > 0 && !had.has(l.field_key))
}

async function addFields(
  db: Db,
  datasetId: string,
  added: NewField[],
  from: number,
): Promise<void> {
  for (const [i, field] of added.entries()) {
    const role = guessRole(field.key, field.type)
    await execute(
      db,
      `INSERT INTO dataset_fields
         (dataset_id, field_key, label, field_role, data_type, default_aggregation, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        datasetId,
        field.key,
        field.label,
        role,
        field.type,
        role === 'MEASURE' ? 'SUM' : 'NONE',
        from + i,
      ],
    )
  }
}

interface SnapshotRow {
  id: string
  trigger_code: SnapshotDto['trigger_code']
  status_code: SnapshotStatus
  current_dataset_id: string | null
  data_as_of: Date | string | null
  row_count: string | null
  row_change_percent: string | null
  lost_cells_json: unknown
  file_bytes: string | null
  error_message: string | null
  started_at: Date
  finished_at: Date | null
  starter_id: string | null
  starter_name: string | null
  approver_id: string | null
  approver_name: string | null
}

const person = (id: string | null, name: string | null): UserRef | null =>
  id ? { id: String(id), display_name: name ?? '' } : null

export async function listSnapshots(db: Db, datasetId: string, limit = 30): Promise<SnapshotDto[]> {
  const rows = await select<SnapshotRow>(
    db,
    `SELECT s.id, s.trigger_code, s.status_code, s.current_dataset_id, s.data_as_of, s.row_count,
            s.row_change_percent, s.lost_cells_json, s.file_bytes, s.error_message,
            s.started_at, s.finished_at,
            a.id AS starter_id, a.display_name AS starter_name,
            b.id AS approver_id, b.display_name AS approver_name
       FROM dataset_snapshots s
       LEFT JOIN users a ON a.id = s.started_by
       LEFT JOIN users b ON b.id = s.approved_by
      WHERE s.dataset_id = ? ORDER BY s.id DESC LIMIT ?`,
    [datasetId, limit],
  )
  return rows.map((row) => ({
    id: String(row.id),
    trigger_code: row.trigger_code,
    status_code: row.status_code,
    is_current: row.current_dataset_id !== null,
    data_as_of: isoDate(row.data_as_of),
    row_count: row.row_count === null ? null : Number(row.row_count),
    row_change_percent: row.row_change_percent === null ? null : Number(row.row_change_percent),
    lost_cells: lostCellsFrom(row.lost_cells_json),
    file_bytes: row.file_bytes === null ? null : Number(row.file_bytes),
    error_message: row.error_message,
    started_by: person(row.starter_id, row.starter_name),
    approved_by: person(row.approver_id, row.approver_name),
    started_at: iso(row.started_at) as string,
    finished_at: iso(row.finished_at),
  }))
}

/** Day number of a YYYY-MM-DD text (tests and seeds). */
export const dayOf = (text: string) =>
  dayNumber(Number(text.slice(0, 4)), Number(text.slice(5, 7)), Number(text.slice(8, 10)))
