import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  addMember,
  Client,
  createHarness,
  createWorkspace,
  signedIn,
  unique,
} from './support/harness.js'

/** A table of detail rows at the bottom of a dashboard, inside and in public. Made-up data. */
const h = await createHarness()
afterAll(async () => {
  await h.services.refresher.idle()
  await h.pool.end()
})

let admin: Client
let editor: Client
const anyone = new Client(h)
let ws = ''
let workspaceId = ''
let dataset = ''
const field: Record<string, string> = {}

const CSV = [
  'provinsi,sektor,lowongan,keterangan',
  // One contact among many other notes: the column stays, the contact is hidden in public.
  'Jawa Barat,Industri,120,Kirim lamaran ke hrd@contoh.test',
  'Jawa Barat,Jasa,150,Lewat situs resmi',
  'Bali,Jasa,30,Datang langsung',
  'Bali,Industri,25,Lewat bursa kerja',
  'Papua,Jasa,5,Lewat dinas setempat',
].join('\n')

async function newDataset(client: Client, isPeople = false) {
  const up = await client.upload(`${ws}/uploads`, { name: 'lowongan.csv', data: CSV })
  const made = await client.post(`${ws}/datasets`, {
    name: unique('Lowongan '),
    source_label: 'Data Uji',
    source: { kind: 'FILE' },
    upload_id: up.json.upload_id,
    is_people: isPeople,
  })
  expect(made.status, JSON.stringify(made.json)).toBe(201)
  return made.json.dataset_id as string
}

beforeAll(async () => {
  const workspace = await createWorkspace(h.pool)
  ws = `/workspaces/${workspace.code}`
  workspaceId = workspace.id
  admin = (await signedIn(h, { siteAdmin: true })).client
  const a = await signedIn(h)
  editor = a.client
  await addMember(h.pool, workspace.id, a.user.id, 'EDITOR')
  dataset = await newDataset(editor)
  const detail = await editor.get(`${ws}/datasets/${dataset}`)
  for (const f of detail.json.fields) field[f.field_key] = f.id
  const open = await admin.patch(`${ws}/datasets/${dataset}`, {
    classification_code: 'TERBUKA',
    row_access_code: 'MEMBERS',
  })
  expect(open.status, JSON.stringify(open.json)).toBe(200)
})

const place = (y: number, hh: number) => ({ lg: { x: 0, y, w: 12, h: hh } })
const rowsItem = (key: string, config: Record<string, unknown> = {}) => ({
  type: 'ROWS',
  config: { key, dataset, ...config },
  layout: place(20, 8),
})

function dashboard(chart: string, items: unknown[]) {
  return {
    title: unique('Lowongan Rinci '),
    pages: [
      {
        key: 'p1',
        title: 'Ringkasan',
        items: [
          {
            type: 'FILTER',
            config: { key: 'f1', control: 'SELECT', targets: [{ dataset, field: field.sektor }] },
            layout: { lg: { x: 0, y: 0, w: 3, h: 2 } },
          },
          {
            type: 'WORKSHEET',
            worksheet_id: chart,
            config: { key: 'c1', click: true },
            layout: place(2, 8),
          },
          ...items,
        ],
      },
    ],
  }
}

