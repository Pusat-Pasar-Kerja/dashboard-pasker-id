import { buildXlsx } from '@dashboard/shared'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { execute, select, selectOne } from '../src/db/tx.js'
import {
  addMember,
  createHarness,
  createWorkspace,
  signedIn,
  unique,
  type Client,
} from './support/harness.js'
import { LENT_ACCOUNT, LOOSE_ACCOUNT, TEST_COPY, TEST_SOURCE } from './support/global-setup.js'

/** Figures go in as a file or from a database table, and come out as answers. Made-up data. */
const h = await createHarness()
afterAll(async () => {
  await h.services.refresher.idle()
  await h.pool.end()
})

let admin: Client
let editor: Client
let viewer: Client
let outsider: Client
let viewerId = ''
let ws = ''

beforeAll(async () => {
  const workspace = await createWorkspace(h.pool)
  ws = `/workspaces/${workspace.code}`
  admin = (await signedIn(h, { siteAdmin: true })).client
  const a = await signedIn(h)
  const b = await signedIn(h)
  editor = a.client
  viewer = b.client
  viewerId = b.user.id
  outsider = (await signedIn(h)).client
  await addMember(h.pool, workspace.id, a.user.id, 'EDITOR')
  await addMember(h.pool, workspace.id, b.user.id, 'VIEWER')
})

const CSV = [
  'Provinsi;Bulan;Jumlah Lowongan;Rata-rata Upah',
  'Jawa Barat;2026-01-01;1.200;4,5',
  'Jawa Barat;2026-02-01;1.500;4,6',
  'Bali;2026-01-01;300;3,9',
  'Bali;2026-02-01;;4,0',
  'Papua;2026-02-01;0;3,5',
].join('\n')

async function datasetFrom(
  client: Client,
  csv: string,
  extra: Record<string, unknown> = {},
  file = 'lowongan.csv',
) {
  const up = await client.upload(`${ws}/uploads`, { name: file, data: csv })
  expect(up.status, JSON.stringify(up.json)).toBe(201)
  const made = await client.post(`${ws}/datasets`, {
    name: unique('Data '),
    source_label: 'Data Uji',
    source: { kind: 'FILE' },
    upload_id: up.json.upload_id,
    is_people: false,
    ...extra,
  })
  expect(made.status, JSON.stringify(made.json)).toBe(201)
  const detail = await client.get(`${ws}/datasets/${made.json.dataset_id}`)
  expect(detail.status, JSON.stringify(detail.json)).toBe(200)
  const field = (key: string): string => {
    const found = detail.json.fields.find((f: { field_key: string }) => f.field_key === key)
    expect(found, `${key} in ${JSON.stringify(detail.json.fields)}`).toBeTruthy()
    return found.id
  }
  return { id: made.json.dataset_id as string, made: made.json, detail: detail.json, field, up }
}

/** The name under which the harness hands over the password of the test accounts. */
const SOURCE_KEY = 'SOURCE_TEST_PASSWORD'

