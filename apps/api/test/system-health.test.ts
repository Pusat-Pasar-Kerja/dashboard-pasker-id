import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { HEALTH_LIMITS, lateMargin } from '@dashboard/shared'
import { afterAll, describe, expect, it } from 'vitest'
import {
  backupTime,
  datasetProblem,
  diskLine,
  readBackup,
  readDisk,
  type RefreshFacts,
} from '../src/system/health.js'

/** "Kesehatan Sistem": made-up folders in the temporary folder of this computer. */
const ROOT = mkdtempSync(join(tmpdir(), 'kesehatan-uji-'))
afterAll(() => rmSync(ROOT, { recursive: true, force: true }))

let count = 0
/** A fresh backups folder holding the given folders, each with its files. */
function backups(folders: Record<string, Record<string, string>> = {}): string {
  const dir = join(ROOT, `cadangan-${++count}`)
  mkdirSync(dir)
  for (const [name, files] of Object.entries(folders)) {
    mkdirSync(join(dir, name))
    for (const [file, text] of Object.entries(files)) {
      mkdirSync(join(dir, name, file, '..'), { recursive: true })
      writeFileSync(join(dir, name, file), text)
    }
  }
  return dir
}

const HOUR = 3_600_000
/** 23 December 2026, 12.00 WIB. */
const NOON = new Date('2026-12-23T05:00:00Z')

describe('backup names', () => {
  it('reads the time in WIB from the name of a finished backup', () => {
    expect(backupTime('20261223-024500-nightly')?.toISOString()).toBe('2026-12-22T19:45:00.000Z')
    expect(backupTime('20260101-000000-manual')?.toISOString()).toBe('2025-12-31T17:00:00.000Z')
    expect(backupTime('20261223-024500-sebelum_update-v0')).not.toBeNull()
  })

  it('refuses unfinished backups and names that are no backup', () => {
    for (const name of [
      '20261223-024500-nightly.part',
      '20261223-024500',
      '20261223-024500-',
      '20261232-024500-nightly',
      '20260230-024500-nightly',
      '20261223-240000-nightly',
      '20261223-026000-nightly',
      'catatan',
      ' 20261223-024500-nightly',
    ]) {
      expect(backupTime(name), name).toBeNull()
    }
  })
})

describe('the last backup', () => {
  it('names the newest finished backup, its time and size, and leaves the rest alone', async () => {
    const dir = backups({
      '20261221-024500-nightly': { 'db.sql.gz': 'x'.repeat(10) },
      '20261223-024500-nightly': {
        'db.sql.gz': 'x'.repeat(1000),
        'storage.tar.gz': 'y'.repeat(24),
        'lain/catatan.txt': 'z'.repeat(6),
      },
      // Still being written, and newer: it does not count yet.
      '20261223-110000-manual.part': { 'db.sql.gz': 'x' },
      // Not a backup at all.
      lama: { 'db.sql.gz': 'x' },
    })
    writeFileSync(join(dir, '20261223-115900-berkas'), 'bukan folder')
    const line = await readBackup(dir, NOON)
    expect(line).toEqual({
      state: 'OK',
      problem: null,
      name: '20261223-024500-nightly',
      created_at: '2026-12-22T19:45:00.000Z',
      bytes: 1030,
    })
    // Only the folder's own name ever leaves the server: no part of a path.
    expect(JSON.stringify(Object.values(line))).not.toMatch(/[\\/]/)
  })

  it('says PERLU once the newest backup is 2 days old, as ops/dashboard.sh status does', async () => {
    const dir = backups({ '20261221-120000-nightly': { 'db.sql.gz': 'x' } })
    const made = new Date('2026-12-21T05:00:00Z').getTime()
    const at = (hours: number) => new Date(made + hours * HOUR)
    expect((await readBackup(dir, at(47.99))).state).toBe('OK')
    expect(await readBackup(dir, at(HEALTH_LIMITS.backupHours))).toMatchObject({
      state: 'PERLU',
      problem: 'OLD',
      name: '20261221-120000-nightly',
    })
  })

  it('says PERLU when there is no finished backup yet', async () => {
    const dir = backups({ '20261223-024500-nightly.part': { 'db.sql.gz': 'x' } })
    expect(await readBackup(dir, NOON)).toEqual({
      state: 'PERLU',
      problem: 'NONE',
      name: null,
      created_at: null,
      bytes: null,
    })
    expect((await readBackup(backups(), NOON)).problem).toBe('NONE')
  })

  it('tells a missing folder from one it cannot read, and from no setting at all', async () => {
    expect((await readBackup(null, NOON)).problem).toBe('NOT_SET')
    expect((await readBackup(join(ROOT, 'tidak-ada'), NOON)).problem).toBe('MISSING')
    const file = join(ROOT, 'berkas-biasa.txt')
    writeFileSync(file, 'bukan folder')
    expect(await readBackup(file, NOON)).toMatchObject({ state: 'PERLU', problem: 'UNREADABLE' })
  })
})

