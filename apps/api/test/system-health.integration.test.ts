import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { execute, insertedId } from '../src/db/tx.js'
import { addMember, Client, createHarness, createWorkspace, signedIn } from './support/harness.js'

/** "Kesehatan Sistem" over HTTP: who may look, and what it answers. Made-up data. */
const h = await createHarness()
const folder = mkdtempSync(join(tmpdir(), 'cadangan-uji-'))
afterAll(async () => {
  rmSync(folder, { recursive: true, force: true })
  await h.services.refresher.idle()
  await h.pool.end()
})

let admin: Client
let editor: Client
let failing = ''
let fine = ''
let archived = ''

/** A dataset read from a table, straight into the database: the page only reads. */
async function dataset(workspaceId: string, name: string, minutes: number | null) {
  const connection = await execute(
    h.pool,
    "INSERT INTO data_connections (workspace_id, name, connection_kind) VALUES (?, ?, 'MARIADB')",
    [workspaceId, `Koneksi ${name}`],
  )
  const made = await execute(
    h.pool,
    `INSERT INTO datasets (workspace_id, connection_id, name, source_kind, source_json,
                           source_label, refresh_interval_minutes, next_refresh_at)
     VALUES (?, ?, ?, 'TABLE', '{"table":"uji_lowongan"}', 'Data Uji', ?,
             IF(? IS NULL, NULL, UTC_TIMESTAMP(3) + INTERVAL 1 HOUR))`,
    [workspaceId, insertedId(connection), name, minutes, minutes],
  )
  return insertedId(made)
}

async function snapshot(datasetId: string, status: string, error: string | null = null) {
  await execute(
    h.pool,
    `INSERT INTO dataset_snapshots (dataset_id, trigger_code, status_code, error_message,
                                    started_at, finished_at)
     VALUES (?, 'SCHEDULE', ?, ?, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))`,
    [datasetId, status, error],
  )
}

beforeAll(async () => {
  const workspace = await createWorkspace(h.pool)
  const old = await createWorkspace(h.pool)
  await execute(h.pool, 'UPDATE workspaces SET is_archived = 1 WHERE id = ?', [old.id])
  admin = (await signedIn(h, { siteAdmin: true })).client
  const member = await signedIn(h)
  editor = member.client
  await addMember(h.pool, workspace.id, member.user.id, 'EDITOR')

  fine = await dataset(workspace.id, 'Lowongan Harian', 1440)
  await snapshot(fine, 'READY')
  failing = await dataset(workspace.id, 'Angkatan Kerja', 60)
  await snapshot(failing, 'READY')
  await snapshot(failing, 'FAILED', 'SOURCE_OFF')
  archived = await dataset(old.id, 'Data Lama', 60)
  await snapshot(archived, 'FAILED', 'SOURCE_OFF')

  // A finished backup, and a newer one that is still being written.
  mkdirSync(join(folder, '20261223-024500-nightly'))
  writeFileSync(join(folder, '20261223-024500-nightly', 'db.sql.gz'), 'x'.repeat(2048))
  mkdirSync(join(folder, '20261223-090000-manual.part'))
  h.config.backupDir = folder
})

describe('GET /admin/system-health', () => {
  it('is for administrators only', async () => {
    expect((await editor.get('/admin/system-health')).status).toBe(403)
    const outsider = await signedIn(h)
    expect((await outsider.client.get('/admin/system-health')).status).toBe(403)
    // Without signing in at all.
    expect((await new Client(h).get('/admin/system-health')).status).toBe(401)
  })

  it('answers the five lines, without a single server folder', async () => {
    const res = await admin.get('/admin/system-health')
    expect(res.status).toBe(200)
    const body = res.json
    expect(Date.parse(body.checked_at)).not.toBeNaN()
    expect(body.version).toMatchObject({ state: 'OK', problem: null })
    expect(body.version.value).toMatch(/^\d+\.\d+\.\d+/)
    expect(body.backup).toMatchObject({
      name: '20261223-024500-nightly',
      created_at: '2026-12-22T19:45:00.000Z',
      bytes: 2048,
    })
    expect(['OK', 'PERLU']).toContain(body.disk.state)
    expect(body.disk.free_bytes).toBeGreaterThan(0)
    expect(body.database).toMatchObject({ state: 'OK', problem: null })
    expect(body.database.bytes).toBeGreaterThan(0)

    // Paths as they would stand inside JSON, backslashes of Windows included.
    const text = JSON.stringify(body)
    for (const path of [folder, h.config.storageDir]) {
      expect(text).not.toContain(JSON.stringify(path).slice(1, -1))
    }
  })

  it('puts the datasets that need a look first, and leaves archived workspaces out', async () => {
    const { datasets } = (await admin.get('/admin/system-health')).json
    expect(datasets.state).toBe('PERLU')
    const ids = datasets.items.map((item: { id: string }) => item.id)
    expect(ids).toContain(fine)
    expect(ids).not.toContain(archived)
    const first = datasets.items.findIndex((item: { state: string }) => item.state === 'OK')
    expect(ids.indexOf(failing)).toBeLessThan(first === -1 ? ids.length : first)
    expect(datasets.items.find((item: { id: string }) => item.id === failing)).toMatchObject({
      state: 'PERLU',
      problem: 'FAILED',
      refresh_interval_minutes: 60,
      last_result: { status: 'FAILED', error_message: 'SOURCE_OFF' },
    })
    expect(datasets.items.find((item: { id: string }) => item.id === fine)).toMatchObject({
      state: 'OK',
      problem: null,
      refresh_interval_minutes: 1440,
      last_result: { status: 'READY', error_message: null },
      workspace: { name: expect.stringMatching(/^Ruang /) },
    })
  })

  it('says PERLU in words when the backups folder is missing', async () => {
    h.config.backupDir = join(folder, 'tidak-ada')
    try {
      const { backup } = (await admin.get('/admin/system-health')).json
      expect(backup).toEqual({
        state: 'PERLU',
        problem: 'MISSING',
        name: null,
        created_at: null,
        bytes: null,
      })
    } finally {
      h.config.backupDir = folder
    }
  })
})
