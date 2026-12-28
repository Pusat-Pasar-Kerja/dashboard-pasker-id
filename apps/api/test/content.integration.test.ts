import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'
import { select, selectOne } from '../src/db/tx.js'
import { runRetention } from '../src/maintenance/retention.js'
import {
  addMember,
  Client,
  createHarness,
  createWorkspace,
  signedIn,
  unique,
} from './support/harness.js'

/** From a chart to a page anyone may open, and back. Made-up figures. */
const h = await createHarness()
// Stands in for the built website.
h.config.webDist = join(h.config.storageDir, 'dist')
mkdirSync(h.config.webDist, { recursive: true })
writeFileSync(
  join(h.config.webDist, 'index.html'),
  `<!doctype html><html lang="id"><head><meta name="robots" content="index, follow" />
<meta name="description" content="umum" /><meta property="og:title" content="umum" />
<meta property="og:description" content="umum" /><title>umum</title></head><body></body></html>`,
)
afterAll(async () => {
  await h.services.refresher.idle()
  await h.pool.end()
})

let admin: Client
let editor: Client
let viewer: Client
const anyone = new Client(h)
let ws = ''
let workspaceId = ''
let dataset = ''
let signInAgain = async () => {}
const field: Record<string, string> = {}

const CSV = [
  'provinsi,sektor,bulan,lowongan',
  'Jawa Barat,Industri,2026-01-01,120',
  'Jawa Barat,Jasa,2026-02-01,150',
  'Bali,Jasa,2026-01-01,30',
  'Bali,Industri,2026-02-01,25',
  'Papua,Jasa,2026-02-01,5',
].join('\n')

async function newDataset(client: Client, name = 'Lowongan') {
  const up = await client.upload(`${ws}/uploads`, { name: 'data.csv', data: CSV })
  const made = await client.post(`${ws}/datasets`, {
    name,
    source_label: 'Data Uji',
    source: { kind: 'FILE' },
    upload_id: up.json.upload_id,
    is_people: false,
  })
  expect(made.status, JSON.stringify(made.json)).toBe(201)
  return made.json.dataset_id as string
}

beforeAll(async () => {
  const workspace = await createWorkspace(h.pool)
  ws = `/workspaces/${workspace.code}`
  workspaceId = workspace.id
  const boss = await signedIn(h, { siteAdmin: true, name: 'Admin Uji' })
  admin = boss.client
  const a = await signedIn(h, { name: 'Penyunting Uji' })
  const b = await signedIn(h, { name: 'Pembaca Uji' })
  editor = a.client
  viewer = b.client
  signInAgain = async () => {
    await admin.login(boss.user.email)
    await editor.login(a.user.email)
    await viewer.login(b.user.email)
  }
  await addMember(h.pool, workspace.id, a.user.id, 'EDITOR')
  await addMember(h.pool, workspace.id, b.user.id, 'VIEWER')
  dataset = await newDataset(editor)
  const detail = await editor.get(`${ws}/datasets/${dataset}`)
  for (const f of detail.json.fields) field[f.field_key] = f.id
})

const worksheet = (title = 'Lowongan per Provinsi', extra: Record<string, unknown> = {}) => ({
  title,
  dataset_id: dataset,
  chart_type: 'BAR',
  query: {
    dims: [{ field: field.provinsi }],
    measures: [{ field: field.lowongan, agg: 'SUM' }],
    sort: { by: 'VALUE', dir: 'DESC' },
  },
  ...extra,
})

const place = (x: number, y: number, w: number, hh: number) => ({ lg: { x, y, w, h: hh } })

const dashboard = (chart: string, extra: Record<string, unknown> = {}) => ({
  title: 'Lowongan Kerja',
  description: 'Ringkasan lowongan menurut provinsi.',
  pages: [
    {
      key: 'p1',
      title: 'Ringkasan',
      items: [
        {
          type: 'FILTER',
          config: {
            key: 'f1',
            control: 'SELECT',
            targets: [{ dataset, field: field.sektor }],
            title: 'Sektor',
          },
          layout: place(0, 0, 3, 2),
        },
        {
          type: 'WORKSHEET',
          worksheet_id: chart,
          config: { key: 'c1', click: true },
          layout: place(0, 2, 12, 8),
        },
      ],
    },
  ],
  ...extra,
})

async function made(client: Client, path: string, body: unknown) {
  const res = await client.post(`${ws}/${path}`, body)
  expect(res.status, JSON.stringify(res.json)).toBe(201)
  return res.json
}

const openData = () => admin.patch(`${ws}/datasets/${dataset}`, { classification_code: 'TERBUKA' })
const closeData = () =>
  admin.patch(`${ws}/datasets/${dataset}`, { classification_code: 'TERBATAS' })