describe('files', () => {
  it('reads an Indonesian CSV, guesses its types and answers questions', async () => {
    const data = await datasetFrom(editor, CSV)
    expect(data.up.json.row_count).toBe(5)
    expect(data.up.json.columns.map((c: { type: string }) => c.type)).toEqual([
      'TEXT',
      'DATE',
      'INTEGER',
      'DECIMAL',
    ])
    expect(data.detail).toMatchObject({
      status_code: 'READY',
      row_count: 5,
      classification_code: 'TERBATAS',
      source_file_name: 'lowongan.csv',
    })
    const answer = await editor.post(`${ws}/query`, {
      dataset_id: data.id,
      query: {
        dims: [{ field: data.field('provinsi') }],
        measures: [{ field: data.field('jumlah_lowongan'), agg: 'SUM' }],
        sort: { by: 'VALUE', dir: 'DESC' },
      },
    })
    expect(answer.status, JSON.stringify(answer.json)).toBe(200)
    expect(
      answer.json.result.rows.map((r: { d: string[]; m: number[] }) => [r.d[0], r.m[0]]),
    ).toEqual([
      ['Jawa Barat', 2700],
      ['Bali', 300],
      ['Papua', 0],
    ])
    expect(answer.json.result.totals).toEqual([3000])
    const monthly = await editor.post(`${ws}/query`, {
      dataset_id: data.id,
      query: {
        dims: [{ field: data.field('bulan'), grain: 'MONTH' }],
        measures: [{ field: data.field('rata_rata_upah'), agg: 'AVG' }],
      },
    })
    expect(monthly.json.result.rows[0].d).toEqual(['2026-01'])
    expect(monthly.json.result.rows[0].m[0]).toBeCloseTo(4.2)
  })

  it('reads a sheet of an Excel workbook', async () => {
    const book = buildXlsx([
      { name: 'Petunjuk', header: ['Baca dulu'], rows: [] },
      {
        name: 'Data',
        header: ['Jabatan', 'Jumlah'],
        rows: [
          ['Operator', 12],
          ['Analis', 7],
        ],
      },
    ])
    const up = await editor.upload(`${ws}/uploads`, { name: 'jabatan.xlsx', data: book })
    expect(up.status, JSON.stringify(up.json)).toBe(201)
    expect(up.json.sheets.map((s: { name: string }) => s.name)).toEqual(['Petunjuk', 'Data'])
    const second = await editor.post(`${ws}/uploads/${up.json.upload_id}/preview`, {
      sheet: 'Data',
    })
    expect(second.json.columns.map((c: { key: string }) => c.key)).toEqual(['jabatan', 'jumlah'])
    const made = await editor.post(`${ws}/datasets`, {
      name: 'Jabatan',
      source_label: 'Data Uji',
      source: { kind: 'FILE', sheet: 'Data' },
      upload_id: up.json.upload_id,
      is_people: false,
    })
    expect(made.json.snapshot.row_count).toBe(2)
  })

  it('stores the data of a report, not its total or its signature', async () => {
    const report = (bali: number) =>
      [
        'Provinsi,Bulan,Lowongan,Pelamar',
        'Aceh,2026-01-01,10,5',
        `Bali,2026-01-01,${bali},8`,
        'Riau,2026-01-01,30,9',
        `JUMLAH,,${40 + bali},22`,
        ',,,',
        ',,"Jakarta, 5 Januari 2026",',
        ',,NIP 400101010101010001,',
      ].join('\n')
    const data = await datasetFrom(editor, report(20))
    expect(data.up.json).toMatchObject({
      row_count: 3,
      skipped: { rows: 3, labels: ['JUMLAH', 'Jakarta, 5 Januari 2026'] },
      summaries: { rows: 0, labels: [] },
    })
    expect(data.detail.row_count).toBe(3)
    // The next file is read the same way.
    const next = await editor.upload(`${ws}/uploads`, { name: 'baru.csv', data: report(50) })
    const refreshed = await editor.post(`${ws}/datasets/${data.id}/file`, {
      upload_id: next.json.upload_id,
      source: { kind: 'FILE' },
    })
    expect(refreshed.json.snapshot.row_count).toBe(3)
    const answer = await editor.post(`${ws}/query`, {
      dataset_id: data.id,
      query: { measures: [{ field: data.field('lowongan'), agg: 'SUM' }] },
    })
    expect(answer.json.result.totals).toEqual([90])
  })

  it('keeps the data in use when a new file loses cells of a column, and says which', async () => {
    const data = await datasetFrom(editor, CSV)
    expect(data.detail.latest?.lost_cells ?? []).toEqual([])
    const next = await editor.upload(`${ws}/uploads`, {
      name: 'baru.csv',
      data: CSV.replace('Bali;2026-01-01;300;3,9', 'Bali;2026-01-01;10-20;3,9'),
    })
    const refreshed = await editor.post(`${ws}/datasets/${data.id}/file`, {
      upload_id: next.json.upload_id,
      source: { kind: 'FILE' },
    })
    expect(refreshed.json.snapshot).toMatchObject({
      status_code: 'HELD',
      is_current: false,
      lost_cells: [
        { field_key: 'jumlah_lowongan', label: 'Jumlah Lowongan', cells: 1, examples: ['10-20'] },
      ],
    })
    const answer = await editor.post(`${ws}/query`, {
      dataset_id: data.id,
      query: { measures: [{ field: data.field('jumlah_lowongan'), agg: 'SUM' }] },
    })
    expect(answer.json.result.totals).toEqual([3000])
  })

  it('refuses something that is not a table, and does not keep it', async () => {
    const exe = await editor.upload(`${ws}/uploads`, { name: 'x.exe', data: 'MZ' })
    expect(exe.status).toBe(415)
    const fake = await editor.upload(`${ws}/uploads`, { name: 'x.xlsx', data: 'bukan excel' })
    expect(fake.status).toBeGreaterThanOrEqual(415)
    const empty = await editor.upload(`${ws}/uploads`, { name: 'x.csv', data: '' })
    expect(empty.status).toBe(422)
  })

  it('never stores columns that hold personal data', async () => {
    const data = await datasetFrom(
      editor,
      [
        'Nama,NIK,Email,Provinsi,Usia',
        'Contoh Satu,4001010101010001,satu@contoh.test,Bali,20',
        'Contoh Dua,4001010101010002,dua@contoh.test,Bali,21',
      ].join('\n'),
      { is_people: true },
    )
    expect(data.up.json.looks_like_people).toBe(true)
    expect([...data.up.json.personal].sort()).toEqual(['Email', 'NIK', 'Nama'])
    const keys = data.detail.fields.map((f: { field_key: string }) => f.field_key)
    expect(keys.sort()).toEqual(['provinsi', 'usia'])
    const path = await selectOne<{ file_path: string }>(
      h.pool,
      'SELECT file_path FROM dataset_snapshots WHERE current_dataset_id = ?',
      [data.id],
    )
    const stored = await h.services.storage.read(path!.file_path)
    expect(stored.includes('Contoh Satu')).toBe(false)
    expect(stored.includes('4001010101010001')).toBe(false)
  })
})