describe('a table of detail rows on a dashboard', () => {
  let chart = ''
  let board = ''

  beforeAll(async () => {
    const made = await editor.post(`${ws}/worksheets`, {
      title: 'Lowongan per Provinsi',
      dataset_id: dataset,
      chart_type: 'BAR',
      query: {
        dims: [{ field: field.provinsi }],
        measures: [{ field: field.lowongan, agg: 'SUM' }],
      },
    })
    expect(made.status, JSON.stringify(made.json)).toBe(201)
    chart = made.json.id
  })

  it('is saved only with a dataset of this workspace and columns it shows', async () => {
    const save = (items: unknown[]) => editor.post(`${ws}/dashboards`, dashboard(chart, items))
    const message = async (items: unknown[]) => {
      const res = await save(items)
      expect(res.status, JSON.stringify(res.json)).toBe(422)
      return JSON.stringify(res.json.error.details)
    }
    expect(await message([{ ...rowsItem('r1'), config: { key: 'r1' } }])).toContain('dataset')
    expect(await message([rowsItem('r1', { columns: ['999999'] })])).toContain(
      'UNKNOWN_FIELD|999999',
    )
    // Rows about people never go to the public, and closed rows not either.
    const people = await newDataset(editor, true)
    expect(await message([rowsItem('r1', { dataset: people, public_rows: true })])).toContain(
      'PEOPLE_ROWS|',
    )
    const closed = await newDataset(editor)
    expect(await message([rowsItem('r1', { dataset: closed, public_rows: true })])).toContain(
      'ROWS_CLOSED|',
    )

    const ok = await save([
      rowsItem('r1', {
        columns: [field.provinsi, field.lowongan, field.keterangan],
        public_rows: true,
      }),
      rowsItem('r2'),
    ])
    expect(ok.status, JSON.stringify(ok.json)).toBe(201)
    board = ok.json.id
  })

  it('follows the filters and clicks of the page, and searches only what it shows', async () => {
    const rows = (body: Record<string, unknown>) =>
      editor.post(`${ws}/dashboards/${board}/rows`, { item: 'r1', ...body })
    const all = await rows({})
    expect(all.status, JSON.stringify(all.json)).toBe(200)
    expect(all.json).toMatchObject({ total: 5, masked: false, level: 'MASKED', page_filters: [] })
    expect(all.json.columns.map((c: { label: string }) => c.label)).toEqual([
      'Provinsi',
      'Lowongan',
      'Keterangan',
    ])

    const jasa = { filters: { f1: { values: ['Jasa'] } }, clicks: {} }
    const filtered = await rows({ state: jasa })
    expect(filtered.json.total).toBe(3)
    expect(filtered.json.page_filters).toEqual([
      { field: field.sektor, op: 'IN', values: ['Jasa'] },
    ])
    const clicked = await rows({
      state: { ...jasa, clicks: { c1: { field: field.provinsi, values: ['Bali'] } } },
    })
    expect(clicked.json.total).toBe(1)
    expect(clicked.json.rows).toEqual([['Bali', 30, 'Datang langsung']])

    const search = (fieldId: string | undefined, values: string[]) =>
      rows({ filters: [{ field: fieldId, op: 'IN', values }] })
    expect((await search(field.provinsi, ['Papua'])).json.total).toBe(1)
    // The sector is not a column of this table, so it cannot be tried either.
    expect((await search(field.sektor, ['Jasa'])).status).toBe(422)

    const other = (item: string) => editor.post(`${ws}/dashboards/${board}/rows`, { item })
    expect((await other('c1')).status).toBe(404)
    expect((await other('tidak-ada')).status).toBe(404)
    expect((await other('r2')).json.columns).toHaveLength(4)
  })

  it('shows an editor the table before it is saved, and nobody else', async () => {
    const preview = (client: Client, body: Record<string, unknown>) =>
      client.post(`${ws}/datasets/${dataset}/rows`, body)
    const jasa = [{ field: field.sektor, op: 'IN', values: ['Jasa'] }]
    const shown = await preview(editor, {
      page_filters: jasa,
      columns: [field.provinsi, field.lowongan],
    })
    expect(shown.status, JSON.stringify(shown.json)).toBe(200)
    expect(shown.json).toMatchObject({ total: 3, page_filters: jasa, people: false })
    expect(shown.json.columns.map((c: { label: string }) => c.label)).toEqual([
      'Provinsi',
      'Lowongan',
    ])
    // The sector is not shown, so a reader may not try values on it this way either.
    const reader = await signedIn(h)
    await addMember(h.pool, workspaceId, reader.user.id, 'VIEWER')
    expect((await preview(reader.client, { page_filters: jasa })).status).toBe(403)
    const plain = await preview(reader.client, {})
    expect(plain.status, JSON.stringify(plain.json)).toBe(200)
    expect(plain.json.total).toBe(5)
    expect(plain.json.page_filters).toBeUndefined()
  })

  it('goes to the public page only when switched on, without contacts and only so deep', async () => {
    const path = `${ws}/dashboards/${board}`
    const asked = await editor.post(`${path}/request`, { request_note: 'Siap tayang' })
    expect(asked.status, JSON.stringify(asked.json)).toBe(200)
    const waiting = await admin.get('/admin/requests')
    const request = waiting.json.find((r: { content: { id: string } }) => r.content.id === board)
    const slug = unique('rinci-').toLowerCase()
    const approved = await admin.post(`/admin/requests/${request.id}/decision`, {
      decision: 'APPROVED',
      slug,
    })
    expect(approved.status, JSON.stringify(approved.json)).toBe(200)

    const shared = await anyone.get(`/public/shares/${slug}`)
    const keys = shared.json.bundle.pages[0].items.map(
      (i: { config: { key: string } }) => i.config.key,
    )
    expect(keys).toEqual(['f1', 'c1', 'r1'])

    const rows = (body: Record<string, unknown>) =>
      anyone.post(`/public/shares/${slug}/rows`, { item: 'r1', ...body })
    const page = await rows({})
    expect(page.status, JSON.stringify(page.json)).toBe(200)
    expect(page.json.total).toBe(5)
    const text = JSON.stringify(page.json.rows)
    expect(text).not.toContain('@contoh.test')
    expect(text).toContain('Kirim lamaran ke •••')

    expect((await rows({ state: { filters: { f1: { values: ['Jasa'] } } } })).json.total).toBe(3)
    // A choice the page does not offer finds nothing, whatever an address carries.
    expect((await rows({ state: { filters: { f1: { values: ['Tambang'] } } } })).json.total).toBe(0)
    expect((await rows({ page: 1001 })).status).toBe(422)
    expect((await anyone.post(`/public/shares/${slug}/rows`, { item: 'r2' })).status).toBe(404)

    // Rows an administrator closed again are closed on the public page at once.
    await admin.patch(`${ws}/datasets/${dataset}`, { row_access_code: 'NONE' })
    expect((await rows({})).status).toBe(403)
    expect((await editor.post(`${path}/rows`, { item: 'r1' })).status).toBe(403)
    await admin.patch(`${ws}/datasets/${dataset}`, { row_access_code: 'MEMBERS' })
    expect((await rows({})).status).toBe(200)
  })
})

it('left no unexpected error behind', () => {
  expect(h.errors).toEqual([])
})