describe('charts and dashboards', () => {
  it('saves, answers with filters and clicks, and keeps versions', async () => {
    const chart = await made(editor, 'worksheets', worksheet())
    expect(chart).toMatchObject({ current_version: 1, visibility_code: 'PRIVATE', can_edit: true })
    const page = await made(editor, 'dashboards', dashboard(chart.id))
    const ask = (state: unknown) =>
      editor.post(`${ws}/dashboards/${page.id}/query`, { items: ['c1', 'f1'], state })
    const all = await ask({ filters: {}, clicks: {} })
    expect(all.status, JSON.stringify(all.json)).toBe(200)
    expect(all.json.results.c1.totals).toEqual([330])
    expect(all.json.results.f1.rows.map((r: { d: string[] }) => r.d[0])).toEqual([
      'Industri',
      'Jasa',
    ])
    const services = await ask({ filters: { f1: { values: ['Jasa'] } }, clicks: {} })
    expect(services.json.results.c1.totals).toEqual([185])

    const second = await editor.put(`${ws}/dashboards/${page.id}`, {
      ...dashboard(chart.id, { title: 'Lowongan Kerja 2026' }),
      base_version: 1,
    })
    expect(second.json).toMatchObject({ current_version: 2 })
    const stale = await editor.put(`${ws}/dashboards/${page.id}`, {
      ...dashboard(chart.id),
      base_version: 1,
    })
    expect(stale.status).toBe(409)
    expect(stale.json.error.details[0].message).toMatch(/^NEWER\|/)
    const back = await editor.post(`${ws}/dashboards/${page.id}/restore`, { version: 1 })
    expect(back.json).toMatchObject({ current_version: 3, bundle: { title: 'Lowongan Kerja' } })
    const history = await editor.get(`${ws}/dashboards/${page.id}/revisions`)
    expect(history.json.map((r: { version_number: number }) => r.version_number)).toEqual([3, 2, 1])

    const copy = await editor.post(`${ws}/dashboards/${page.id}/copy`, {})
    expect(copy.json.bundle.title).toBe('Lowongan Kerja (Salinan)')
    expect(copy.json.id).not.toBe(page.id)
    const list = await editor.get(`${ws}/dashboards`)
    expect(list.json.length).toBeGreaterThanOrEqual(2)
    expect(list.json[0].sketch.length).toBe(2)
  })

  it('writes figures of charts into a text, under the filters of its page', async () => {
    const chart = await made(editor, 'worksheets', worksheet('Lowongan di Teks'))
    const only = await made(editor, 'worksheets', worksheet('Hanya untuk Teks'))
    const text = (figures: unknown[]) => ({
      type: 'TEXT',
      config: { key: 't1', text: 'Ada {angka-1} lowongan, terbanyak di {angka-2}.', figures },
      layout: place(0, 10, 12, 2),
    })
    const withText = (figures: unknown[]) => {
      const body = dashboard(chart.id)
      return {
        ...body,
        pages: [{ ...body.pages[0], items: [...body.pages[0]!.items, text(figures)] }],
      }
    }
    const page = await made(
      editor,
      'dashboards',
      withText([
        { id: 1, worksheet_id: chart.id, show: 'VALUE' },
        { id: 2, worksheet_id: only.id, show: 'TOP_NAME' },
      ]),
    )
    const ask = (state: unknown) =>
      editor.post(`${ws}/dashboards/${page.id}/query`, { items: ['t1~1', 't1~2', 't1~7'], state })
    const all = await ask({ filters: {}, clicks: {} })
    expect(all.status, JSON.stringify(all.json)).toBe(200)
    expect(all.json.results['t1~1'].totals).toEqual([330])
    expect(all.json.results['t1~2'].rows[0].d).toEqual(['Jawa Barat'])
    // A figure that is not in the text gets no answer.
    expect(all.json.results['t1~7']).toBeUndefined()
    const services = await ask({ filters: { f1: { values: ['Jasa'] } }, clicks: {} })
    expect(services.json.results['t1~1'].totals).toEqual([185])
    // A click on the chart of the page reaches the text too.
    const bali = await ask({
      filters: {},
      clicks: { c1: { field: field.provinsi, values: ['Bali'] } },
    })
    expect(bali.json.results['t1~1'].totals).toEqual([55])

    // The chart behind a figure travels with the dashboard, also into a content file.
    const detail = await editor.get(`${ws}/dashboards/${page.id}`)
    expect(Object.keys(detail.json.bundle.worksheets).sort()).toEqual([chart.id, only.id].sort())
    const file = await editor.get(`${ws}/dashboards/${page.id}/export`)
    expect(file.status, JSON.stringify(file.json)).toBe(200)
    const titles = Object.values(file.json.worksheets as Record<string, { title: string }>)
    expect(titles.map((w) => w.title).sort()).toEqual(['Hanya untuk Teks', 'Lowongan di Teks'])

    // A chart that only a text uses still holds: it does not go to the trash.
    const gone = await editor.delete(`${ws}/worksheets/${only.id}`)
    expect(gone.status).toBe(409)
    expect(gone.json.error.details[0].message).toMatch(/^IN_USE\|/)
    const charts = await editor.get(`${ws}/worksheets`)
    const parts = charts.json.find((c: { id: string }) => c.id === only.id)?.parts
    expect(Number(parts)).toBe(1)

    // A figure never brings in a chart from somewhere else.
    const foreign = await editor.put(`${ws}/dashboards/${page.id}`, {
      ...withText([{ id: 1, worksheet_id: '999999999', show: 'VALUE' }]),
    })
    expect(foreign.status).toBe(422)
    expect(JSON.stringify(foreign.json)).toContain('UNKNOWN|999999999')
    const twice = await editor.put(`${ws}/dashboards/${page.id}`, {
      ...withText([
        { id: 1, worksheet_id: chart.id, show: 'VALUE' },
        { id: 1, worksheet_id: chart.id, show: 'CHANGE' },
      ]),
    })
    expect(twice.status).toBe(422)
  })

  it('draws a trend per month within one year, and its clicks filter the neighbours', async () => {
    const chart = await made(editor, 'worksheets', worksheet())
    const trend = await made(
      editor,
      'worksheets',
      worksheet('Tren Lowongan', {
        chart_type: 'LINE',
        query: {
          dims: [{ field: field.bulan, grain: 'AUTO' }],
          measures: [{ field: field.lowongan, agg: 'SUM' }],
        },
      }),
    )
    const body = dashboard(chart.id)
    body.pages[0]!.items.push({
      type: 'WORKSHEET',
      worksheet_id: trend.id,
      config: { key: 'c2', click: true },
      layout: place(0, 10, 12, 8),
    })
    const page = await made(editor, 'dashboards', body)
    const ask = (state: unknown) =>
      editor.post(`${ws}/dashboards/${page.id}/query`, { items: ['c1', 'c2'], state })
    const all = await ask({ filters: {}, clicks: {} })
    expect(all.json.results.c2.dims[0]).toMatchObject({ grain: 'MONTH', auto: true })
    expect(all.json.results.c2.rows.map((r: { d: string[] }) => r.d[0])).toEqual([
      '2026-01',
      '2026-02',
    ])
    const click = { field: field.bulan, grain: 'MONTH', values: ['2026-01'] }
    const january = await ask({ filters: {}, clicks: { c2: click } })
    expect(january.json.results.c1.totals).toEqual([150])
    // Only the categories of a chart pick their own grain.
    expect((await ask({ filters: {}, clicks: { c2: { ...click, grain: 'AUTO' } } })).status).toBe(
      422,
    )
    const wrong = await editor.post(
      `${ws}/worksheets`,
      worksheet('Salah', {
        query: {
          dims: [{ field: field.provinsi }],
          measures: [{ field: field.lowongan, agg: 'SUM' }],
          filters: [{ field: field.bulan, grain: 'AUTO', op: 'IN', values: ['2026'] }],
        },
      }),
    )
    expect(wrong.status).toBe(422)
  })

  it('refuses a chart about a field or dataset it may not use', async () => {
    const unknown = await editor.post(
      `${ws}/worksheets`,
      worksheet('Salah', {
        query: { dims: [{ field: '999999' }], measures: [{ field: null }] },
      }),
    )
    expect(unknown.status).toBe(422)
    const other = await createWorkspace(h.pool)
    const elsewhere = await admin.post(`/workspaces/${other.code}/worksheets`, worksheet())
    expect(elsewhere.status).toBe(422)
  })

  it('filters a chart by a column its dataset looks up in another one', async () => {
    const up = await editor.upload(`${ws}/uploads`, {
      name: 'wilayah.csv',
      data: 'provinsi,pulau\nJawa Barat,Jawa\nBali,Bali\nPapua,Papua\n',
    })
    const regions = await made(editor, 'datasets', {
      name: 'Wilayah',
      source_label: 'Data Uji',
      source: { kind: 'FILE' },
      upload_id: up.json.upload_id,
      is_people: false,
    })
    const detail = await editor.get(`${ws}/datasets/${regions.dataset_id}`)
    const island = detail.json.fields.find((f: { field_key: string }) => f.field_key === 'pulau').id
    const chart = await made(editor, 'worksheets', worksheet())
    const body = dashboard(chart.id)
    body.pages[0]!.items[0]!.config.targets = [{ dataset, field: island }]
    const early = await editor.post(`${ws}/dashboards`, body)
    expect(early.json.error.details[0].message).toBe(`UNKNOWN_FIELD|${island}`)

    const link = await editor.post(`${ws}/relations`, {
      left_dataset_id: dataset,
      right_dataset_id: regions.dataset_id,
      left_field: 'provinsi',
      right_field: 'provinsi',
    })
    expect(link.status, JSON.stringify(link.json)).toBe(201)
    const page = await made(editor, 'dashboards', body)
    const java = await editor.post(`${ws}/dashboards/${page.id}/query`, {
      items: ['c1', 'f1'],
      state: { filters: { f1: { values: ['Jawa'] } }, clicks: {} },
    })
    expect(java.json.results.c1.totals).toEqual([270])
    expect(java.json.results.f1.rows.map((r: { d: string[] }) => r.d[0])).toEqual([
      'Bali',
      'Jawa',
      'Papua',
    ])
  })

  it('gives readers the published version only', async () => {
    const chart = await made(editor, 'worksheets', worksheet())
    const page = await made(editor, 'dashboards', dashboard(chart.id))
    expect((await viewer.get(`${ws}/dashboards/${page.id}`)).status).toBe(404)
    expect((await viewer.post(`${ws}/dashboards`, dashboard(chart.id))).status).toBe(403)
    const shown = await editor.post(`${ws}/dashboards/${page.id}/visibility`, {
      visibility: 'USER_ONLY',
    })
    expect(shown.json).toMatchObject({ visibility_code: 'USER_ONLY', published_version: 1 })
    await editor.put(`${ws}/dashboards/${page.id}`, dashboard(chart.id, { title: 'Draf Baru' }))
    const seen = await viewer.get(`${ws}/dashboards/${page.id}`)
    expect(seen.json).toMatchObject({ can_edit: false, bundle: { title: 'Lowongan Kerja' } })
    const figures = await viewer.post(`${ws}/dashboards/${page.id}/query`, { items: ['c1'] })
    expect(figures.json.results.c1.totals).toEqual([330])
    const list = await viewer.get(`${ws}/dashboards`)
    expect(list.json.map((d: { id: string }) => d.id)).toEqual([page.id])
    // Own views are for readers too.
    const view = await viewer.post(`${ws}/dashboards/${page.id}/bookmarks`, {
      name: 'Bali saja',
      state: { filters: { f1: { values: ['Jasa'] } }, clicks: {} },
      is_default: true,
    })
    expect(view.json).toEqual([expect.objectContaining({ name: 'Bali saja', is_default: true })])
  })

  it('tells a story out of charts and dashboards', async () => {
    const chart = await made(editor, 'worksheets', worksheet())
    const page = await made(editor, 'dashboards', dashboard(chart.id))
    const story = await made(editor, 'stories', {
      title: 'Pasar Kerja Awal Tahun',
      slides: [
        { key: 's1', title: 'Pembuka', narrative: 'Lowongan naik.' },
        {
          key: 's2',
          title: 'Sektor Jasa',
          dashboard_id: page.id,
          state: { filters: { f1: { values: ['Jasa'] } }, clicks: {} },
        },
        { key: 's3', worksheet_id: chart.id },
      ],
    })
    const two = await editor.post(`${ws}/stories/${story.id}/query`, {
      slide: 's2',
      items: ['c1'],
      state: { filters: { f1: { values: ['Jasa'] } }, clicks: {} },
    })
    expect(two.status, JSON.stringify(two.json)).toBe(200)
    expect(two.json.results.c1.totals).toEqual([185])
    const used = await editor.delete(`${ws}/dashboards/${page.id}`)
    expect(used.json.error.details[0].message).toBe('IN_USE|Pasar Kerja Awal Tahun')
  })
})