describe('people', () => {
  /** 12 in Bali, 4 in Papua: the smaller group must not be readable. */
  const people = [
    'provinsi,kelamin',
    ...Array.from({ length: 12 }, (_, i) => `Bali,${i % 2 ? 'L' : 'P'}`),
    ...Array.from({ length: 4 }, () => 'Papua,P'),
  ].join('\n')

  it('hides small groups, and the next one when only one would be hidden', async () => {
    const data = await datasetFrom(editor, people, { is_people: true })
    expect(data.detail.min_cell_size).toBe(10)
    const answer = await editor.post(`${ws}/query`, {
      dataset_id: data.id,
      query: { dims: [{ field: data.field('provinsi') }], measures: [{ field: null }] },
    })
    // Papua alone would be the total minus Bali.
    expect(answer.json.result).toMatchObject({ rows: [], masked: 2, totals: [16] })
    const alone = await editor.post(`${ws}/query`, {
      dataset_id: data.id,
      query: {
        measures: [{ field: null }],
        filters: [{ field: data.field('provinsi'), op: 'IN', values: ['Papua'] }],
      },
    })
    expect(alone.json.result).toMatchObject({ rows: [], masked: 0, totals: [null] })
  })

  it('shows exact figures only once an administrator switches them on, and writes it down', async () => {
    const data = await datasetFrom(editor, people, { is_people: true })
    expect(data.detail.exact_people).toBe(false)
    const byProvince = {
      dataset_id: data.id,
      query: { dims: [{ field: data.field('provinsi') }], measures: [{ field: null }] },
    }
    // Lowering the protection of people is an administrator's call.
    const refused = await editor.patch(`${ws}/datasets/${data.id}`, { exact_people: true })
    expect(refused.status).toBe(403)
    expect(refused.json.error.details[0].field).toBe('exact_people')
    const on = await admin.patch(`${ws}/datasets/${data.id}`, { exact_people: true })
    expect(on.status, JSON.stringify(on.json)).toBe(200)
    expect(on.json.dataset.exact_people).toBe(true)
    const exact = await editor.post(`${ws}/query`, byProvince)
    expect(exact.json.result).toMatchObject({
      rows: [
        { d: ['Bali'], m: [12] },
        { d: ['Papua'], m: [4] },
      ],
      masked: 0,
      totals: [16],
    })
    // Nothing is hidden, so the figures say nothing about hiding.
    expect(exact.json.result.stamp.people).toBeNull()
    const logged = await selectOne<{ new_values: string }>(
      h.pool,
      `SELECT CAST(new_values_json AS CHAR) AS new_values FROM audit_logs
        WHERE entity_type = 'dataset' AND entity_id = ? AND action_code = 'UPDATE'
        ORDER BY id DESC LIMIT 1`,
      [data.id],
    )
    expect(JSON.parse(logged?.new_values ?? '{}')).toMatchObject({ exact_people: true })
    // Anybody may put the protection back.
    const off = await editor.patch(`${ws}/datasets/${data.id}`, { exact_people: false })
    expect(off.status, JSON.stringify(off.json)).toBe(200)
    const hidden = await editor.post(`${ws}/query`, byProvince)
    expect(hidden.json.result).toMatchObject({ rows: [], masked: 2 })
    // Data that is no longer about people forgets the switch, so it never comes back by itself.
    await admin.patch(`${ws}/datasets/${data.id}`, { exact_people: true })
    const plain = await admin.patch(`${ws}/datasets/${data.id}`, { is_people: false })
    expect(plain.status, JSON.stringify(plain.json)).toBe(200)
    expect(plain.json.dataset.exact_people).toBe(false)
  })

  it('lists the groups behind a top chart only where no group is hidden', async () => {
    const counts: [string, number][] = [
      ['Jawa', 40],
      ['Sumatra', 15],
      ['Bali', 12],
      ['Papua', 4],
      ['Aceh', 3],
    ]
    const crowd = [
      'provinsi',
      ...counts.flatMap(([name, n]) => Array.from({ length: n }, () => name)),
    ].join('\n')
    const data = await datasetFrom(editor, crowd, { is_people: true })
    const ask = {
      dataset_id: data.id,
      query: {
        dims: [{ field: data.field('provinsi') }],
        measures: [{ field: null }],
        sort: { by: 'VALUE', dir: 'DESC' },
        limit: { count: 1 },
      },
    }
    // Papua and Aceh are too small. A whole list beside the chart would be one more view of the
    // same groups to put side by side, so there is none while small groups are hidden.
    const hidden = await editor.post(`${ws}/query/list`, ask)
    expect(hidden.status, JSON.stringify(hidden.json)).toBe(404)
    expect((await editor.post(`${ws}/query/list`, { ...ask, search: 'papua' })).status).toBe(404)
    expect((await viewer.post(`${ws}/query/list`, ask)).status).toBe(403)

    expect((await admin.patch(`${ws}/datasets/${data.id}`, { exact_people: true })).status).toBe(
      200,
    )
    const exact = await editor.post(`${ws}/query/list`, ask)
    expect(exact.status, JSON.stringify(exact.json)).toBe(200)
    expect(exact.json.rows.map((r: { d: string[]; m: number[] }) => [r.d[0], r.m[0]])).toEqual(
      counts,
    )
    expect(exact.json).toMatchObject({ masked: 0, members: 5, total: 5 })
    const search = await editor.post(`${ws}/query/list`, { ...ask, search: 'papua' })
    expect(search.json).toMatchObject({ rows: [{ r: 4, d: ['Papua'], m: [4] }], total: 1 })
    // Putting the protection back takes the list away again.
    await editor.patch(`${ws}/datasets/${data.id}`, { exact_people: false })
    expect((await editor.post(`${ws}/query/list`, ask)).status).toBe(404)
  })

  it('never shows the figure of one person, however somebody asks for it', async () => {
    const wages = [
      'provinsi,upah',
      ...Array.from({ length: 12 }, (_, i) => `Bali,${5_000_000 + i}`),
    ].join('\n')
    const data = await datasetFrom(editor, wages, { is_people: true })
    const save = (agg: string) =>
      editor.post(`${ws}/worksheets`, {
        title: 'Upah',
        dataset_id: data.id,
        chart_type: 'KPI',
        query: { measures: [{ field: data.field('upah'), agg }] },
      })
    const refused = await save('MAX')
    expect(refused.status).toBe(422)
    expect(refused.json.error.details[0].message).toBe('ONE_PERSON')
    expect((await save('AVG')).status).toBe(201)
    const fields = data.detail.fields.map(
      ({ used_by: _used, ...field }: Record<string, unknown>) => field,
    )
    const patch = (next: unknown[]) => editor.patch(`${ws}/datasets/${data.id}`, { fields: next })
    const byDefault = await patch(
      fields.map((f: { field_key: string }) =>
        f.field_key === 'upah' ? { ...f, default_aggregation: 'MAX' } : f,
      ),
    )
    expect(byDefault.status, JSON.stringify(byDefault.json)).toBe(422)
    const formula = await patch([
      ...fields,
      {
        field_key: 'tertinggi',
        label: 'Tertinggi',
        field_role: 'MEASURE',
        data_type: 'DECIMAL',
        formula: 'MAX([upah])',
      },
    ])
    expect(formula.status).toBe(422)
    expect(JSON.stringify(formula.json.error.details)).toContain('ONE_PERSON')
  })

  it('opens detail rows only with a written permission, masked, and writes it down', async () => {
    const data = await datasetFrom(editor, people, { is_people: true })
    const closed = await editor.post(`${ws}/datasets/${data.id}/rows`, {})
    expect(closed.status).toBe(403)
    // Lowering protection, opening to the public and granting are for administrators.
    expect(
      (await editor.patch(`${ws}/datasets/${data.id}`, { classification_code: 'TERBUKA' })).status,
    ).toBe(403)
    expect((await editor.patch(`${ws}/datasets/${data.id}`, { is_people: false })).status).toBe(403)
    const few = await admin.patch(`${ws}/datasets/${data.id}`, { min_cell_size: 3 })
    expect(few.json.error.details[0].message).toBe('PEOPLE_MINIMUM')
    const on = await admin.patch(`${ws}/datasets/${data.id}`, {
      row_access_code: 'GRANTED',
      mask_order: ['kelamin', 'provinsi'],
    })
    expect(on.status, JSON.stringify(on.json)).toBe(200)
    const tomorrow = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10)
    const grant = await admin.post(`${ws}/datasets/${data.id}/grants`, {
      user_id: viewerId,
      purpose: 'Bahan rapat pimpinan pekan ini',
      expires_at: tomorrow,
    })
    expect(grant.status, JSON.stringify(grant.json)).toBe(201)
    const rows = await viewer.post(`${ws}/datasets/${data.id}/rows`, {})
    expect(rows.status, JSON.stringify(rows.json)).toBe(200)
    expect(rows.json.masked).toBe(true)
    // Four people from Papua can never be told apart from the rest.
    expect(JSON.stringify(rows.json.rows)).not.toContain('Papua')
    const logged = await select(
      h.pool,
      `SELECT id FROM audit_logs WHERE entity_type = 'dataset' AND entity_id = ?
         AND action_code IN ('VIEW_ROWS', 'GRANT')`,
      [data.id],
    )
    expect(logged).toHaveLength(2)
    // Every further page and every search is written down as well, in words.
    await viewer.post(`${ws}/datasets/${data.id}/rows`, {
      page: 2,
      filters: [{ field: data.field('provinsi'), op: 'IN', values: ['Bali'] }],
    })
    const last = await selectOne<{ new_values_json: string }>(
      h.pool,
      `SELECT new_values_json FROM audit_logs
        WHERE entity_type = 'dataset' AND entity_id = ? ORDER BY id DESC LIMIT 1`,
      [data.id],
    )
    expect(JSON.stringify(last?.new_values_json)).toContain('= Bali')
    expect(JSON.stringify(last?.new_values_json)).toMatch(/page[^0-9]+2/)
    // A column that is not shown cannot be searched either.
    const fields = data.detail.fields.map(
      ({ used_by: _used, ...field }: Record<string, unknown>) => ({
        ...field,
        is_hidden: field.field_key === 'kelamin',
      }),
    )
    expect((await editor.patch(`${ws}/datasets/${data.id}`, { fields })).status).toBe(200)
    const sly = await viewer.post(`${ws}/datasets/${data.id}/rows`, {
      filters: [{ field: data.field('kelamin'), op: 'IN', values: ['P'] }],
    })
    expect(sly.status).toBe(422)

    const off = await admin.delete(`${ws}/datasets/${data.id}/grants/${grant.json[0].id}`)
    expect(off.status).toBe(200)
    expect((await viewer.post(`${ws}/datasets/${data.id}/rows`, {})).status).toBe(403)
  })
})

