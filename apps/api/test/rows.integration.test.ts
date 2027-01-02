import { gunzipSync } from 'node:zlib'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { expireExports } from '../src/data/row-requests.js'
import { execute, parseJson, select } from '../src/db/tx.js'
import {
  addMember,
  createHarness,
  createWorkspace,
  signedIn,
  unique,
  type Client,
} from './support/harness.js'
import { TEST_SOURCE } from './support/global-setup.js'

/** Detail rows at two levels, and files of them only through a request. Made-up data. */
const h = await createHarness()
afterAll(async () => {
  await h.services.refresher.idle()
  await h.services.exports.idle()
  await h.pool.end()
})

let admin: Client
let editor: Client
let viewer: Client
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
  await addMember(h.pool, workspace.id, a.user.id, 'EDITOR')
  await addMember(h.pool, workspace.id, b.user.id, 'VIEWER')
})

const tomorrow = () => new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10)
/** The name under which the harness hands over the password of the test accounts. */
const SOURCE_KEY = 'SOURCE_TEST_PASSWORD'

async function fieldsOf(client: Client, id: string) {
  const detail = await client.get(`${ws}/datasets/${id}`)
  expect(detail.status, JSON.stringify(detail.json)).toBe(200)
  return (key: string): string => {
    const found = detail.json.fields.find((f: { field_key: string }) => f.field_key === key)
    expect(found, key).toBeTruthy()
    return found.id
  }
}

async function logged(datasetId: string, action: string) {
  return select<{ new_values_json: unknown }>(
    h.pool,
    `SELECT new_values_json FROM audit_logs
      WHERE entity_type = 'dataset' AND entity_id = ? AND action_code = ?`,
    [datasetId, action],
  )
}

/** The CSV inside a downloaded file, without the mark that tells Excel it is UTF-8. */
async function fileOf(client: Client, requestId: string) {
  const res = await client.raw(`/api/v1/row-requests/${requestId}/file`)
  expect(res.status, res.text.slice(0, 200)).toBe(200)
  expect(res.headers.get('content-type')).toBe('application/gzip')
  const text = gunzipSync(res.bytes).toString('utf8')
  expect(text.startsWith('\uFEFF')).toBe(true)
  return text.slice(1).trim().split('\r\n')
}