describe('the way to the public', () => {
  it('needs open data and an administrator, and keeps showing the approved version', async () => {
    const chart = await made(editor, 'worksheets', worksheet())
    const page = await made(
      editor,
      'dashboards',
      dashboard(chart.id, { title: `Publik ${unique('A')}` }),
    )
    const path = `${ws}/dashboards/${page.id}`
    const asked = await editor.post(`${path}/request`, { request_note: 'Siap tayang' })
    expect(asked.json.pending).toMatchObject({ version_number: 1 })
    expect((await editor.post(`${path}/publish`, {})).status).toBe(403)
    expect((await editor.get('/admin/requests')).status).toBe(403)

    const waiting = await admin.get('/admin/requests')
    const request = waiting.json.find((r: { content: { id: string } }) => r.content.id === page.id)
    expect(request.blocked_by).toEqual([
      expect.objectContaining({ dataset_id: dataset, classification: 'TERBATAS' }),
    ])
    const decide = (body: unknown) => admin.post(`/admin/requests/${request.id}/decision`, body)
    const blocked = await decide({ decision: 'APPROVED' })
    expect(blocked.status).toBe(409)
    expect(blocked.json.error.details[0].message).toMatch(/^NOT_OPEN\|/)
    expect((await decide({ decision: 'REJECTED' })).status).toBe(422)

    await openData()
    const slug = unique('lowongan-').toLowerCase()
    const approved = await decide({ decision: 'APPROVED', slug })
    expect(approved.status, JSON.stringify(approved.json)).toBe(200)

    const shared = await anyone.get(`/public/shares/${slug}`)
    expect(shared.status, JSON.stringify(shared.json)).toBe(200)
    expect(shared.json).toMatchObject({ kind: 'DASHBOARD', slug })
    expect(JSON.stringify(shared.json)).not.toContain('"name":"Lowongan"')
    const figures = await anyone.post(`/public/shares/${slug}/query`, { items: ['c1'] })
    expect(figures.json.results.c1.totals).toEqual([330])
    const gallery = await anyone.get('/public/gallery')
    expect(gallery.json).toEqual([expect.objectContaining({ slug, sources: ['Data Uji'] })])
    const short = await anyone.get(`/public/short/${shared.json.short_code.toLowerCase()}`)
    expect(short.json).toEqual({ slug })

    // A later draft stays inside until it is approved as well.
    await editor.put(path, dashboard(chart.id, { title: 'Judul Baru' }))
    expect((await anyone.get(`/public/shares/${slug}`)).json.bundle.title).toMatch(/^Publik/)
    const again = await editor.post(`${path}/request`, {})
    const next = await admin.post(`/admin/requests/${again.json.pending.id}/decision`, {
      decision: 'APPROVED',
    })
    expect(next.status, JSON.stringify(next.json)).toBe(200)
    expect((await anyone.get(`/public/shares/${slug}`)).json.bundle.title).toBe('Judul Baru')

    // Editors shape the frame; switching off is for administrators.
    const frame = await editor.patch(`${path}/share`, {
      sizing_code: 'RATIO',
      ratio_width: 16,
      ratio_height: 9,
    })
    expect(frame.json).toMatchObject({ sizing_code: 'RATIO', ratio_width: 16, fit_code: 'SCROLL' })
    // Muat Semua: what is taller than the frame is shrunk, on sites that have the code already.
    const fit = await editor.patch(`${path}/share`, { fit_code: 'FIT' })
    expect(fit.json).toMatchObject({ fit_code: 'FIT' })
    expect((await anyone.get(`/public/shares/${slug}`)).json.sizing).toMatchObject({
      code: 'RATIO',
      fit: 'FIT',
    })
    expect((await editor.patch(`${path}/share`, { fit_code: 'ZOOM' })).status).toBe(422)
    expect((await editor.patch(`${path}/share`, { is_active: false })).status).toBe(403)
    expect((await editor.delete(path)).status).toBe(403)

    const links = await admin.get('/admin/shares')
    const link = links.json.find((l: { slug: string }) => l.slug === slug)
    await admin.patch(`/admin/shares/${link.id}`, { is_listed: false })
    expect((await anyone.get('/public/gallery')).json).toEqual([])
    expect((await anyone.get(`/public/shares/${slug}`)).status).toBe(200)
    await admin.patch(`/admin/shares/${link.id}`, { is_active: false })
    expect((await anyone.get(`/public/shares/${slug}`)).status).toBe(404)
    await admin.patch(`/admin/shares/${link.id}`, { is_active: true })
    expect((await anyone.get(`/public/shares/${slug}`)).status).toBe(200)

    // The main switch closes everything, and so does data that is no longer open.
    await admin.put('/admin/settings', { 'public.enabled': false })
    expect((await anyone.get(`/public/shares/${slug}`)).status).toBe(404)
    await admin.put('/admin/settings', { 'public.enabled': true })
    await admin.patch(`/admin/shares/${link.id}`, { is_listed: true })
    const listed = async () => (await anyone.get('/public/gallery')).json.length
    expect(await listed()).toBe(1)
    await closeData()
    expect((await anyone.get(`/public/shares/${slug}`)).status).toBe(404)
    expect((await anyone.post(`/public/shares/${slug}/query`, { items: ['c1'] })).status).toBe(404)
    expect((await anyone.get(`/public/short/${shared.json.short_code}`)).status).toBe(404)
    expect((await anyone.raw(`/page/lihat/${slug}`)).status).toBe(404)
    expect(await listed()).toBe(0)
    await openData()
    expect((await anyone.get(`/public/shares/${slug}`)).status).toBe(200)
    expect(await listed()).toBe(1)
    await admin.patch(`/admin/shares/${link.id}`, { is_active: false })
  })

  it('opens the whole list behind a top chart, only where the chart offers it', async () => {
    const own = await newDataset(editor, 'Daftar')
    const detail = await editor.get(`${ws}/datasets/${own}`)
    const id: Record<string, string> = Object.fromEntries(
      detail.json.fields.map((f: { field_key: string; id: string }) => [f.field_key, f.id]),
    )
    const query = (limit?: unknown) => ({
      dims: [{ field: id.provinsi }],
      measures: [{ field: id.lowongan, agg: 'SUM' }],
      sort: { by: 'VALUE', dir: 'DESC' },
      ...(limit ? { limit } : {}),
    })
    const chart = (title: string, extra: Record<string, unknown>) =>
      made(editor, 'worksheets', worksheet(title, { dataset_id: own, ...extra }))
    const top = await chart('Provinsi Teratas', { query: query({ count: 1 }) })
    const all = await chart('Semua Provinsi', { query: query() })
    const off = await chart('Tanpa Daftar', {
      query: query({ count: 1 }),
      style: { see_all: false },
    })
    const charts = [top, all, off].map((c, i) => ({
      type: 'WORKSHEET',
      worksheet_id: c.id,
      config: { key: `c${i + 1}` },
      layout: place(0, 2 + i * 8, 12, 8),
    }))
    const page = await made(editor, 'dashboards', {
      title: unique('Daftar '),
      pages: [
        {
          key: 'p1',
          title: 'Ringkasan',
          items: [
            {
              type: 'FILTER',
              config: {
                key: 'f1',
                control: 'SELECT',
                targets: [{ dataset: own, field: id.sektor }],
                title: 'Sektor',
              },
              layout: place(0, 0, 3, 2),
            },
            ...charts,
          ],
        },
      ],
    })
    const path = `${ws}/dashboards/${page.id}`
    const inside = await editor.post(`${path}/list`, { item: 'c1' })
    expect(inside.status, JSON.stringify(inside.json)).toBe(200)
    expect(inside.json.rows).toEqual([
      { r: 1, d: ['Jawa Barat'], m: [270] },
      { r: 2, d: ['Bali'], m: [55] },
      { r: 3, d: ['Papua'], m: [5] },
    ])
    // The page's filters reach the list as they reach the chart.
    const services = await editor.post(`${path}/list`, {
      item: 'c1',
      state: { filters: { f1: { values: ['Jasa'] } }, clicks: {} },
      search: 'a',
    })
    expect(services.json.rows.map((r: { m: number[] }) => r.m[0])).toEqual([150, 30, 5])
    for (const item of ['c2', 'c3', 'f1', 'tidak-ada']) {
      expect((await editor.post(`${path}/list`, { item })).status, item).toBe(404)
    }
    const long = await editor.post(`${path}/list`, { item: 'c1', search: 'x'.repeat(101) })
    expect(long.status).toBe(422)
    for (const page of [0, 1.5, 'dua']) {
      expect((await editor.post(`${path}/list`, { item: 'c1', page })).status, `${page}`).toBe(422)
    }
    // The chart's own switches are checked again: "Lihat Semua" and the figures it writes.
    for (const style of [
      { see_all: 'ya' },
      { measure_labels: ['ya'] },
      { measure_labels: Array.from({ length: 13 }, () => true) },
    ]) {
      const wrong = await editor.post(`${ws}/worksheets`, worksheet('Salah', { style }))
      expect(wrong.status, JSON.stringify(style)).toBe(422)
    }
    // A reader of the workspace sees only what was published for readers.
    expect((await viewer.post(`${path}/list`, { item: 'c1' })).status).toBe(404)

    await admin.patch(`${ws}/datasets/${own}`, { classification_code: 'TERBUKA' })
    const slug = unique('daftar-').toLowerCase()
    const published = await admin.post(`${path}/publish`, { slug })
    expect(published.status, JSON.stringify(published.json)).toBe(200)
    const visit = (body: unknown) => anyone.post(`/public/shares/${slug}/list`, body)
    const found = await visit({ item: 'c1', search: 'BAL' })
    expect(found.status, JSON.stringify(found.json)).toBe(200)
    expect(found.json).toMatchObject({ rows: [{ r: 2, d: ['Bali'], m: [55] }], members: 3 })
    for (const item of ['c2', 'c3', 'f1']) expect((await visit({ item })).status, item).toBe(404)
    // A made-up choice answers "no data", as the chart does.
    const madeUp = await visit({ item: 'c1', state: { filters: { f1: { values: ['Rahasia'] } } } })
    expect(madeUp.json).toMatchObject({ rows: [], total: 0 })
    // A draft that is not approved yet stays inside.
    await editor.put(path, {
      title: 'Draf',
      pages: [{ key: 'p1', title: 'Ringkasan', items: [{ ...charts[0], worksheet_id: all.id }] }],
    })
    expect((await visit({ item: 'c1' })).status).toBe(200)
    await admin.patch(`${ws}/datasets/${own}`, { classification_code: 'TERBATAS' })
    expect((await visit({ item: 'c1' })).status).toBe(404)
    expect((await anyone.post('/public/shares/tidak-ada/list', { item: 'c1' })).status).toBe(404)

    // A chart that is still being composed, for editors only.
    const draft = await editor.post(`${ws}/query/list`, {
      dataset_id: own,
      query: query({ count: 1 }),
      page: 2,
    })
    expect(draft.json).toMatchObject({ page: 1, total: 3, page_size: 50 })
    expect(
      (await viewer.post(`${ws}/query/list`, { dataset_id: own, query: query({ count: 1 }) }))
        .status,
    ).toBe(403)
  })

  it('asks for the version that was saved, also when its data was opened afterwards', async () => {
    await closeData()
    const chart = await made(editor, 'worksheets', worksheet())
    const page = await made(editor, 'dashboards', dashboard(chart.id))
    const story = await made(editor, 'stories', {
      title: unique('Cerita '),
      slides: [
        { key: 's1', title: 'Pembuka', narrative: 'Lowongan naik.', dashboard_id: page.id },
        { key: 's2', worksheet_id: chart.id },
      ],
    })
    await openData()
    for (const path of [`worksheets/${chart.id}`, `dashboards/${page.id}`, `stories/${story.id}`]) {
      const asked = await editor.post(`${ws}/${path}/request`, {})
      expect(asked.json.pending, path).toMatchObject({ version_number: 1 })
      expect((await editor.delete(`${ws}/${path}/request`)).status, path).toBe(200)
    }
    // What readers do see still makes a new version.
    await editor.put(`${ws}/worksheets/${chart.id}`, worksheet('Judul Lain'))
    const changed = await editor.post(`${ws}/stories/${story.id}/request`, {})
    expect(changed.json.pending).toMatchObject({ version_number: 2 })
    await editor.delete(`${ws}/stories/${story.id}/request`)
  })

  it('keeps names and formulas as they were approved', async () => {
    const data = await newDataset(editor, 'Rumus')
    const path = `${ws}/datasets/${data}`
    const plain = (fields: Record<string, unknown>[]) =>
      fields.map(({ used_by: _used, ...rest }) => rest)
    const save = async (formula: string, label: string) => {
      const before = plain((await editor.get(path)).json.fields)
      const fields = before
        .filter((f) => f.field_key !== 'hitung')
        .concat({
          ...before.find((f) => f.field_key === 'hitung'),
          field_key: 'hitung',
          label,
          field_role: 'MEASURE',
          data_type: 'DECIMAL',
          formula,
        })
      const res = await editor.patch(path, { fields })
      expect(res.status, JSON.stringify(res.json)).toBe(200)
      return res.json.dataset.fields.find((f: { field_key: string }) => f.field_key === 'hitung')
        .id as string
    }
    const id = await save('SUM([lowongan])', 'Jumlah')
    const chart = await made(
      editor,
      'worksheets',
      worksheet('Rumus', {
        dataset_id: data,
        chart_type: 'KPI',
        query: { measures: [{ field: id }] },
      }),
    )
    const chartPath = `${ws}/worksheets/${chart.id}`
    expect(JSON.stringify((await editor.get(chartPath)).json.bundle)).not.toContain('"formula"')
    await admin.patch(path, { classification_code: 'TERBUKA' })
    const slug = unique('rumus-').toLowerCase()
    expect((await admin.post(`${chartPath}/publish`, { slug })).status).toBe(200)
    const seen = async () => {
      const page = await anyone.get(`/public/shares/${slug}`)
      expect(JSON.stringify(page.json)).not.toContain('"formula"')
      const { grafik } = (await anyone.post(`/public/shares/${slug}/query`, { items: ['grafik'] }))
        .json.results
      return [grafik.measures[0].label, grafik.totals[0]]
    }
    expect(await seen()).toEqual(['Jumlah', 330])

    // An editor changes both; visitors see it only after the next approval.
    expect(await save('SUM([lowongan]) * 2', 'Dua Kali')).toBe(id)
    expect(await seen()).toEqual(['Jumlah', 330])
    const draft = await editor.post(`${ws}/query`, {
      dataset_id: data,
      query: { measures: [{ field: id }] },
    })
    expect(draft.json.result.totals).toEqual([660])
    await editor.put(chartPath, {
      ...worksheet('Rumus', {
        dataset_id: data,
        chart_type: 'KPI',
        query: { measures: [{ field: id }] },
      }),
    })
    const asked = await editor.post(`${chartPath}/request`, {})
    await admin.post(`/admin/requests/${asked.json.pending.id}/decision`, { decision: 'APPROVED' })
    expect(await seen()).toEqual(['Dua Kali', 660])
  })

  it('offers a new version when only a description underneath changed', async () => {
    const data = await newDataset(editor, 'Keterangan')
    const path = `${ws}/datasets/${data}`
    const fields = ((await editor.get(path)).json.fields as Record<string, unknown>[]).map(
      ({ used_by: _used, ...rest }) => rest,
    )
    const id = (key: string) => String(fields.find((f) => f.field_key === key)?.id)
    const chart = await made(
      editor,
      'worksheets',
      worksheet('Keterangan', {
        dataset_id: data,
        query: {
          dims: [{ field: id('provinsi') }],
          measures: [{ field: id('lowongan'), agg: 'SUM' }],
        },
      }),
    )
    const chartPath = `${ws}/worksheets/${chart.id}`
    await admin.patch(path, { classification_code: 'TERBUKA' })
    const slug = unique('keterangan-').toLowerCase()
    expect((await admin.post(`${chartPath}/publish`, { slug })).status).toBe(200)
    const shown = async () => JSON.stringify((await anyone.get(`/public/shares/${slug}`)).json)
    expect((await editor.get(chartPath)).json.changed_since_version).toBe(false)

    // Only the column changes: it gets a description for readers, the chart stays as it was.
    const changed = await editor.patch(path, {
      fields: fields.map((f) =>
        f.field_key === 'provinsi'
          ? { ...f, description: 'Provinsi tempat kerja.', description_public: true }
          : f,
      ),
    })
    expect(changed.status, JSON.stringify(changed.json)).toBe(200)
    const before = (await editor.get(chartPath)).json
    expect(before.changed_since_version).toBe(true)
    expect((await viewer.get(chartPath)).json.changed_since_version).toBe(false)
    expect(await shown()).not.toContain('Provinsi tempat kerja.')

    const asked = await editor.post(`${chartPath}/request`, {})
    expect(asked.status, JSON.stringify(asked.json)).toBe(200)
    expect(asked.json.pending.version_number).toBe(before.current_version + 1)
    await admin.post(`/admin/requests/${asked.json.pending.id}/decision`, { decision: 'APPROVED' })
    expect(await shown()).toContain('Provinsi tempat kerja.')
    expect((await editor.get(chartPath)).json.changed_since_version).toBe(false)
  })

  it('looks behind a relation: closed data does not come along with open data', async () => {
    const left = await newDataset(editor, 'Kiri')
    const up = await editor.upload(`${ws}/uploads`, {
      name: 'wilayah.csv',
      data: 'provinsi,pulau\nJawa Barat,Jawa\nBali,Bali\nPapua,Papua',
    })
    const right = (
      await editor.post(`${ws}/datasets`, {
        name: 'Wilayah Tertutup',
        source_label: 'Data Uji',
        source: { kind: 'FILE' },
        upload_id: up.json.upload_id,
        is_people: false,
      })
    ).json.dataset_id
    const joined = await editor.post(`${ws}/relations`, {
      left_dataset_id: left,
      right_dataset_id: right,
      left_field: 'provinsi',
      right_field: 'provinsi',
    })
    expect(joined.status, JSON.stringify(joined.json)).toBe(201)
    const pulau = (await editor.get(`${ws}/datasets/${right}`)).json.fields.find(
      (f: { field_key: string }) => f.field_key === 'pulau',
    ).id
    const chart = await made(
      editor,
      'worksheets',
      worksheet('Pulau', {
        dataset_id: left,
        query: { dims: [{ field: pulau }], measures: [{ field: null }] },
      }),
    )
    await admin.patch(`${ws}/datasets/${left}`, { classification_code: 'TERBUKA' })
    const slug = unique('pulau-').toLowerCase()
    const publish = () => admin.post(`${ws}/worksheets/${chart.id}/publish`, { slug })
    const refused = await publish()
    expect(refused.status).toBe(409)
    expect(refused.json.error.details).toEqual([
      { field: 'classification', message: 'NOT_OPEN|Wilayah Tertutup' },
    ])
    await admin.patch(`${ws}/datasets/${right}`, { classification_code: 'TERBUKA' })
    expect((await publish()).status).toBe(200)
    expect((await anyone.get(`/public/shares/${slug}`)).status).toBe(200)
    await admin.patch(`${ws}/datasets/${right}`, { classification_code: 'TERBATAS' })
    expect((await anyone.get(`/public/shares/${slug}`)).status).toBe(404)
  })

  it('answers made-up choices with "no data", and counts made-up websites together', async () => {
    const chart = await made(editor, 'worksheets', worksheet())
    const page = await made(editor, 'dashboards', dashboard(chart.id))
    const slug = unique('pilihan-').toLowerCase()
    const live = await admin.post(`${ws}/dashboards/${page.id}/publish`, { slug })
    expect(live.status, JSON.stringify(live.json)).toBe(200)
    const ask = async (f1: unknown) =>
      (
        await anyone.post(`/public/shares/${slug}/query`, {
          items: ['c1'],
          state: { filters: { f1 }, clicks: {} },
        })
      ).json.results.c1
    expect((await ask({ values: ['Jasa'] })).totals).toEqual([185])
    expect((await ask({ values: ['Jasa', 'Karangan'] })).totals).toEqual([185])
    const none = await ask({ values: ['Karangan Satu'] })
    expect(none.rows).toEqual([])
    expect(await ask({ values: ['Karangan Dua'] })).toEqual(none)

    const large = await anyone.post(`/public/shares/${slug}/query`, {
      items: ['c1'],
      state: { filters: { f1: { values: ['x'.repeat(70_000)] } }, clicks: {} },
    })
    expect(large.status).toBe(413)

    for (const host of ['satu.jahat.test', 'dua.jahat.test', 'paskerid.kemnaker.go.id']) {
      await anyone.post(`/public/shares/${slug}/event`, { event: 'VIEW', host })
    }
    const hosts = await select<{ origin_host: string; view_count: number }>(
      h.pool,
      `SELECT u.origin_host, u.view_count FROM usage_daily u
         JOIN share_links s ON s.id = u.share_link_id WHERE s.slug = ? ORDER BY u.origin_host`,
      [slug],
    )
    expect(hosts.map((r) => [r.origin_host, Number(r.view_count)])).toEqual([
      ['lainnya', 2],
      ['paskerid.kemnaker.go.id', 1],
    ])
  })

  it('closes on its end date, also while the page is still remembered', async () => {
    const chart = await made(editor, 'worksheets', worksheet())
    const slug = unique('berakhir-').toLowerCase()
    const live = await admin.post(`${ws}/worksheets/${chart.id}/publish`, { slug })
    expect(live.status, JSON.stringify(live.json)).toBe(200)
    const { share } = (await admin.get(`${ws}/worksheets/${chart.id}`)).json
    const listed = async () =>
      JSON.stringify((await anyone.get('/public/gallery')).json).includes(slug)

    await h.pool.execute(
      'UPDATE share_links SET expires_at = UTC_TIMESTAMP(3) + INTERVAL 1500000 MICROSECOND WHERE id = ?',
      [share.id],
    )
    // Any change by an administrator makes the application read the link again.
    expect((await admin.patch(`/admin/shares/${share.id}`, { is_listed: true })).status).toBe(200)
    expect((await anyone.get(`/public/shares/${slug}`)).status).toBe(200)
    expect(await listed()).toBe(true)

    await new Promise((done) => setTimeout(done, 1700))
    expect((await anyone.get(`/public/shares/${slug}`)).status).toBe(404)
    expect((await anyone.raw(`/page/lihat/${slug}`)).status).toBe(404)
    const figures = await anyone.post(`/public/shares/${slug}/query`, {
      items: ['grafik'],
      state: { filters: {}, clicks: {} },
    })
    expect(figures.status).toBe(404)
    expect(await listed()).toBe(false)
  })

  it('serves the page with its own title, and only to the websites on the list', async () => {
    const chart = await made(editor, 'worksheets', worksheet('Grafik "A" & <B>'))
    const slug = unique('grafik-').toLowerCase()
    const live = await admin.post(`${ws}/worksheets/${chart.id}/publish`, { slug })
    expect(live.status, JSON.stringify(live.json)).toBe(200)

    const page = await anyone.raw(`/page/lihat/${slug}`)
    expect(page.status).toBe(200)
    expect(page.text).toContain(
      '<title>Grafik &quot;A&quot; &amp; &lt;B&gt; · DashBoard oleh Pasker ID',
    )
    expect(page.headers.get('x-frame-options')).toBe('DENY')
    expect(page.headers.get('content-security-policy')).toContain("frame-ancestors 'none'")

    const embed = await anyone.raw(`/page/embed/${slug}`)
    expect(embed.headers.get('x-frame-options')).toBeNull()
    expect(embed.headers.get('content-security-policy')).toContain(
      "frame-ancestors 'self' https://paskerid.kemnaker.go.id https://*.kemnaker.go.id;",
    )
    const { share } = (await admin.get(`${ws}/worksheets/${chart.id}`)).json
    await admin.patch(`/admin/shares/${share.id}`, {
      allowed_origins: ['https://mitra.contoh.id/'],
    })
    const own = await anyone.raw(`/page/embed/${slug}`)
    expect(own.headers.get('content-security-policy')).toContain(
      "frame-ancestors 'self' https://mitra.contoh.id;",
    )

    const short = await anyone.raw(`/page/s/${share.short_code}`)
    expect(short.status).toBe(302)
    expect(short.headers.get('location')).toBe(`${h.config.siteUrl}lihat/${slug}`)
    const gone = await anyone.raw('/page/lihat/tidak-ada')
    expect(gone.status).toBe(404)
    expect(gone.text).toContain('noindex')
    const map = await anyone.raw('/page/sitemap.xml')
    expect(map.text).toContain(`/lihat/${slug}`)

    for (const event of ['VIEW', 'VIEW', 'DOWNLOAD']) {
      const res = await anyone.raw(`/api/v1/public/shares/${slug}/event`, {
        method: 'POST',
        body: { event, host: 'mitra.contoh.id' },
      })
      expect(res.status).toBe(204)
    }
    const counted = await selectOne<{ view_count: number; download_count: number }>(
      h.pool,
      'SELECT view_count, download_count FROM usage_daily WHERE share_link_id = ?',
      [share.id],
    )
    expect(counted).toMatchObject({ view_count: 2, download_count: 1 })
  })

  it('returns a rejected request with the reason', async () => {
    const chart = await made(editor, 'worksheets', worksheet())
    const path = `${ws}/worksheets/${chart.id}`
    const asked = await editor.post(`${path}/request`, {})
    await admin.post(`/admin/requests/${asked.json.pending.id}/decision`, {
      decision: 'REJECTED',
      decision_note: 'Judulnya belum jelas.',
    })
    expect((await editor.get(path)).json).toMatchObject({
      pending: null,
      rejected: { decision_note: 'Judulnya belum jelas.' },
      visibility_code: 'PRIVATE',
    })
    const done = await admin.get('/admin/requests?status=DONE')
    expect(done.json[0]).toMatchObject({ status_code: 'REJECTED' })
  })
})