describe('a source database', () => {
  let connection = ''
  beforeAll(async () => {
    const made = await admin.post('/admin/connections', {
      name: 'Sumber Uji',
      secret_name: SOURCE_KEY,
      config: {
        host: h.config.db!.host,
        port: h.config.db!.port,
        database: TEST_SOURCE,
        user: h.config.db!.user,
      },
    })
    expect(made.status, JSON.stringify(made.json)).toBe(201)
    expect(made.json.secret_ready).toBe(true)
    connection = made.json.id
    await execute(h.pool, `DELETE FROM ${TEST_SOURCE}.uji_lowongan`)
    for (let i = 0; i < 40; i += 1) {
      await execute(
        h.pool,
        `INSERT INTO ${TEST_SOURCE}.uji_lowongan (provinsi, status, jumlah, tanggal, email_kontak)
         VALUES (?, ?, ?, ?, ?)`,
        [
          i % 3 ? 'JAWA BARAT' : ' Bali ',
          i % 2 ? 'Dibuka' : 'Ditutup',
          i,
          `2026-0${(i % 6) + 1}-15`,
          `kontak${i}@contoh.test`,
        ],
      )
    }
  })

  it('is checked, described and copied, with clean-up steps', async () => {
    const check = await admin.post(`/admin/connections/${connection}/check`)
    expect(check.json.last_check_status, check.json.last_check_message).toBe('OK')
    const choices = await editor.get(`${ws}/connections`)
    // Other test files add connections of their own to the same test database.
    expect(choices.json.find((c: { id: string }) => c.id === connection)).toEqual(
      expect.objectContaining({ name: 'Sumber Uji', allow_sql: false }),
    )
    const tables = await editor.get(`${ws}/connections/${connection}/tables`)
    expect(tables.status, JSON.stringify(tables.json)).toBe(200)
    expect(tables.json.map((t: { name: string }) => t.name)).toContain('uji_lowongan')

    const made = await editor.post(`${ws}/datasets`, {
      name: 'Lowongan Uji',
      source_label: 'Data Uji',
      connection_id: connection,
      source: { kind: 'TABLE', table: 'uji_lowongan' },
      is_people: false,
    })
    expect(made.status, JSON.stringify(made.json)).toBe(201)
    expect(made.json.snapshot).toMatchObject({ status_code: 'READY', row_count: 40 })
    expect(made.json.dropped).toEqual(['email_kontak'])
    const id = made.json.dataset_id

    const clean = await editor.patch(`${ws}/datasets/${id}`, {
      prep_steps: [
        { step: 'TRIM', field: 'provinsi' },
        { step: 'CASE', field: 'provinsi', to: 'TITLE' },
      ],
    })
    expect(clean.status, JSON.stringify(clean.json)).toBe(200)
    const provinsi = clean.json.dataset.fields.find(
      (f: { field_key: string }) => f.field_key === 'provinsi',
    ).id
    const answer = await editor.post(`${ws}/query`, {
      dataset_id: id,
      query: { dims: [{ field: provinsi }], measures: [{ field: null }] },
    })
    expect(answer.json.result.rows.map((r: { d: string[] }) => r.d[0])).toEqual([
      'Bali',
      'Jawa Barat',
    ])

    // Half of the rows gone: the old copy stays until somebody has looked.
    await execute(h.pool, `DELETE FROM ${TEST_SOURCE}.uji_lowongan WHERE jumlah >= 20`)
    const held = await editor.post(`${ws}/datasets/${id}/refresh`)
    expect(held.json.snapshot).toMatchObject({ status_code: 'HELD', is_current: false })
    const still = await editor.get(`${ws}/datasets/${id}`)
    expect(still.json).toMatchObject({ row_count: 40, attention: 'HELD' })
    const summary = await admin.get('/admin/summary')
    expect(summary.json.held_snapshots).toBeGreaterThanOrEqual(1)
    const used = await editor.post(`${ws}/datasets/${id}/snapshots/${held.json.snapshot.id}/use`)
    expect(used.status, JSON.stringify(used.json)).toBe(200)
    expect((await editor.get(`${ws}/datasets/${id}`)).json).toMatchObject({
      row_count: 20,
      attention: null,
    })
  })

  it('answers the SQL Lab with one SELECT, without personal values', async () => {
    const run = (client: Client, sql: string) =>
      client.post(`${ws}/sql/run`, { connection_id: connection, sql })
    expect((await run(editor, 'SELECT 1 AS satu')).status).toBe(403)
    const ok = await run(admin, 'SELECT provinsi, email_kontak, jumlah FROM uji_lowongan LIMIT 3')
    expect(ok.status, JSON.stringify(ok.json)).toBe(200)
    expect(ok.json.columns[1]).toMatchObject({ name: 'email_kontak', hidden: true })
    expect(ok.json.rows.every((row: unknown[]) => row[1] === null)).toBe(true)
    // Another name does not make it less personal.
    const renamed = await run(admin, 'SELECT email_kontak AS a, jumlah AS b FROM uji_lowongan')
    expect(renamed.json.columns.map((col: { hidden?: boolean }) => col.hidden ?? false)).toEqual([
      true,
      false,
    ])
    for (const bad of [
      'DELETE FROM uji_lowongan',
      'SELECT 1; SELECT 2',
      "SELECT * FROM uji_lowongan INTO OUTFILE '/tmp/x'",
      'SELECT SLEEP(5)',
    ]) {
      const res = await run(admin, bad)
      expect(res.status, bad).toBe(422)
    }
    const codes = await select<{ status_code: string; n: number }>(
      h.pool,
      `SELECT status_code, COUNT(*) AS n FROM query_runs WHERE connection_id = ?
        GROUP BY status_code ORDER BY status_code`,
      [connection],
    )
    expect(codes.map((r) => [r.status_code, Number(r.n)])).toEqual([
      ['OK', 2],
      ['REJECTED', 4],
    ])
  })

  it('leaves identity numbers behind, also when they are stored as numbers', async () => {
    for (let i = 0; i < 12; i += 1) {
      await execute(
        h.pool,
        `INSERT INTO ${TEST_SOURCE}.uji_pelamar (kode, provinsi) VALUES (?, ?)`,
        [4001010101010001 + i, 'Bali'],
      )
    }
    const made = await editor.post(`${ws}/datasets`, {
      name: 'Pelamar Uji',
      source_label: 'Data Uji',
      connection_id: connection,
      source: { kind: 'TABLE', table: 'uji_pelamar' },
      is_people: true,
    })
    expect(made.status, JSON.stringify(made.json)).toBe(201)
    expect(made.json.dropped).toEqual(['kode'])
  })

  it('lets an editor change everything but the SQL, unless the connection allows it', async () => {
    const made = await admin.post(`${ws}/datasets`, {
      name: 'Lewat SQL',
      source_label: 'Data Uji',
      connection_id: connection,
      source: { kind: 'SQL', sql: 'SELECT provinsi, jumlah FROM uji_lowongan' },
      is_people: false,
    })
    expect(made.status, JSON.stringify(made.json)).toBe(201)
    const path = `${ws}/datasets/${made.json.dataset_id}`
    const change = (client: Client, sql: string, name = 'Lewat SQL') =>
      client.patch(path, { name, source: { kind: 'SQL', sql } })
    const same = await change(editor, 'SELECT provinsi, jumlah FROM uji_lowongan', 'Nama Baru')
    expect(same.status, JSON.stringify(same.json)).toBe(200)
    expect((await change(editor, 'SELECT provinsi, 1 AS jumlah FROM uji_lowongan')).status).toBe(
      403,
    )
    expect((await change(admin, 'SELECT provinsi, 1 AS jumlah FROM uji_lowongan')).status).toBe(200)
  })

  it('is never the database of this website itself', async () => {
    const own = h.config.db!.database
    const asked = await admin.post(`${ws}/sql/run`, {
      connection_id: connection,
      sql: `SELECT email FROM \`${own}\`.users`,
    })
    expect(asked.status).toBe(422)
    expect(asked.json.error.details[0].message).toBe('OWN_DATABASE')
    // Whatever name or address it goes by: its tables give it away.
    const copy = await admin.post('/admin/connections', {
      name: 'Salinan',
      secret_name: SOURCE_KEY,
      config: {
        host: h.config.db!.host,
        port: h.config.db!.port,
        database: TEST_COPY,
        user: h.config.db!.user,
      },
    })
    const check = await admin.post(`/admin/connections/${copy.json.id}/check`)
    expect(check.json.last_check_status).not.toBe('OK')
    expect((await editor.get(`${ws}/connections/${copy.json.id}/tables`)).status).not.toBe(200)
    await admin.delete(`/admin/connections/${copy.json.id}`)
  })

  it('lends out tables of this website itself only to an account that sees nothing else', async () => {
    const { host, port, database, user } = h.config.db!
    const connect = async (account: string) => {
      const made = await admin.post('/admin/connections', {
        name: `Website Sendiri ${account}`,
        secret_name: SOURCE_KEY,
        config: { host, port, database, user: account },
      })
      expect(made.status, JSON.stringify(made.json)).toBe(201)
      const id: string = made.json.id
      return { id, check: (await admin.post(`/admin/connections/${id}/check`)).json }
    }
    const lent = await connect(LENT_ACCOUNT)
    expect(lent.check.last_check_status, lent.check.last_check_message).toBe('OK')
    const tables = await editor.get(`${ws}/connections/${lent.id}/tables`)
    expect(tables.json.map((t: { name: string }) => t.name)).toEqual(['sumber_uji'])
    const made = await editor.post(`${ws}/datasets`, {
      name: 'Satu Database',
      source_label: 'Data Uji',
      connection_id: lent.id,
      source: { kind: 'TABLE', table: 'sumber_uji' },
      is_people: false,
    })
    expect(made.status, JSON.stringify(made.json)).toBe(201)
    expect(made.json.snapshot).toMatchObject({ status_code: 'READY' })
    // One table more is already too much, and so is the account of the website.
    for (const account of [LOOSE_ACCOUNT, user]) {
      const wrong = await connect(account)
      expect(wrong.check.last_check_message).toBe('SOURCE_OWN')
      expect((await editor.get(`${ws}/connections/${wrong.id}/tables`)).status).toBe(422)
      await admin.delete(`/admin/connections/${wrong.id}`)
    }
  })

  it('never shows or accepts a password, and cannot point at another secret', async () => {
    const list = await admin.get('/admin/connections')
    expect(JSON.stringify(list.json)).not.toContain(process.env.DB_PASSWORD)
    const other = await admin.patch(`/admin/connections/${connection}`, {
      secret_name: 'DB_PASSWORD',
    })
    expect(other.status).toBe(422)
    expect((await editor.get('/admin/connections')).status).toBe(403)
  })
})