describe('free disk space', () => {
  it('says PERLU under 5 GB', () => {
    const total = 100 * 1024 ** 3
    expect(diskLine(HEALTH_LIMITS.diskFreeBytes, total)).toEqual({
      state: 'OK',
      problem: null,
      free_bytes: 5 * 1024 ** 3,
      total_bytes: total,
    })
    expect(diskLine(HEALTH_LIMITS.diskFreeBytes - 1, total)).toMatchObject({
      state: 'PERLU',
      problem: 'LOW',
    })
  })

  it('reads the disk of a folder, and says so when it cannot', async () => {
    const line = await readDisk(ROOT)
    expect(line.free_bytes).toBeGreaterThan(0)
    expect(line.total_bytes).toBeGreaterThanOrEqual(line.free_bytes ?? 0)
    expect(await readDisk(join(ROOT, 'tidak-ada'))).toEqual({
      state: 'PERLU',
      problem: 'UNREADABLE',
      free_bytes: null,
      total_bytes: null,
    })
  })
})

describe('late refreshes', () => {
  it('allows half a schedule, at least an hour and at most a day', () => {
    expect([15, 60, 180, 360, 720, 1440, 10080, 43200].map(lateMargin)).toEqual([
      60, 60, 90, 180, 360, 720, 1440, 1440,
    ])
  })

  /** A dataset refreshed every hour, last at 10.00 WIB, with its next run at 11.00 WIB. */
  const hourly: RefreshFacts = {
    source_kind: 'TABLE',
    refresh_interval_minutes: 60,
    next_refresh_at: new Date('2026-12-23T04:00:00Z'),
    created_at: new Date('2026-11-01T00:00:00Z'),
    last_success_at: new Date('2026-12-23T03:00:00Z'),
    last_status: 'READY',
  }
  const after = (facts: RefreshFacts, hours: number) =>
    new Date((facts.last_success_at as Date).getTime() + hours * HOUR)

  it('is late once the schedule and its margin have passed without a success', () => {
    expect(datasetProblem(hourly, after(hourly, 2))).toBeNull()
    expect(datasetProblem(hourly, after(hourly, 2.01))).toBe('LATE')
    const daily = { ...hourly, refresh_interval_minutes: 1440, next_refresh_at: null }
    expect(datasetProblem(daily, after(daily, 36))).toBeNull()
    expect(datasetProblem(daily, after(daily, 36.01))).toBe('LATE')
    const weekly = { ...hourly, refresh_interval_minutes: 10080, next_refresh_at: null }
    expect(datasetProblem(weekly, after(weekly, 8 * 24))).toBeNull()
    expect(datasetProblem(weekly, after(weekly, 8 * 24 + 0.01))).toBe('LATE')
  })

  it('names a failed or held refresh before lateness', () => {
    const late = after(hourly, 5)
    expect(datasetProblem({ ...hourly, last_status: 'FAILED' }, late)).toBe('FAILED')
    expect(datasetProblem({ ...hourly, last_status: 'HELD' }, NOON)).toBe('HELD')
    expect(datasetProblem({ ...hourly, last_status: 'RUNNING' }, late)).toBe('LATE')
    expect(datasetProblem({ ...hourly, last_status: 'RUNNING' }, after(hourly, 1))).toBeNull()
  })

  it('never calls data late without a schedule, or data that comes as a file', () => {
    const years = after(hourly, 24 * 400)
    expect(datasetProblem({ ...hourly, refresh_interval_minutes: null }, years)).toBeNull()
    expect(datasetProblem({ ...hourly, source_kind: 'FILE' }, years)).toBeNull()
    expect(datasetProblem({ ...hourly, source_kind: 'FILE', last_status: 'FAILED' }, years)).toBe(
      'FAILED',
    )
  })

  it('gives a schedule set a moment ago on old data its first run', () => {
    // Refreshed by hand a month ago; a daily run at 05.00 WIB was set at 12.00 WIB today.
    const fresh: RefreshFacts = {
      ...hourly,
      refresh_interval_minutes: 1440,
      last_success_at: new Date('2026-11-23T05:00:00Z'),
      next_refresh_at: new Date('2026-12-23T22:00:00Z'),
    }
    expect(datasetProblem(fresh, NOON)).toBeNull()
    // The run at 05.00 tomorrow never came: late 12 hours later.
    expect(datasetProblem(fresh, new Date('2026-12-24T10:00:00Z'))).toBeNull()
    expect(datasetProblem(fresh, new Date('2026-12-24T10:01:00Z'))).toBe('LATE')
  })

  it('counts from the creation when a scheduled dataset never succeeded', () => {
    const never = { ...hourly, last_success_at: null, last_status: null, next_refresh_at: null }
    const made = never.created_at.getTime()
    expect(datasetProblem(never, new Date(made + 2 * HOUR))).toBeNull()
    expect(datasetProblem(never, new Date(made + 3 * HOUR))).toBe('LATE')
  })
})