describe('pictures and the trash', () => {
  it('redraws pictures, shows them publicly only when a public page uses them', async () => {
    const png = await sharp({
      create: { width: 40, height: 20, channels: 3, background: '#1f6cbc' },
    })
      .png()
      .toBuffer()
    const up = await editor.upload(
      `${ws}/files`,
      { name: 'spanduk.png', data: png },
      { kind: 'BANNER', alt: 'Spanduk' },
    )
    expect(up.status, JSON.stringify(up.json)).toBe(201)
    expect(up.json).toMatchObject({ mime_type: 'image/webp', alt_text: 'Spanduk' })
    const fake = await editor.upload(`${ws}/files`, { name: 'x.png', data: '<svg onload=1>' })
    expect(fake.status).toBe(415)

    const chart = await made(editor, 'worksheets', worksheet())
    const page = await made(
      editor,
      'dashboards',
      dashboard(chart.id, { banner_file_id: up.json.id }),
    )
    const slug = unique('spanduk-').toLowerCase()
    await admin.post(`${ws}/dashboards/${page.id}/publish`, { slug })
    const seen = await anyone.raw(`/api/v1/public/shares/${slug}/files/${up.json.id}`)
    expect(seen.status).toBe(200)
    expect(seen.headers.get('content-type')).toBe('image/webp')
    expect(seen.headers.get('cache-control')).toContain('public')
    const other = await editor.upload(`${ws}/files`, { name: 'lain.png', data: png })
    expect((await anyone.raw(`/api/v1/public/shares/${slug}/files/${other.json.id}`)).status).toBe(
      404,
    )
    expect((await anyone.raw(`/api/v1${ws}/files/${up.json.id}`)).status).toBe(401)
    expect((await viewer.raw(`/api/v1${ws}/files/${up.json.id}`)).status).toBe(200)
    const used = await editor.delete(`${ws}/files/${up.json.id}`)
    expect(used.json.error.details[0].message).toMatch(/^IN_USE\|/)
    expect((await editor.delete(`${ws}/files/${other.json.id}`)).status).toBe(204)
  })

  it('brings deleted things back, or removes them for good in the right order', async () => {
    const data = await newDataset(editor, 'Sementara')
    const chart = await made(
      editor,
      'worksheets',
      worksheet('Sementara', {
        dataset_id: data,
        query: { measures: [{ field: null }] },
        chart_type: 'KPI',
      }),
    )
    const page = await made(
      editor,
      'dashboards',
      dashboard(chart.id, {
        pages: [
          {
            key: 'p1',
            title: 'Satu',
            items: [
              {
                type: 'WORKSHEET',
                worksheet_id: chart.id,
                config: { key: 'c1' },
                layout: place(0, 0, 6, 6),
              },
            ],
          },
        ],
      }),
    )
    expect((await editor.delete(`${ws}/datasets/${data}`)).json.error.details[0].message).toBe(
      'IN_USE|Sementara',
    )
    expect((await editor.delete(`${ws}/worksheets/${chart.id}`)).status).toBe(409)
    for (const path of [`dashboards/${page.id}`, `worksheets/${chart.id}`, `datasets/${data}`]) {
      const res = await editor.delete(`${ws}/${path}`)
      expect(res.status, JSON.stringify(res.json)).toBe(204)
    }
    const trash = await editor.get(`${ws}/trash`)
    expect(
      trash.json
        .slice(0, 3)
        .map((t: { kind: string }) => t.kind)
        .sort(),
    ).toEqual(['DASHBOARD', 'DATASET', 'WORKSHEET'])
    const early = await editor.post(`${ws}/trash/dashboard/${page.id}/restore`)
    expect(early.json.error.details[0].message).toBe('IN_TRASH|Sementara')
    for (const path of [`dataset/${data}`, `worksheet/${chart.id}`, `dashboard/${page.id}`]) {
      const res = await editor.post(`${ws}/trash/${path}/restore`)
      expect(res.status, JSON.stringify(res.json)).toBe(200)
    }
    const again = await editor.post(`${ws}/dashboards/${page.id}/query`, { items: ['c1'] })
    expect(again.json.results.c1.totals).toEqual([5])

    for (const path of [`dashboards/${page.id}`, `worksheets/${chart.id}`, `datasets/${data}`]) {
      await editor.delete(`${ws}/${path}`)
    }
    expect((await editor.delete(`${ws}/trash/dataset/${data}`)).status).toBe(403)
    const needed = await admin.delete(`${ws}/trash/dataset/${data}`)
    expect(needed.json.error.details[0].message).toBe('STILL_USED')

    // The daily clean-up finds the order by itself, and only after the waiting time.
    const settings = await h.settings.get()
    const now = new Date(Date.now() + 31 * 86_400_000)
    const dry = await runRetention(h.pool, h.services.storage, settings, { dryRun: true })
    expect(dry.trash_purged).toBe(0)
    const report = await runRetention(h.pool, h.services.storage, settings, { now })
    expect(report.trash_purged).toBeGreaterThanOrEqual(3)
    expect(await select(h.pool, 'SELECT id FROM datasets WHERE id = ?', [data])).toEqual([])
    // A month later every sign-in has ended too.
    expect(report.sessions_removed).toBeGreaterThanOrEqual(3)
    await signInAgain()
    expect((await editor.get(`${ws}/trash`)).json).toEqual([])
  })
})