describe('fields', () => {
  it('adds a formula, protects used fields, and follows a new file', async () => {
    const data = await datasetFrom(editor, CSV)
    const fields = data.detail.fields.map(
      ({ used_by: _used, ...field }: Record<string, unknown>) => field,
    )
    const saved = await editor.patch(`${ws}/datasets/${data.id}`, {
      fields: [
        ...fields,
        {
          field_key: 'ramai',
          label: 'Ramai',
          field_role: 'DIMENSION',
          data_type: 'TEXT',
          formula: 'IF([jumlah_lowongan] >= 1000, "Ramai", "Sepi")',
        },
      ],
    })
    expect(saved.status, JSON.stringify(saved.json)).toBe(200)
    const ramai = saved.json.dataset.fields.find(
      (f: { field_key: string }) => f.field_key === 'ramai',
    ).id
    const answer = await editor.post(`${ws}/query`, {
      dataset_id: data.id,
      query: { dims: [{ field: ramai }], measures: [{ field: null }] },
    })
    expect(
      Object.fromEntries(
        answer.json.result.rows.map((r: { d: string[]; m: number[] }) => [r.d[0], r.m[0]]),
      ),
    ).toMatchObject({ Ramai: 2 })
    const bad = await editor.patch(`${ws}/datasets/${data.id}`, {
      fields: [
        ...fields,
        {
          field_key: 'salah',
          label: 'Salah',
          field_role: 'MEASURE',
          data_type: 'DECIMAL',
          formula: 'SUM([tidak_ada])',
        },
      ],
    })
    expect(bad.status).toBe(422)

    const next = await editor.upload(`${ws}/uploads`, {
      name: 'baru.csv',
      data: CSV + '\nMaluku;2026-03-01;250;3,7',
    })
    const refreshed = await editor.post(`${ws}/datasets/${data.id}/file`, {
      upload_id: next.json.upload_id,
      source: { kind: 'FILE' },
    })
    expect(refreshed.status, JSON.stringify(refreshed.json)).toBe(200)
    expect(refreshed.json.snapshot.row_count).toBe(6)
  })

  it('keeps the words around a figure in both languages, and refuses words too long', async () => {
    const data = await datasetFrom(editor, CSV)
    const fields = data.detail.fields.map(
      ({ used_by: _used, ...field }: Record<string, unknown>) => field,
    )
    const withFormat = (format: Record<string, unknown>) =>
      fields.map((f: Record<string, unknown>) =>
        f.field_key === 'jumlah_lowongan' ? { ...f, format } : f,
      )
    const millions = { decimals: 1, suffix: ' rb', suffix_en: ' thousand', prefix_en: '' }
    const saved = await editor.patch(`${ws}/datasets/${data.id}`, { fields: withFormat(millions) })
    expect(saved.status, JSON.stringify(saved.json)).toBe(200)
    const kept = saved.json.dataset.fields.find(
      (f: { field_key: string }) => f.field_key === 'jumlah_lowongan',
    )
    expect(kept.format).toMatchObject({ suffix: ' rb', suffix_en: ' thousand' })
    for (const format of [
      { suffix_en: 'x'.repeat(13) },
      { prefix_en: 7 },
      { suffix_inggris: 'a' },
    ]) {
      const wrong = await editor.patch(`${ws}/datasets/${data.id}`, { fields: withFormat(format) })
      expect(wrong.status, JSON.stringify(format)).toBe(422)
    }
    // A chart may give its figure words of its own, checked the same way.
    const asked = await editor.post(`${ws}/query`, {
      dataset_id: data.id,
      query: { measures: [{ field: null, format: { suffix_en: 'y'.repeat(13) } }] },
    })
    expect(asked.status).toBe(422)
  })
})