describe('two levels of detail rows, and files only through a request', () => {
  /** 12 in Bali, 4 in Papua: the smaller group must not be readable below level 2. */
  const people = [
    'provinsi,kelamin',
    ...Array.from({ length: 12 }, (_, i) => `Bali,${i % 2 ? 'L' : 'P'}`),
    ...Array.from({ length: 4 }, () => 'Papua,P'),
  ].join('\n')
  let id = ''
  let field: (key: string) => string = () => ''

  beforeAll(async () => {
    const up = await editor.upload(`${ws}/uploads`, { name: 'pencaker.csv', data: people })
    expect(up.status, JSON.stringify(up.json)).toBe(201)
    const made = await editor.post(`${ws}/datasets`, {
      name: unique('Pencaker '),
      source_label: 'Data Uji',
      source: { kind: 'FILE' },
      upload_id: up.json.upload_id,
      is_people: true,
    })
    expect(made.status, JSON.stringify(made.json)).toBe(201)
    id = made.json.dataset_id
    field = await fieldsOf(editor, id)
    const on = await admin.patch(`${ws}/datasets/${id}`, {
      row_access_code: 'GRANTED',
      mask_order: ['kelamin', 'provinsi'],
    })
    expect(on.status, JSON.stringify(on.json)).toBe(200)
  })

  it('gives level 1 masked rows, and level 2 the rows as they are', async () => {
    const grant = (level?: string) =>
      admin.post(`${ws}/datasets/${id}/grants`, {
        user_id: viewerId,
        purpose: 'Bahan rapat pimpinan pekan ini',
        expires_at: tomorrow(),
        ...(level && { level }),
      })
    const first = await grant()
    expect(first.status, JSON.stringify(first.json)).toBe(201)
    expect(first.json[0].level).toBe('MASKED')
    const masked = await viewer.post(`${ws}/datasets/${id}/rows`, {})
    expect(masked.json).toMatchObject({ level: 'MASKED', masked: true, hidden_identity: [] })
    expect(JSON.stringify(masked.json.rows)).not.toContain('Papua')
    // Readers do not open the dataset itself; the page tells them their level.
    expect((await viewer.get(`${ws}/datasets/${id}`)).status).toBe(403)

    expect((await grant('FULL')).json[0].level).toBe('FULL')
    const full = await viewer.post(`${ws}/datasets/${id}/rows`, {})
    expect(full.json).toMatchObject({ level: 'FULL', masked: false, total: 16 })
    expect(JSON.stringify(full.json.rows)).toContain('Papua')
    // Opening rows about people is always written down.
    expect((await logged(id, 'VIEW_ROWS')).length).toBeGreaterThanOrEqual(2)
    await grant('MASKED')
  })

  it('makes a file only after an administrator approved it, for the requester alone', async () => {
    const short = await viewer.post(`${ws}/datasets/${id}/requests`, {
      filters: [],
      purpose: 'rapat',
    })
    expect(short.status).toBe(422)
    const asked = await viewer.post(`${ws}/datasets/${id}/requests`, {
      filters: [{ field: field('provinsi'), op: 'IN', values: ['Bali'] }],
      purpose: 'Bahan rapat koordinasi wilayah Bali',
      origin: 'Dashboard Pencaker',
    })
    expect(asked.status, JSON.stringify(asked.json)).toBe(201)
    expect(asked.json).toMatchObject({
      status: 'WAITING',
      level: 'MASKED',
      rows: 12,
      real_identity: false,
      can_download: false,
      origin: 'Dashboard Pencaker',
    })
    expect(asked.json.filters_text).toContain('Bali')
    const request = asked.json.id as string
    expect((await viewer.raw(`/api/v1/row-requests/${request}/file`)).status).toBe(404)

    // Only administrators decide, and real names need level 2.
    const decide = (client: Client, body: Record<string, unknown>) =>
      client.post(`/admin/row-requests/${request}/decide`, body)
    expect((await decide(editor, { approve: true })).status).toBe(403)
    const real = await decide(admin, { approve: true, real_identity: true })
    expect(real.status).toBe(422)
    expect(JSON.stringify(real.json)).toContain('NEEDS_LEVEL_TWO')
    const waiting = await admin.get('/admin/row-requests?status=WAITING')
    expect(waiting.json.map((r: { id: string }) => r.id)).toContain(request)
    // The menu of administrators counts them without asking for the list.
    const summary = await admin.get('/admin/summary')
    expect(summary.json.waiting_row_requests).toBeGreaterThanOrEqual(1)

    const yes = await decide(admin, { approve: true, note: 'Untuk rapat Senin' })
    expect(yes.status, JSON.stringify(yes.json)).toBe(200)
    expect((await decide(admin, { approve: false })).status).toBe(422)
    await h.services.exports.idle()
    const mine = await viewer.get('/row-requests')
    const ready = mine.json.find((r: { id: string }) => r.id === request)
    expect(ready).toMatchObject({ status: 'READY', can_download: true, downloads: 0 })
    expect(new Date(ready.expires_at).getTime() - Date.now()).toBeGreaterThan(6 * 86_400_000)

    expect((await editor.raw(`/api/v1/row-requests/${request}/file`)).status).toBe(404)
    const lines = await fileOf(viewer, request)
    expect(lines).toHaveLength(13)
    expect(lines.join('\n')).not.toContain('Papua')
    const after = await viewer.get('/row-requests')
    expect(after.json.find((r: { id: string }) => r.id === request).downloads).toBe(1)
    for (const action of ['REQUEST_ROWS', 'APPROVE_ROWS', 'EXPORT', 'DOWNLOAD_ROWS']) {
      expect(await logged(id, action), action).toHaveLength(1)
    }

    // A week later the file is gone and the request says so.
    await execute(h.pool, 'UPDATE row_requests SET expires_at = ? WHERE id = ?', [
      new Date(Date.now() - 60_000),
      request,
    ])
    const report = await expireExports(h.pool, h.services.storage, new Date())
    expect(report).toBeGreaterThanOrEqual(1)
    const gone = (await viewer.get('/row-requests')).json.find(
      (r: { id: string }) => r.id === request,
    )
    expect(gone).toMatchObject({ status: 'EXPIRED', can_download: false })
    expect((await viewer.raw(`/api/v1/row-requests/${request}/file`)).status).toBe(404)
    // The download button is a link: the browser goes back to the page, which says why.
    const followed = await viewer.raw(`/api/v1/row-requests/${request}/file`, {
      headers: { 'Sec-Fetch-Mode': 'navigate' },
    })
    expect(followed.status).toBe(303)
    expect(followed.headers.get('Location')).toMatch(/\/pengajuan-saya\?galat=FILE_GONE$/)
    const stranger = await editor.raw(`/api/v1/row-requests/${request}/file`, {
      headers: { 'Sec-Fetch-Mode': 'navigate' },
    })
    expect(stranger.headers.get('Location')).toMatch(/\?galat=NOT_FOUND$/)
  })

  it('lets a request be cancelled while it waits, or turned down with a note', async () => {
    const ask = () =>
      viewer.post(`${ws}/datasets/${id}/requests`, {
        filters: [],
        purpose: 'Pemeriksaan data wilayah timur',
      })
    const first = (await ask()).json.id
    const cancel = await viewer.post(`/row-requests/${first}/cancel`)
    expect(cancel.json.status).toBe('CANCELLED')
    expect((await viewer.post(`/row-requests/${first}/cancel`)).status).toBe(422)
    expect((await editor.post(`/row-requests/${first}/cancel`)).status).toBe(404)

    const second = (await ask()).json.id
    const no = await admin.post(`/admin/row-requests/${second}/decide`, {
      approve: false,
      note: 'Pakai data yang sudah diringkas',
    })
    expect(no.json).toMatchObject({ status: 'REJECTED', note: 'Pakai data yang sudah diringkas' })
    expect(await logged(id, 'CANCEL_ROWS')).toHaveLength(1)
    expect(await logged(id, 'REJECT_ROWS')).toHaveLength(1)
  })

  it("approves an administrator's own request at once, and still writes it down", async () => {
    const own = await admin.post(`${ws}/datasets/${id}/requests`, {
      filters: [],
      purpose: 'Salinan untuk pemeriksaan mutu data',
    })
    expect(own.status, JSON.stringify(own.json)).toBe(201)
    expect(own.json.level).toBe('FULL')
    expect(['BUILDING', 'READY']).toContain(own.json.status)
    await h.services.exports.idle()
    const lines = await fileOf(admin, own.json.id)
    expect(lines).toHaveLength(17)
    expect(lines.join('\n')).toContain('Papua')
  })

  it('makes a failed file again only once, and writes it down', async () => {
    const own = await admin.post(`${ws}/datasets/${id}/requests`, {
      filters: [],
      purpose: 'Salinan kedua untuk pemeriksaan mutu',
    })
    await h.services.exports.idle()
    // As if the disk had been full when the file was made.
    await execute(
      h.pool,
      "UPDATE row_requests SET status_code = 'FAILED', error_message = 'DISK_FULL' WHERE id = ?",
      [own.json.id],
    )
    const listed = (await admin.get('/admin/row-requests')).json
    expect(listed.find((r: { id: string }) => r.id === own.json.id).failure).toBe('DISK_FULL')
    expect((await editor.post(`/admin/row-requests/${own.json.id}/retry`)).status).toBe(403)
    const again = await admin.post(`/admin/row-requests/${own.json.id}/retry`)
    expect(again.status, JSON.stringify(again.json)).toBe(200)
    expect((await admin.post(`/admin/row-requests/${own.json.id}/retry`)).status).toBe(422)
    await h.services.exports.idle()
    expect(
      (await admin.get('/row-requests')).json.find((r: { id: string }) => r.id === own.json.id),
    ).toMatchObject({ status: 'READY', can_download: true, failure: null })
    expect(await logged(id, 'RETRY_ROWS')).toHaveLength(1)
  })

  it('never offers real NIK and names from people data that is only a copy', async () => {
    // A copy never keeps them: neither an own request nor an approval may claim them.
    expect((await admin.post(`${ws}/datasets/${id}/rows`, {})).json.has_identity).toBe(false)
    const own = await admin.post(`${ws}/datasets/${id}/requests`, {
      filters: [],
      purpose: 'Salinan dengan NIK untuk verifikasi',
      real_identity: true,
    })
    expect(own.status).toBe(422)
    expect(own.json.error.details).toEqual([{ field: 'real_identity', message: 'NO_IDENTITY' }])

    const grant = (level: string) =>
      admin.post(`${ws}/datasets/${id}/grants`, {
        user_id: viewerId,
        purpose: 'Verifikasi data penerima bantuan',
        expires_at: tomorrow(),
        level,
      })
    expect((await grant('FULL')).status).toBe(201)
    const asked = await viewer.post(`${ws}/datasets/${id}/requests`, {
      filters: [],
      purpose: 'Verifikasi data penerima bantuan',
    })
    expect(asked.json).toMatchObject({ status: 'WAITING', level: 'FULL' })
    const listed = (await admin.get('/admin/row-requests')).json.find(
      (r: { id: string }) => r.id === asked.json.id,
    )
    expect(listed.has_identity).toBe(false)
    const real = await admin.post(`/admin/row-requests/${asked.json.id}/decide`, {
      approve: true,
      real_identity: true,
    })
    expect(real.status).toBe(422)
    expect(real.json.error.details).toEqual([{ field: 'real_identity', message: 'NO_IDENTITY' }])
    const cancelled = await viewer.post(`/row-requests/${asked.json.id}/cancel`)
    expect(cancelled.json.status).toBe('CANCELLED')
    await grant('MASKED')
  })
})

