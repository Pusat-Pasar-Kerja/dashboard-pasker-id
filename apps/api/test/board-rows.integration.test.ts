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

describe('what visitors of a public table see, as the editor chose', () => {
  let ads = ''
  let board = ''
  let slug = ''
  const id: Record<string, string> = {}

  beforeAll(async () => {
    // 25 made-up ads, one a day, each with the address of its page.
    const lines = ['provinsi,lowongan,tayang,tautan']
    for (let i = 1; i <= 25; i += 1) {
      const day = String(i).padStart(2, '0')
      lines.push(
        `${i % 2 ? 'Bali' : 'Riau'},${i * 10},2026-11-${day},https://contoh.test/iklan/${i}`,
      )
    }
    const up = await editor.upload(`${ws}/uploads`, { name: 'iklan.csv', data: lines.join('\n') })
    const made = await editor.post(`${ws}/datasets`, {
      name: unique('Iklan '),
      source_label: 'Data Uji',
      source: { kind: 'FILE' },
      upload_id: up.json.upload_id,
      is_people: false,
    })
    expect(made.status, JSON.stringify(made.json)).toBe(201)
    ads = made.json.dataset_id as string
    const detail = await editor.get(`${ws}/datasets/${ads}`)
    for (const f of detail.json.fields) id[f.field_key] = f.id
    const open = await admin.patch(`${ws}/datasets/${ads}`, {
      classification_code: 'TERBUKA',
      row_access_code: 'MEMBERS',
    })
    expect(open.status, JSON.stringify(open.json)).toBe(200)
  })

  /** A text, the public table, a table for members only, and a text below them. */
  const page = (config: Record<string, unknown>) => ({
    title: unique('Iklan Rinci '),
    pages: [
      {
        key: 'p1',
        title: 'Iklan',
        items: [
          {
            type: 'TEXT',
            config: { key: 't1', text: 'Iklan lowongan terbaru.' },
            layout: { lg: { x: 0, y: 0, w: 12, h: 2 } },
          },
          {
            type: 'ROWS',
            config: { key: 'r1', dataset: ads, ...config },
            layout: { lg: { x: 0, y: 2, w: 12, h: 10 } },
          },
          {
            type: 'ROWS',
            config: { key: 'r2', dataset: ads },
            layout: { lg: { x: 0, y: 12, w: 12, h: 8 } },
          },
          {
            type: 'TEXT',
            config: { key: 't2', text: 'Sumber: Data Uji.' },
            layout: { lg: { x: 0, y: 20, w: 12, h: 2 } },
          },
        ],
      },
    ],
  })
  const chosen = () => ({
    columns: [id.provinsi, id.lowongan, id.tayang, id.tautan],
    public_rows: true,
    public_columns: [id.provinsi, id.tayang, id.tautan],
    order: { field: id.tayang, dir: 'DESC' },
    link_column: id.tautan,
    public_search: false,
  })

  it('is saved only with choices among the columns of the table', async () => {
    const save = (config: Record<string, unknown>) => editor.post(`${ws}/dashboards`, page(config))
    const refused = async (config: Record<string, unknown>) => {
      const res = await save(config)
      expect(res.status, JSON.stringify(res.json)).toBe(422)
      return JSON.stringify(res.json.error.details)
    }
    const columns = [id.provinsi, id.tayang]
    expect(await refused({ columns, public_columns: [id.tautan] })).toContain(
      `UNKNOWN_FIELD|${id.tautan}`,
    )
    expect(await refused({ columns, order: { field: id.lowongan, dir: 'ASC' } })).toContain(
      `UNKNOWN_FIELD|${id.lowongan}`,
    )
    expect(await refused({ columns, link_column: id.tautan })).toContain(
      `UNKNOWN_FIELD|${id.tautan}`,
    )
    expect(await refused({ public_limit: 30 })).toContain('public_limit')
    const ok = await save(chosen())
    expect(ok.status, JSON.stringify(ok.json)).toBe(201)
    board = ok.json.id
  })

  it('shows members every column, newest first, with the ad as a link', async () => {
    const rows = (body: Record<string, unknown> = {}) =>
      editor.post(`${ws}/dashboards/${board}/rows`, { item: 'r1', page_size: 10, ...body })
    const first = await rows()
    expect(first.status, JSON.stringify(first.json)).toBe(200)
    expect(first.json.columns.map((c: { id: string }) => c.id)).toEqual([
      id.provinsi,
      id.lowongan,
      id.tayang,
      id.tautan,
    ])
    expect(first.json).toMatchObject({
      total: 25,
      order: { field: id.tayang, dir: 'DESC' },
      link: id.tautan,
    })
    expect(first.json.reach).toBeUndefined()
    expect(first.json.rows[0]?.[3]).toBe('https://contoh.test/iklan/25')
    // A member may still order it otherwise, and read past the first rows.
    const fewest = await rows({ sort: { field: id.lowongan, dir: 'ASC' } })
    expect(fewest.json.rows[0]?.[1]).toBe(10)
    expect((await rows({ page: 3 })).json.rows).toHaveLength(5)
  })

  it('holds visitors to their columns, the first rows and no search', async () => {
    const asked = await editor.post(`${ws}/dashboards/${board}/request`, { request_note: 'Siap' })
    expect(asked.status, JSON.stringify(asked.json)).toBe(200)
    const waiting = await admin.get('/admin/requests')
    const request = waiting.json.find((r: { content: { id: string } }) => r.content.id === board)
    slug = unique('iklan-').toLowerCase()
    const approved = await admin.post(`/admin/requests/${request.id}/decision`, {
      decision: 'APPROVED',
      slug,
    })
    expect(approved.status, JSON.stringify(approved.json)).toBe(200)

    const shared = await anyone.get(`/public/shares/${slug}`)
    const items = shared.json.bundle.pages[0].items as {
      config: Record<string, unknown>
      layout: { lg: { y: number } }
    }[]
    // The table kept from visitors leaves no hole: what stood below it moves up.
    expect(items.map((i) => [i.config.key, i.layout.lg.y])).toEqual([
      ['t1', 0],
      ['r1', 2],
      ['t2', 12],
    ])
    expect(items[1]?.config.columns).toEqual([id.provinsi, id.tayang, id.tautan])
    expect(items[1]?.config.public_columns).toBeUndefined()
    // A column only members see is not even named on the public page.
    expect(JSON.stringify(shared.json.bundle)).not.toContain('"key":"lowongan"')

    const rows = (body: Record<string, unknown> = {}) =>
      anyone.post(`/public/shares/${slug}/rows`, { item: 'r1', page_size: 10, ...body })
    const first = await rows()
    expect(first.status, JSON.stringify(first.json)).toBe(200)
    expect(first.json.columns.map((c: { id: string }) => c.id)).toEqual([
      id.provinsi,
      id.tayang,
      id.tautan,
    ])
    expect(first.json).toMatchObject({
      total: 25,
      reach: 20,
      sortable: false,
      order: { field: id.tayang, dir: 'DESC' },
      link: id.tautan,
    })
    expect(first.json.rows[0]?.[2]).toBe('https://contoh.test/iklan/25')
    const second = await rows({ page: 2 })
    expect(second.json.rows).toHaveLength(10)
    expect(second.json.rows.at(-1)?.[2]).toBe('https://contoh.test/iklan/6')
    const third = await rows({ page: 3 })
    expect(third.status).toBe(422)
    expect(JSON.stringify(third.json.error.details)).toContain('BEYOND_PUBLIC_ROWS|20')
    // Search is off: neither a search nor another order is read for a visitor.
    const search = await rows({ filters: [{ field: id.provinsi, op: 'IN', values: ['Bali'] }] })
    expect(search.status).toBe(422)
    expect(JSON.stringify(search.json.error.details)).toContain('SEARCH_OFF')
    expect((await rows({ sort: { field: id.tayang, dir: 'ASC' } })).status).toBe(422)
    expect((await anyone.post(`/public/shares/${slug}/rows`, { item: 'r2' })).status).toBe(404)
  })

  it('leads members from the public table to the same dashboard in their workspace', async () => {
    const inside = (client: Client) => client.get(`/public/shares/${slug}/inside`)
    expect((await inside(anyone)).status).toBe(401)
    const member = await inside(editor)
    expect(member.status, JSON.stringify(member.json)).toBe(200)
    expect(member.json).toEqual({ path: `/ruang/${ws.split('/').at(-1)}/dashboard/${board}` })
    const stranger = await signedIn(h)
    const outside = await inside(stranger.client)
    expect(outside.status).toBe(403)
    expect(outside.json.error.details).toEqual([{ field: 'workspace', message: 'NOT_A_MEMBER' }])
    expect((await editor.get('/public/shares/tidak-ada/inside')).status).toBe(404)
  })
})