describe('who may do what with data', () => {
  it('keeps strangers out and readers away from editing', async () => {
    const data = await datasetFrom(editor, CSV)
    expect((await outsider.get(`${ws}/datasets`)).status).toBe(404)
    expect((await viewer.get(`${ws}/datasets`)).json).toEqual([])
    expect((await viewer.get(`${ws}/datasets/${data.id}`)).status).toBe(403)
    expect((await viewer.upload(`${ws}/uploads`, { name: 'a.csv', data: CSV })).status).toBe(403)
    const other = await createWorkspace(h.pool)
    const cross = await admin.get(`/workspaces/${other.code}/datasets/${data.id}`)
    expect(cross.status).toBe(404)
  })

  it('shows somebody only the rows an administrator left open for them', async () => {
    const data = await datasetFrom(editor, CSV)
    const { id: editorId } = (await editor.get('/auth/me')).json
    const rule = await admin.put(`${ws}/datasets/${data.id}/rules`, {
      user_id: editorId,
      field_id: data.field('provinsi'),
      operator_code: 'IN',
      values: ['Bali'],
    })
    expect(rule.status, JSON.stringify(rule.json)).toBe(200)
    const ask = (client: Client) =>
      client.post(`${ws}/query`, {
        dataset_id: data.id,
        query: { dims: [{ field: data.field('provinsi') }], measures: [{ field: null }] },
      })
    const names = (res: Awaited<ReturnType<typeof ask>>) =>
      res.json.result.rows.map((r: { d: string[] }) => r.d[0])
    expect(names(await ask(editor))).toEqual(['Bali'])
    expect(names(await ask(admin))).toHaveLength(3)
  })

  it('plans daily refreshes and runs the ones whose time has come', async () => {
    const { runDueRefreshes } = await import('../src/data/jobs.js')
    const connection = (await editor.get(`${ws}/connections`)).json.find(
      (c: { name: string }) => c.name === 'Sumber Uji',
    )
    const made = await editor.post(`${ws}/datasets`, {
      name: 'Terjadwal',
      source_label: 'Data Uji',
      connection_id: connection.id,
      source: { kind: 'TABLE', table: 'uji_lowongan' },
      is_people: false,
    })
    const id = made.json.dataset_id
    const plan = await editor.patch(`${ws}/datasets/${id}`, {
      refresh_interval_minutes: 1440,
      refresh_time: '05:00',
    })
    expect(plan.json.dataset.next_refresh_at).toMatch(/T22:00:00/)
    await execute(h.pool, 'UPDATE datasets SET next_refresh_at = ? WHERE id = ?', [
      new Date(Date.now() - 60_000),
      id,
    ])
    expect(await runDueRefreshes(h.services)).toBeGreaterThanOrEqual(1)
    await h.services.refresher.idle()
    const history = await editor.get(`${ws}/datasets/${id}/snapshots`)
    expect(history.json[0]).toMatchObject({ trigger_code: 'SCHEDULE', status_code: 'READY' })
  })

  it('keeps the schedule of a dataset that comes back from the trash', async () => {
    const connection = (await editor.get(`${ws}/connections`)).json.find(
      (c: { name: string }) => c.name === 'Sumber Uji',
    )
    const made = await editor.post(`${ws}/datasets`, {
      name: 'Dipulihkan',
      source_label: 'Data Uji',
      connection_id: connection.id,
      source: { kind: 'TABLE', table: 'uji_lowongan' },
      is_people: false,
    })
    const id = made.json.dataset_id
    await editor.patch(`${ws}/datasets/${id}`, {
      refresh_interval_minutes: 1440,
      refresh_time: '05:00',
    })
    const planned = async () =>
      (
        await select<{ next_refresh_at: Date | null }>(
          h.pool,
          'SELECT next_refresh_at FROM datasets WHERE id = ?',
          [id],
        )
      )[0]?.next_refresh_at ?? null
    const snapshots = async () =>
      (await editor.get(`${ws}/datasets/${id}/snapshots`)).json.length as number
    await h.services.refresher.idle()
    const ran = await snapshots()
    expect(ran).toBeGreaterThanOrEqual(1)

    expect((await editor.delete(`${ws}/datasets/${id}`)).status).toBeLessThan(300)
    // Three days in the trash: the planned 05.00 WIB has passed.
    const before = await planned()
    expect(before).not.toBeNull()
    const passed = new Date(before!.getTime() - 3 * 24 * 60 * 60_000)
    await execute(h.pool, 'UPDATE datasets SET next_refresh_at = ? WHERE id = ?', [passed, id])

    expect((await editor.post(`${ws}/trash/dataset/${id}/restore`)).status).toBe(200)
    const next = await planned()
    expect(next!.getTime()).toBeGreaterThan(Date.now())
    expect(next!.getTime() - Date.now()).toBeLessThanOrEqual(24 * 60 * 60_000)
    expect(next!.toISOString()).toMatch(/T22:00:00/)
    // Not at once: the source is asked at its own hour.
    expect(await snapshots()).toBe(ran)

    // Deleted by an older version, which forgot the planned time: one day from now.
    expect((await editor.delete(`${ws}/datasets/${id}`)).status).toBeLessThan(300)
    await execute(h.pool, 'UPDATE datasets SET next_refresh_at = NULL WHERE id = ?', [id])
    const restoredAt = Date.now()
    expect((await editor.post(`${ws}/trash/dataset/${id}/restore`)).status).toBe(200)
    const later = (await planned())!.getTime() - restoredAt
    expect(later).toBeGreaterThan(24 * 60 * 60_000 - 60_000)
    expect(later).toBeLessThan(24 * 60 * 60_000 + 60_000)
  })
})

it('left no unexpected error behind', () => {
  expect(h.errors).toEqual([])
})