describe('accounts and workspaces', () => {
  it('lets administrators arrange people, and only the Admin Utama other administrators', async () => {
    const head = (await signedIn(h, { superAdmin: true })).client
    const person = await admin.post('/admin/users', {
      email: `${unique('p').toLowerCase()}@test.invalid`,
      display_name: 'Orang Baru',
      workspace_id: workspaceId,
      workspace_role: 'VIEWER',
    })
    expect(person.status, JSON.stringify(person.json)).toBe(201)
    expect(person.json.temporary_password).toHaveLength(20)
    expect(person.json.user.workspaces).toEqual([expect.objectContaining({ role_code: 'VIEWER' })])
    const id = person.json.user.id
    expect((await admin.patch(`/admin/users/${id}`, { system_role: 'ADMIN' })).status).toBe(403)
    expect((await head.patch(`/admin/users/${id}`, { system_role: 'ADMIN' })).json).toMatchObject({
      system_role: 'ADMIN',
    })
    expect((await admin.patch(`/admin/users/${id}`, { display_name: 'X' })).status).toBe(403)
    await head.patch(`/admin/users/${id}`, { system_role: 'NONE' })
    const off = await admin.delete(`${ws}/members/${id}`)
    expect(off.json.some((m: { user: { id: string } }) => m.user.id === id)).toBe(false)
    const history = await admin.get(`/admin/users/${id}/history`)
    expect(history.json.erasable).toBe(true)
    expect((await admin.delete(`/admin/users/${id}`)).json).toEqual({ mode: 'REMOVED' })
    expect((await editor.get('/admin/users')).status).toBe(403)
  })

  it('creates, renames, archives and removes a workspace', async () => {
    const code = unique('BARU')
    const made = await admin.post('/admin/workspaces', { workspace_code: code, name: 'Baru' })
    expect(made.status, JSON.stringify(made.json)).toBe(201)
    const id = made.json.id
    expect(
      (await admin.post('/admin/workspaces', { workspace_code: code, name: 'X' })).status,
    ).toBe(409)
    const archived = await admin.patch(`/admin/workspaces/${id}`, { is_archived: true })
    expect(archived.json).toMatchObject({ is_archived: true, role_code: 'VIEWER' })
    expect((await admin.post(`/workspaces/${code}/stories`, {})).status).toBe(403)
    expect((await admin.delete(`/admin/workspaces/${id}`)).status).toBe(204)
    const full = await admin.delete(`/admin/workspaces/${workspaceId}`)
    expect(full.json.error.details[0].message).toBe('NOT_EMPTY')
    const list = await editor.get('/workspaces')
    expect(list.json).toEqual([expect.objectContaining({ role_code: 'EDITOR' })])
  })

  it('writes down what happened, in words', async () => {
    const log = await admin.get('/admin/audit-logs?entity_type=dashboard&page_size=50')
    expect(log.status).toBe(200)
    expect(log.json.total).toBeGreaterThan(5)
    const actions = new Set(log.json.data.map((e: { action_code: string }) => e.action_code))
    expect(actions.has('CREATE')).toBe(true)
    expect(log.json.data.every((e: { entity_label: string | null }) => e.entity_label)).toBe(true)
    expect((await viewer.get('/admin/audit-logs')).status).toBe(403)
  })
})

it('left no unexpected error behind', () => {
  expect(h.errors).toEqual([])
})