describe('what a column means, behind its (i)', () => {
  it('reaches visitors only where an editor switched it on, and the formula never', async () => {
    const own = await newDataset(editor)
    await admin.patch(`${ws}/datasets/${own}`, {
      classification_code: 'TERBUKA',
      row_access_code: 'MEMBERS',
    })
    const detail = await editor.get(`${ws}/datasets/${own}`)
    const fields = detail.json.fields.map(
      ({ used_by: _used, ...f }: Record<string, unknown>) => f,
    ) as { id: string; field_key: string }[]
    expect(
      fields.every((f) => (f as { description_public?: boolean }).description_public === false),
    ).toBe(true)
    const described = fields.map((f) =>
      f.field_key === 'sektor'
        ? { ...f, description: 'Lapangan usaha pemberi kerja.', description_public: true }
        : f.field_key === 'provinsi'
          ? { ...f, description: 'Catatan untuk penyunting saja.' }
          : f,
    )
    const saved = await editor.patch(`${ws}/datasets/${own}`, {
      fields: [
        ...described,
        {
          field_key: 'ukuran',
          label: 'Ukuran Lowongan',
          description: 'Besar bila lebih dari 100 orang.',
          description_public: true,
          field_role: 'DIMENSION',
          data_type: 'TEXT',
          formula: "IF([lowongan] > 100, 'Besar', 'Kecil')",
        },
      ],
    })
    expect(saved.status, JSON.stringify(saved.json)).toBe(200)
    const after = (await editor.get(`${ws}/datasets/${own}`)).json.fields as Record<
      string,
      unknown
    >[]
    const byKey = (key: string) => after.find((f) => f.field_key === key) ?? {}
    expect(byKey('sektor').description_public).toBe(true)
    expect(byKey('provinsi').description_public).toBe(false)
    const ids = Object.fromEntries(after.map((f) => [f.field_key, String(f.id)]))

    const made = await editor.post(`${ws}/worksheets`, {
      title: 'Lowongan per Ukuran',
      dataset_id: own,
      chart_type: 'BAR',
      query: { dims: [{ field: ids.ukuran }], measures: [{ field: ids.lowongan, agg: 'SUM' }] },
    })
    expect(made.status, JSON.stringify(made.json)).toBe(201)
    const filter = (key: string, target: string, x: number) => ({
      type: 'FILTER',
      config: { key, control: 'SELECT', targets: [{ dataset: own, field: target }] },
      layout: { lg: { x, y: 0, w: 3, h: 2 } },
    })
    const board = await editor.post(`${ws}/dashboards`, {
      title: unique('Keterangan Kolom '),
      pages: [
        {
          key: 'p1',
          title: 'Ringkasan',
          items: [
            filter('f1', ids.sektor ?? '', 0),
            filter('f2', ids.provinsi ?? '', 3),
            filter('f3', ids.ukuran ?? '', 6),
            {
              type: 'WORKSHEET',
              worksheet_id: made.json.id,
              config: { key: 'c1' },
              layout: place(2, 8),
            },
          ],
        },
      ],
    })
    expect(board.status, JSON.stringify(board.json)).toBe(201)
    const path = `${ws}/dashboards/${board.json.id}`
    // Members read every description, and the editor the formula behind a calculated column.
    const inside = await editor.get(path)
    const insideFields = inside.json.bundle.datasets[own].fields
    expect(insideFields[ids.provinsi ?? ''].description).toBe('Catatan untuk penyunting saja.')
    expect(insideFields[ids.ukuran ?? ''].formula_text).toBe(
      "IF([lowongan] > 100, 'Besar', 'Kecil')",
    )

    expect((await editor.post(`${path}/request`, { request_note: 'Siap tayang' })).status).toBe(200)
    const request = (await admin.get('/admin/requests')).json.find(
      (r: { content: { id: string } }) => r.content.id === board.json.id,
    )
    const slug = unique('keterangan-').toLowerCase()
    const approved = await admin.post(`/admin/requests/${request.id}/decision`, {
      decision: 'APPROVED',
      slug,
    })
    expect(approved.status, JSON.stringify(approved.json)).toBe(200)
    const shared = await anyone.get(`/public/shares/${slug}`)
    expect(shared.status).toBe(200)
    const out = shared.json.bundle.datasets[own].fields
    expect(out[ids.sektor ?? ''].description).toBe('Lapangan usaha pemberi kerja.')
    expect(out[ids.ukuran ?? ''].description).toBe('Besar bila lebih dari 100 orang.')
    expect(out[ids.provinsi ?? ''].description).toBeNull()
    const text = JSON.stringify(shared.json)
    expect(text).not.toContain('Catatan untuk penyunting saja.')
    expect(text).not.toContain('formula_text')
    expect(text).not.toContain('[lowongan]')
  })
})

it('left no unexpected error behind', () => {
  expect(h.errors).toEqual([])
})