describe('rows read straight from a source table', () => {
  let connection = ''
  /** 12 in Bali, 12 written JAWA BARAT and 6 written Jabar: 18 in Jawa Barat once tidied. */
  const provinceOf = (i: number) => (i < 12 ? ' Bali ' : i < 24 ? 'JAWA BARAT' : 'Jabar')
  const steps = [
    { step: 'TRIM', field: 'provinsi' },
    { step: 'CASE', field: 'provinsi', to: 'TITLE' },
    { step: 'MERGE', field: 'provinsi', into: 'Jawa Barat', values: ['Jabar'] },
  ]

  beforeAll(async () => {
    const made = await admin.post('/admin/connections', {
      name: unique('Sumber Baris '),
      secret_name: SOURCE_KEY,
      config: {
        host: h.config.db!.host,
        port: h.config.db!.port,
        database: TEST_SOURCE,
        user: h.config.db!.user,
      },
    })
    expect(made.status, JSON.stringify(made.json)).toBe(201)
    connection = made.json.id
    await execute(h.pool, `DELETE FROM ${TEST_SOURCE}.uji_lowongan`)
    for (let i = 0; i < 30; i += 1) {
      await execute(
        h.pool,
        `INSERT INTO ${TEST_SOURCE}.uji_lowongan (provinsi, status, jumlah, tanggal, email_kontak)
         VALUES (?, ?, ?, ?, ?)`,
        [
          provinceOf(i),
          i % 2 ? 'Dibuka' : 'Ditutup',
          i,
          `2026-0${(i % 6) + 1}-15`,
          `kontak${i}@contoh.test`,
        ],
      )
    }
  })

  async function liveDataset(isPeople: boolean) {
    const made = await editor.post(`${ws}/datasets`, {
      name: unique('Lowongan Langsung '),
      source_label: 'Data Uji',
      connection_id: connection,
      source: { kind: 'TABLE', table: 'uji_lowongan' },
      is_people: isPeople,
    })
    expect(made.status, JSON.stringify(made.json)).toBe(201)
    const id = made.json.dataset_id as string
    const clean = await editor.patch(`${ws}/datasets/${id}`, { prep_steps: steps })
    expect(clean.status, JSON.stringify(clean.json)).toBe(200)
    return { id, field: await fieldsOf(editor, id) }
  }

  it('is switched on by an administrator, for a table and key that exist', async () => {
    const { id } = await liveDataset(false)
    const set = (client: Client, live: unknown) =>
      client.patch(`${ws}/datasets/${id}`, { live_rows: live })
    expect((await set(editor, { table: 'uji_lowongan', key: 'id' })).status).toBe(403)
    const noTable = await set(admin, { table: 'tidak_ada', key: 'id' })
    expect(JSON.stringify(noTable.json)).toContain('LIVE_TABLE_GONE')
    const noKey = await set(admin, { table: 'uji_lowongan', key: 'tidak_ada' })
    expect(JSON.stringify(noKey.json)).toContain('LIVE_KEY_GONE')
    const ok = await set(admin, { table: 'uji_lowongan', key: 'id' })
    expect(ok.status, JSON.stringify(ok.json)).toBe(200)
    const detail = await admin.get(`${ws}/datasets/${id}`)
    expect(detail.json.live_rows).toEqual({ table: 'uji_lowongan', key: 'id', identity: [] })
  })

  it('blanks rows about people only by columns of the table they are read from', async () => {
    const { id } = await liveDataset(true)
    const order = (mask_order: string[]) =>
      admin.patch(`${ws}/datasets/${id}`, {
        live_rows: { table: 'uji_lowongan', key: 'id' },
        row_access_code: 'GRANTED',
        mask_order,
      })
    // Not in the table, or a contact that is never shown: nothing to blank by.
    for (const key of ['tidak_ada', 'email_kontak']) {
      const refused = await order([key])
      expect(refused.status, key).toBe(422)
      expect(refused.json.error.details[0]).toEqual({
        field: 'mask_order',
        message: 'NOT_IN_LIVE_TABLE',
      })
    }
    const ok = await order(['status', 'provinsi'])
    expect(ok.status, JSON.stringify(ok.json)).toBe(200)
  })

  it('pages the tidied rows, follows searches, and opens contacts only at level 2', async () => {
    const { id, field } = await liveDataset(false)
    await admin.patch(`${ws}/datasets/${id}`, {
      live_rows: { table: 'uji_lowongan', key: 'id' },
      row_access_code: 'GRANTED',
    })
    const page = await admin.post(`${ws}/datasets/${id}/rows`, { page_size: 10 })
    expect(page.status, JSON.stringify(page.json)).toBe(200)
    expect(page.json).toMatchObject({ total: 30, sortable: false, masked: false, level: 'FULL' })
    expect(page.json.rows).toHaveLength(10)
    const at = (label: string) =>
      page.json.columns.findIndex((c: { label: string }) => c.label.toLowerCase().includes(label))
    const email = page.json.columns[at('email')].id
    expect(page.json.hidden_identity).toEqual([email])
    expect(page.json.rows.every((row: unknown[]) => row[at('email')] === null)).toBe(true)
    // The screen shows what the charts show: tidied and merged.
    const all = await admin.post(`${ws}/datasets/${id}/rows`, { page_size: 100 })
    const shown = new Set(all.json.rows.map((row: unknown[]) => row[at('provinsi')]))
    expect([...shown].sort()).toEqual(['Bali', 'Jawa Barat'])

    // A search typed into the table names its column, and finds what the table shows.
    const provinsi = page.json.columns[at('provinsi')].id
    const count = async (values: string[]) =>
      (
        await admin.post(`${ws}/datasets/${id}/rows`, {
          filters: [{ field: provinsi, op: 'IN', values }],
        })
      ).json.total
    expect(await count(['Bali'])).toBe(12)
    expect(await count(['Jawa Barat'])).toBe(18)
    expect(await count(['Jabar'])).toBe(0)
    expect(
      (
        await admin.post(`${ws}/datasets/${id}/rows`, {
          sort: { field: field('jumlah'), dir: 'DESC' },
        })
      ).status,
    ).toBe(422)

    const open = await admin.post(`${ws}/datasets/${id}/rows`, {
      page_size: 10,
      reveal: true,
      filters: [{ field: provinsi, op: 'IN', values: ['Bali'] }],
    })
    expect(open.json).toMatchObject({ revealed: true, hidden_identity: [], total: 12 })
    expect(JSON.stringify(open.json.rows)).toContain('@contoh.test')
    const revealed = await logged(id, 'REVEAL_IDENTITY')
    expect(revealed).toHaveLength(1)
    // The activity log names the column, not a number.
    expect(JSON.stringify(revealed[0]?.new_values_json)).toContain('Provinsi = Bali')

    // Level 1 sees the rows of other data in full, but never the contacts.
    await admin.post(`${ws}/datasets/${id}/grants`, {
      user_id: viewerId,
      purpose: 'Pemeriksaan lowongan wilayah',
      expires_at: tomorrow(),
    })
    const level1 = await viewer.post(`${ws}/datasets/${id}/rows`, { reveal: true })
    expect(level1.json).toMatchObject({ level: 'MASKED', masked: false, revealed: false })
    expect(JSON.stringify(level1.json.rows)).not.toContain('@contoh.test')
    // A limit set by an administrator holds on the source table too.
    const rule = await admin.put(`${ws}/datasets/${id}/rules`, {
      user_id: viewerId,
      field_id: field('provinsi'),
      operator_code: 'IN',
      values: ['Bali'],
    })
    expect(rule.status, JSON.stringify(rule.json)).toBe(200)
    expect((await viewer.post(`${ws}/datasets/${id}/rows`, {})).json.total).toBe(12)
  })

  it('filters words a view writes under another collation', async () => {
    const made = await editor.post(`${ws}/datasets`, {
      name: unique('Status Lowongan '),
      source_label: 'Data Uji',
      connection_id: connection,
      source: { kind: 'TABLE', table: 'uji_lowongan_status' },
      is_people: false,
    })
    expect(made.status, JSON.stringify(made.json)).toBe(201)
    const id = made.json.dataset_id as string
    const live = await admin.patch(`${ws}/datasets/${id}`, {
      live_rows: { table: 'uji_lowongan_status', key: 'id' },
      row_access_code: 'GRANTED',
    })
    expect(live.status, JSON.stringify(live.json)).toBe(200)
    const first = await admin.post(`${ws}/datasets/${id}/rows`, { page_size: 10 })
    expect(first.status, JSON.stringify(first.json)).toBe(200)
    const status = first.json.columns.find((c: { label: string }) =>
      c.label.toLowerCase().includes('status'),
    ).id as string
    const total = async (filter: Record<string, unknown>) => {
      const found = await admin.post(`${ws}/datasets/${id}/rows`, {
        filters: [{ field: status, ...filter }],
      })
      expect(found.status, JSON.stringify(found.json)).toBe(200)
      return found.json.total as number
    }
    // Half of the 30 made-up rows are open.
    expect(await total({ op: 'IN', values: ['Aktif'] })).toBe(15)
    expect(await total({ op: 'NOT_IN', values: ['Aktif'] })).toBe(15)
    expect(await total({ op: 'IN', values: [null] })).toBe(0)
    expect(await total({ op: 'CONTAINS', values: ['Tidak'] })).toBe(15)
    // Tidied spaces are compared in the collation of the view too.
    const tidy = await editor.patch(`${ws}/datasets/${id}`, {
      prep_steps: [{ step: 'TRIM', field: 'status_lowongan' }],
    })
    expect(tidy.status, JSON.stringify(tidy.json)).toBe(200)
    expect(await total({ op: 'IN', values: ['Tidak Aktif'] })).toBe(15)
  })

  it('works calculated columns out in the source, for cells, searches and counts', async () => {
    const { id } = await liveDataset(false)
    await admin.patch(`${ws}/datasets/${id}`, {
      live_rows: { table: 'uji_lowongan', key: 'id' },
      row_access_code: 'GRANTED',
    })
    const detail = await editor.get(`${ws}/datasets/${id}`)
    const fields = detail.json.fields.map(
      ({ used_by: _used, ...f }: Record<string, unknown>) => f,
    ) as { id: string; field_key: string }[]
    const saved = await editor.patch(`${ws}/datasets/${id}`, {
      fields: [
        ...fields,
        {
          field_key: 'ukuran',
          label: 'Ukuran',
          field_role: 'DIMENSION',
          data_type: 'TEXT',
          formula: "IF([jumlah] >= 20, 'Besar', 'Kecil')",
        },
        {
          field_key: 'masa',
          label: 'Masa',
          field_role: 'DIMENSION',
          data_type: 'TEXT',
          // Made-up dates fall on the 15th of January to June 2026.
          formula: "IF([tanggal] >= TANGGAL_ACUAN(), 'Aktif', 'Tidak Aktif')",
        },
        {
          field_key: 'label_status',
          label: 'Label Status',
          field_role: 'DIMENSION',
          data_type: 'TEXT',
          formula: "CONCAT(UPPER([status]), ' / ', [jumlah])",
        },
      ],
    })
    expect(saved.status, JSON.stringify(saved.json)).toBe(200)
    const ids = await fieldsOf(editor, id)

    const page = await admin.post(`${ws}/datasets/${id}/rows`, { page_size: 30 })
    expect(page.status, JSON.stringify(page.json)).toBe(200)
    const at = (key: string) =>
      page.json.columns.findIndex((c: { id: string }) => c.id === ids(key))
    const cells = (key: string) => page.json.rows.map((row: unknown[]) => row[at(key)])
    expect(at('ukuran')).toBeGreaterThan(-1)
    expect(cells('ukuran').filter((v: unknown) => v === 'Besar')).toHaveLength(10)
    expect(cells('label_status')).toContain('DIBUKA / 1')

    const count = async (body: Record<string, unknown>) => {
      const found = await admin.post(`${ws}/datasets/${id}/rows`, body)
      expect(found.status, JSON.stringify(found.json)).toBe(200)
      expect(found.json.ignored).toEqual([])
      return found.json.total as number
    }
    const on = (key: string, values: string[]) => ({
      filters: [{ field: ids(key), op: 'IN', values }],
    })
    expect(await count(on('ukuran', ['Besar']))).toBe(10)
    expect(await count(on('ukuran', ['Kecil']))).toBe(20)
    expect(await count(on('label_status', ['DIBUKA / 1']))).toBe(1)
    // The date of the data is the latest date in it, so only its own rows are still open.
    expect(await count(on('masa', ['Aktif']))).toBe(5)
    // Counted from today, every made-up date has passed.
    expect(await count({ ...on('masa', ['Aktif']), reference: 'TODAY' })).toBe(0)
  })

  it('shows one column where a calculated column has the name of a source column', async () => {
    // The copy leaves the status out, as it does a link that differs on every row.
    const made = await editor.post(`${ws}/datasets`, {
      name: unique('Lowongan Tanpa Status '),
      source_label: 'Data Uji',
      connection_id: connection,
      source: { kind: 'TABLE', table: 'uji_lowongan', columns: ['provinsi', 'jumlah'] },
      is_people: false,
    })
    expect(made.status, JSON.stringify(made.json)).toBe(201)
    const id = made.json.dataset_id as string
    const live = await admin.patch(`${ws}/datasets/${id}`, {
      live_rows: { table: 'uji_lowongan', key: 'id' },
      row_access_code: 'GRANTED',
    })
    expect(live.status, JSON.stringify(live.json)).toBe(200)

    type Field = { field_key: string; formula?: string | null }
    const change = async (next: (fields: Field[]) => unknown[]) => {
      const detail = await editor.get(`${ws}/datasets/${id}`)
      const fields = detail.json.fields.map(
        ({ used_by: _used, ...f }: Record<string, unknown>) => f,
      ) as Field[]
      const saved = await editor.patch(`${ws}/datasets/${id}`, { fields: next(fields) })
      expect(saved.status, JSON.stringify(saved.json)).toBe(200)
    }
    /** The rows, and the one column of that name among them. */
    const table = async (body: Record<string, unknown> = {}) => {
      const page = await admin.post(`${ws}/datasets/${id}/rows`, { page_size: 30, ...body })
      expect(page.status, JSON.stringify(page.json)).toBe(200)
      const named = (page.json.columns as { id: string; label: string }[])
        .map((column, at) => ({ ...column, at }))
        .filter((column) => column.label === 'Status Iklan')
      expect(named, JSON.stringify(page.json.columns)).toHaveLength(1)
      const cells = page.json.rows.map((row: unknown[]) => row[named[0]!.at]) as unknown[]
      return { page: page.json, column: named[0]!.id, cells }
    }

    await change((fields) => [
      ...fields,
      {
        field_key: 'status',
        label: 'Status Iklan',
        field_role: 'DIMENSION',
        data_type: 'TEXT',
        formula: "''",
      },
    ])
    const ids = await fieldsOf(editor, id)
    const chosen = {
      columns: [ids('provinsi'), ids('status')],
      order: { field: ids('status'), dir: 'ASC' },
      link_column: ids('status'),
    }
    // Empty, it only gives the source's own column a name: the table reads the words there.
    expect([...new Set((await table()).cells)].sort()).toEqual(['Dibuka', 'Ditutup'])
    const named = await table(chosen)
    expect(named.page.columns).toHaveLength(2)
    expect(named.cells.slice(0, 15)).toEqual(Array(15).fill('Dibuka'))
    expect(named.page.order).toEqual({ field: named.column, dir: 'ASC' })
    expect(named.page.link).toBe(named.column)
    const open = { filters: [{ field: named.column, op: 'IN', values: ['Dibuka'] }] }
    expect((await table(open)).page.total).toBe(15)

    // A formula that says something takes the place of the source's column.
    await change((fields) =>
      fields.map((f) =>
        f.field_key === 'status' ? { ...f, formula: "IF([jumlah] >= 20, 'Besar', 'Kecil')" } : f,
      ),
    )
    expect((await table()).cells.filter((v) => v === 'Besar')).toHaveLength(10)
    const worked = await table(chosen)
    expect(worked.page.columns).toHaveLength(2)
    expect(worked.column).toBe(ids('status'))
    expect(worked.cells.filter((v) => v === 'Kecil')).toHaveLength(20)
    expect(worked.page.link).toBe(ids('status'))
    // The rows are never put in order by words the table does not show.
    expect(worked.page.order).toBeNull()
  })

  it('shows rows about people below level 2 only as groups of at least ten', async () => {
    const { id, field } = await liveDataset(true)
    const on = await admin.patch(`${ws}/datasets/${id}`, {
      live_rows: { table: 'uji_lowongan', key: 'id' },
      row_access_code: 'GRANTED',
      mask_order: ['status', 'provinsi'],
    })
    expect(on.status, JSON.stringify(on.json)).toBe(200)
    await admin.post(`${ws}/datasets/${id}/grants`, {
      user_id: viewerId,
      purpose: 'Pemeriksaan kelompok pencaker',
      expires_at: tomorrow(),
    })
    const groups = await viewer.post(`${ws}/datasets/${id}/rows`, {})
    expect(groups.status, JSON.stringify(groups.json)).toBe(200)
    expect(groups.json).toMatchObject({ level: 'MASKED', masked: true, withheld: 0 })
    // Six people per status and province are too few, so status is blanked and the merged
    // names count as one group.
    const labels = groups.json.columns.map((c: { label: string }) => c.label)
    const rows = groups.json.rows.map((row: unknown[]) =>
      Object.fromEntries(labels.map((l: string, i: number) => [l, row[i]])),
    )
    expect(rows).toHaveLength(2)
    expect(rows.map((r: Record<string, unknown>) => r['Jumlah Orang']).sort()).toEqual([12, 18])
    expect(rows.every((r: Record<string, unknown>) => !Object.values(r).includes('Dibuka'))).toBe(
      true,
    )

    const asked = await viewer.post(`${ws}/datasets/${id}/requests`, {
      filters: [{ field: field('provinsi'), op: 'IN', values: ['Jawa Barat'] }],
      purpose: 'Rekap kelompok pencaker Jawa Barat',
    })
    expect(asked.json).toMatchObject({ status: 'WAITING', rows: 1 })
    await admin.post(`/admin/row-requests/${asked.json.id}/decide`, { approve: true })
    await h.services.exports.idle()
    const lines = await fileOf(viewer, asked.json.id)
    expect(lines).toHaveLength(2)
    expect(lines[1]).toContain('Jawa Barat')
    expect(lines[1]).toContain('18')
  })

  it('writes a file of a source table at full level without contacts', async () => {
    const { id, field } = await liveDataset(false)
    await admin.patch(`${ws}/datasets/${id}`, { live_rows: { table: 'uji_lowongan', key: 'id' } })
    const own = await admin.post(`${ws}/datasets/${id}/requests`, {
      filters: [{ field: field('provinsi'), op: 'IN', values: ['Bali'] }],
      purpose: 'Salinan lowongan Bali untuk pemeriksaan',
    })
    expect(own.json).toMatchObject({ rows: 12, real_identity: false })
    await h.services.exports.idle()
    const lines = await fileOf(admin, own.json.id)
    expect(lines).toHaveLength(13)
    expect(lines.join('\n')).not.toContain('@contoh.test')
    expect(lines.slice(1).every((line) => line.includes('Bali') && !line.includes(' Bali '))).toBe(
      true,
    )
  })

  it("puts real NIK and names in an administrator's own file only when ticked", async () => {
    const { id, field } = await liveDataset(true)
    const on = await admin.patch(`${ws}/datasets/${id}`, {
      live_rows: { table: 'uji_lowongan', key: 'id' },
      row_access_code: 'GRANTED',
      mask_order: ['status', 'provinsi'],
    })
    expect(on.status, JSON.stringify(on.json)).toBe(200)
    const ask = (client: Client, more: Record<string, unknown> = {}) =>
      client.post(`${ws}/datasets/${id}/requests`, {
        filters: [{ field: field('provinsi'), op: 'IN', values: ['Bali'] }],
        purpose: 'Verifikasi data penerima wilayah Bali',
        ...more,
      })

    // Anybody else, level 2 too, leaves it to the administrator who approves.
    const granted = await admin.post(`${ws}/datasets/${id}/grants`, {
      user_id: viewerId,
      purpose: 'Verifikasi data penerima wilayah',
      expires_at: tomorrow(),
      level: 'FULL',
    })
    expect(granted.status, JSON.stringify(granted.json)).toBe(201)
    const refused = await ask(viewer, { real_identity: true })
    expect(refused.status).toBe(403)
    expect(refused.json.error.details).toEqual([{ field: 'real_identity', message: 'ADMIN_ONLY' }])
    expect(await logged(id, 'REQUEST_ROWS')).toHaveLength(0)

    const plain = await ask(admin)
    expect(plain.status, JSON.stringify(plain.json)).toBe(201)
    expect(plain.json).toMatchObject({ rows: 12, level: 'FULL', real_identity: false })
    const real = await ask(admin, { real_identity: true })
    expect(real.status, JSON.stringify(real.json)).toBe(201)
    expect(real.json).toMatchObject({ rows: 12, level: 'FULL', real_identity: true })
    expect(['BUILDING', 'READY']).toContain(real.json.status)
    const stored = await select<{ id: string; real_identity: number }>(
      h.pool,
      'SELECT id, real_identity FROM row_requests WHERE dataset_id = ? ORDER BY id',
      [id],
    )
    expect(stored.map((row) => [String(row.id), Number(row.real_identity)])).toEqual([
      [plain.json.id, 0],
      [real.json.id, 1],
    ])

    await h.services.exports.idle()
    expect((await fileOf(admin, plain.json.id)).join('\n')).not.toContain('@contoh.test')
    const lines = await fileOf(admin, real.json.id)
    expect(lines).toHaveLength(13)
    expect(lines.slice(1).every((line) => line.includes('@contoh.test'))).toBe(true)

    // The activity log keeps the choice, ticked or not.
    const approvals = (await logged(id, 'APPROVE_ROWS')).map((row) =>
      parseJson<{ request: string; real_identity: boolean }>(row.new_values_json),
    )
    expect(approvals).toHaveLength(2)
    expect(approvals).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ request: plain.json.id, real_identity: false }),
        expect.objectContaining({ request: real.json.id, real_identity: true }),
      ]),
    )
  })

  it('tells where real NIK and names can be included, and lets an approval include them', async () => {
    const { id, field } = await liveDataset(true)
    const on = await admin.patch(`${ws}/datasets/${id}`, {
      live_rows: { table: 'uji_lowongan', key: 'id' },
      row_access_code: 'GRANTED',
      mask_order: ['status', 'provinsi'],
    })
    expect(on.status, JSON.stringify(on.json)).toBe(200)
    // Known from the source table, also for a table that leaves those columns out.
    const narrow = await admin.post(`${ws}/datasets/${id}/rows`, { columns: [field('provinsi')] })
    expect(narrow.status, JSON.stringify(narrow.json)).toBe(200)
    expect(narrow.json).toMatchObject({ hidden_identity: [], has_identity: true })

    const granted = await admin.post(`${ws}/datasets/${id}/grants`, {
      user_id: viewerId,
      purpose: 'Verifikasi data penerima wilayah',
      expires_at: tomorrow(),
      level: 'FULL',
    })
    expect(granted.status, JSON.stringify(granted.json)).toBe(201)
    const asked = await viewer.post(`${ws}/datasets/${id}/requests`, {
      filters: [{ field: field('provinsi'), op: 'IN', values: ['Bali'] }],
      purpose: 'Verifikasi data penerima wilayah Bali',
    })
    expect(asked.json).toMatchObject({ status: 'WAITING', level: 'FULL', real_identity: false })
    const listed = (await admin.get('/admin/row-requests')).json.find(
      (r: { id: string }) => r.id === asked.json.id,
    )
    expect(listed.has_identity).toBe(true)
    const yes = await admin.post(`/admin/row-requests/${asked.json.id}/decide`, {
      approve: true,
      real_identity: true,
    })
    expect(yes.status, JSON.stringify(yes.json)).toBe(200)
    expect(yes.json.real_identity).toBe(true)
    await h.services.exports.idle()
    const lines = await fileOf(viewer, asked.json.id)
    expect(lines).toHaveLength(13)
    expect(lines.slice(1).every((line) => line.includes('@contoh.test'))).toBe(true)
  })

  it('refuses real NIK and names on data that is not about people', async () => {
    const { id } = await liveDataset(false)
    await admin.patch(`${ws}/datasets/${id}`, { live_rows: { table: 'uji_lowongan', key: 'id' } })
    const refused = await admin.post(`${ws}/datasets/${id}/requests`, {
      filters: [],
      purpose: 'Salinan lowongan dengan kontaknya',
      real_identity: true,
    })
    expect(refused.status).toBe(422)
    expect(refused.json.error.details).toEqual([{ field: 'real_identity', message: 'NOT_PEOPLE' }])
    expect(await logged(id, 'APPROVE_ROWS')).toHaveLength(0)

    // Approving somebody else's request holds to the same, even for a requester at level 2.
    const open = await admin.patch(`${ws}/datasets/${id}`, { row_access_code: 'GRANTED' })
    expect(open.status, JSON.stringify(open.json)).toBe(200)
    const granted = await admin.post(`${ws}/datasets/${id}/grants`, {
      user_id: viewerId,
      purpose: 'Pemeriksaan lowongan per wilayah',
      expires_at: tomorrow(),
      level: 'FULL',
    })
    expect(granted.status, JSON.stringify(granted.json)).toBe(201)
    const asked = await viewer.post(`${ws}/datasets/${id}/requests`, {
      filters: [],
      purpose: 'Pemeriksaan lowongan per wilayah',
    })
    expect(asked.json).toMatchObject({ status: 'WAITING', level: 'FULL' })
    const approved = await admin.post(`/admin/row-requests/${asked.json.id}/decide`, {
      approve: true,
      real_identity: true,
    })
    expect(approved.status).toBe(422)
    expect(approved.json.error.details).toEqual([{ field: 'real_identity', message: 'NOT_PEOPLE' }])
    // Nothing is left waiting for the files that run after this one.
    const closed = await admin.post(`/admin/row-requests/${asked.json.id}/decide`, {
      approve: false,
    })
    expect(closed.status, JSON.stringify(closed.json)).toBe(200)
  })
})

it('left no unexpected error behind', () => {
  expect(h.errors).toEqual([])
})
