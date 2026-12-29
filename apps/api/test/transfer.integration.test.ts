import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { existsSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'
import { parseJson, select } from '../src/db/tx.js'
import {
  addMember,
  createHarness,
  createWorkspace,
  signedIn,
  type Client,
} from './support/harness.js'

/**
 * "Unduh Berkas" in one workspace and "Impor dari Berkas" in another, with the same made-up
 * datasets on both sides, as dashboards made on a laptop go to the server.
 */
const h = await createHarness()
afterAll(async () => {
  await h.services.refresher.idle()
  await h.pool.end()
})

const OPENINGS = 'Lowongan Uji Berkas'
const REGIONS = 'Wilayah Uji Berkas'
const CSV = [
  'provinsi,sektor,bulan,lowongan',
  'Jawa Barat,Industri,2026-01-01,120',
  'Jawa Barat,Jasa,2026-02-01,150',
  'Bali,Jasa,2026-01-01,30',
  'Bali,Industri,2026-02-01,25',
  'Papua,Jasa,2026-02-01,5',
].join('\n')
const ISLANDS = 'provinsi,pulau\nJawa Barat,Jawa\nBali,Bali\nPapua,Papua\n'

interface Space {
  path: string
  id: string
  openings: string
  regions: string
  /** field_key -> id, of the openings and of the regions. */
  of: { openings: Record<string, string>; regions: Record<string, string> }
}

type Part = Record<string, unknown> & { pages: { items: Record<string, unknown>[] }[] }
type FileJson = Record<string, unknown> & {
  datasets: Record<string, { name: string; fields: Record<string, { formula?: string }> }>
  worksheets: Record<string, unknown>
  dashboards: Record<string, Part>
  pictures: Record<string, { name: string; data: string | null }>
}

let editor: Client
let viewer: Client
let editorId = ''
let viewerId = ''
let from: Space
let into: Space
let file: FileJson
const ids = { story: '', dashboard: '', banner: '' }

async function made(path: string, body: unknown) {
  const res = await editor.post(path, body)
  expect(res.status, JSON.stringify(res.json)).toBe(201)
  return res.json
}

async function addDataset(path: string, name: string, data: string, average = false) {
  const up = await editor.upload(`${path}/uploads`, { name: 'data.csv', data })
  const { dataset_id: id } = await made(`${path}/datasets`, {
    name,
    source_label: 'Data Uji',
    source: { kind: 'FILE' },
    upload_id: up.json.upload_id,
    is_people: false,
  })
  if (average) {
    const fields = (await editor.get(`${path}/datasets/${id}`)).json.fields.map(
      ({ used_by: _used, ...field }: Record<string, unknown>) => field,
    )
    const saved = await editor.patch(`${path}/datasets/${id}`, {
      fields: [
        ...fields,
        {
          field_key: 'rata',
          label: 'Rata-Rata Lowongan',
          field_role: 'MEASURE',
          data_type: 'DECIMAL',
          formula: 'SUM([lowongan]) / COUNT()',
        },
      ],
    })
    expect(saved.status, JSON.stringify(saved.json)).toBe(200)
  }
  return id as string
}

async function link(path: string, left: string, right: string) {
  const res = await editor.post(`${path}/relations`, {
    left_dataset_id: left,
    right_dataset_id: right,
    left_field: 'provinsi',
    right_field: 'provinsi',
  })
  expect(res.status, JSON.stringify(res.json)).toBe(201)
}

const keysOf = async (path: string, id: string) =>
  Object.fromEntries(
    (await editor.get(`${path}/datasets/${id}`)).json.fields.map(
      (f: { field_key: string; id: string }) => [f.field_key, f.id],
    ),
  ) as Record<string, string>

/** A workspace with both datasets, linked by province; `rata` is the calculated column. */
async function workspaceWithData(average = true): Promise<Space> {
  const workspace = await createWorkspace(h.pool)
  const path = `/workspaces/${workspace.code}`
  await addMember(h.pool, workspace.id, editorId, 'EDITOR')
  await addMember(h.pool, workspace.id, viewerId, 'VIEWER')
  const openings = await addDataset(path, OPENINGS, CSV, average)
  const regions = await addDataset(path, REGIONS, ISLANDS)
  await link(path, openings, regions)
  return {
    path,
    id: workspace.id,
    openings,
    regions,
    of: { openings: await keysOf(path, openings), regions: await keysOf(path, regions) },
  }
}

const place = (x: number, y: number, w: number, hh: number) => ({ lg: { x, y, w, h: hh } })
const request = (more: Record<string, unknown> = {}) => ({
  file_name: 'cerita.json',
  text: JSON.stringify(file),
  ...more,
})
/** The parts of a file that may differ between two downloads: the time and the picture bytes. */
const comparable = (value: FileJson) => ({
  ...value,
  exported_at: null,
  pictures: Object.fromEntries(
    Object.entries(value.pictures).map(([key, picture]) => [
      key,
      { ...picture, data: typeof picture.data },
    ]),
  ),
})
const byName = (datasets: { name: string; chosen: string | null }[]) =>
  Object.fromEntries(datasets.map((d) => [d.name, d.chosen]))

beforeAll(async () => {
  const a = await signedIn(h, { name: 'Penyunting Uji' })
  const b = await signedIn(h, { name: 'Pembaca Uji' })
  editor = a.client
  viewer = b.client
  editorId = a.user.id
  viewerId = b.user.id
  from = await workspaceWithData()
  into = await workspaceWithData()

  const own = from.of.openings
  const png = await sharp({ create: { width: 40, height: 20, channels: 3, background: '#1f6cbc' } })
    .png()
    .toBuffer()
  const banner = await editor.upload(
    `${from.path}/files`,
    { name: 'spanduk.png', data: png },
    { kind: 'BANNER', alt: 'Spanduk Uji' },
  )
  expect(banner.status, JSON.stringify(banner.json)).toBe(201)
  ids.banner = banner.json.id
  const perProvince = await made(`${from.path}/worksheets`, {
    title: 'Lowongan per Provinsi',
    dataset_id: from.openings,
    chart_type: 'BAR',
    query: {
      dims: [{ field: own.provinsi }],
      measures: [{ field: own.lowongan, agg: 'SUM' }],
      sort: { by: 'VALUE', dir: 'DESC' },
    },
  })
  const perIsland = await made(`${from.path}/worksheets`, {
    title: 'Lowongan per Pulau',
    dataset_id: from.openings,
    chart_type: 'BAR',
    query: { dims: [{ field: from.of.regions.pulau }], measures: [{ field: own.lowongan }] },
  })
  const average = await made(`${from.path}/worksheets`, {
    title: 'Rata-Rata Lowongan',
    dataset_id: from.openings,
    chart_type: 'KPI',
    query: { measures: [{ field: own.rata }] },
  })
  const page = await made(`${from.path}/dashboards`, {
    title: 'Pasar Kerja Uji',
    banner_file_id: ids.banner,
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
              title: 'Pulau',
              targets: [{ dataset: from.openings, field: from.of.regions.pulau }],
            },
            layout: place(0, 0, 3, 2),
          },
          { type: 'IMAGE', file_id: ids.banner, config: { key: 'g1' }, layout: place(3, 0, 3, 2) },
          {
            type: 'WORKSHEET',
            worksheet_id: perProvince.id,
            config: { key: 'c1', click: true },
            layout: place(0, 2, 6, 8),
          },
          {
            type: 'WORKSHEET',
            worksheet_id: perIsland.id,
            config: { key: 'c2' },
            layout: place(6, 2, 6, 8),
          },
          {
            type: 'WORKSHEET',
            worksheet_id: average.id,
            config: { key: 'c3' },
            layout: place(0, 10, 3, 3),
          },
          {
            type: 'ROWS',
            config: { key: 'r1', dataset: from.openings, columns: [own.provinsi, own.lowongan] },
            layout: place(0, 13, 12, 6),
          },
        ],
      },
    ],
  })
  ids.dashboard = page.id
  const story = await made(`${from.path}/stories`, {
    title: 'Cerita Pasar Kerja Uji',
    slides: [
      { key: 's1', title: 'Pembuka', narrative: 'Lowongan naik.' },
      {
        key: 's2',
        title: 'Jawa',
        dashboard_id: page.id,
        state: {
          filters: { f1: { values: ['Jawa'] } },
          clicks: { c1: { field: own.provinsi, values: ['Jawa Barat'] } },
        },
      },
      { key: 's3', worksheet_id: average.id },
    ],
  })
  ids.story = story.id
  const res = await editor.get(`${from.path}/stories/${ids.story}/export`)
  expect(res.status, JSON.stringify(res.json)).toBe(200)
  file = res.json
})

describe('Unduh Berkas', () => {
  it('writes a story with its dashboard, charts and picture, by names and keys', () => {
    expect(file).toMatchObject({ format: 'dashboard-pasker-id', version: 1, kind: 'STORY' })
    expect(Object.keys(file.worksheets)).toHaveLength(3)
    expect(Object.keys(file.dashboards)).toHaveLength(1)
    expect(
      Object.values(file.datasets)
        .map((d) => d.name)
        .sort(),
    ).toEqual([OPENINGS, REGIONS])
    const openings = Object.values(file.datasets).find((d) => d.name === OPENINGS)
    expect(openings?.fields.rata?.formula).toBe('SUM([lowongan]) / COUNT()')
    expect(Object.values(file.pictures)).toEqual([
      expect.objectContaining({ name: 'spanduk.webp', kind: 'BANNER', alt: 'Spanduk Uji' }),
    ])
    expect(typeof Object.values(file.pictures)[0]?.data).toBe('string')
    // No ids of this workspace, and nothing about where the data lives.
    const text = JSON.stringify(file)
    for (const id of [from.openings, from.regions, ids.dashboard, ids.banner]) {
      expect(text).not.toContain(`"${id}"`)
    }
    expect(text).not.toMatch(/"(host|port|password|database|secret_name)"/)
  })

  it('writes one chart alone, and is for editors only', async () => {
    const list = (await editor.get(`${from.path}/worksheets`)).json
    const chart = list.find((w: { title: string }) => w.title === 'Lowongan per Pulau')
    const one = await editor.get(`${from.path}/worksheets/${chart.id}/export`)
    expect(one.status, JSON.stringify(one.json)).toBe(200)
    expect(one.json).toMatchObject({ kind: 'WORKSHEET', dashboards: {}, stories: {} })
    expect(Object.keys(one.json.worksheets)).toEqual([one.json.root])
    // The island is looked up in the second dataset, which comes along.
    expect(Object.keys(one.json.datasets)).toHaveLength(2)
    expect((await viewer.get(`${from.path}/worksheets/${chart.id}/export`)).status).toBe(403)
    expect((await editor.get(`${from.path}/worksheets/999999999/export`)).status).toBe(404)
  })
})

describe('Impor dari Berkas', () => {
  it('finds the datasets by name and makes everything again as drafts', async () => {
    const preview = await editor.post(`${into.path}/imports/preview`, request())
    expect(preview.status, JSON.stringify(preview.json)).toBe(200)
    expect(preview.json).toMatchObject({
      kind: 'STORY',
      title: 'Cerita Pasar Kerja Uji',
      counts: { worksheets: 3, dashboards: 1, stories: 1, pictures: 1 },
      same_title: [],
      left_out: [],
      refusals: [],
    })
    expect(byName(preview.json.datasets)).toEqual({
      [OPENINGS]: into.openings,
      [REGIONS]: into.regions,
    })
    expect(preview.json.datasets.map((d: { match: string }) => d.match)).toEqual(['NAME', 'NAME'])

    const done = await editor.post(`${into.path}/imports`, request())
    expect(done.status, JSON.stringify(done.json)).toBe(201)
    expect(done.json).toMatchObject({ kind: 'STORY', title: 'Cerita Pasar Kerja Uji' })
    const story = (await editor.get(`${into.path}/stories/${done.json.id}`)).json
    expect(story).toMatchObject({
      visibility_code: 'PRIVATE',
      published_version: null,
      current_version: 1,
    })
    const [, dashSlide, chartSlide] = story.bundle.slides
    const own = into.of.openings
    expect(dashSlide.state.clicks.c1.field).toBe(own.provinsi)
    expect(dashSlide.dashboard_id).not.toBe(ids.dashboard)
    const board = story.bundle.dashboards[dashSlide.dashboard_id]
    const items = board.pages[0].items
    expect(items[0].config.targets).toEqual([
      { dataset: into.openings, field: into.of.regions.pulau },
    ])
    expect(items[5].config).toMatchObject({
      dataset: into.openings,
      columns: [own.provinsi, own.lowongan],
    })
    expect(board.banner_file_id).not.toBe(ids.banner)
    expect(items[1].file_id).toBe(board.banner_file_id)
    const picture = await editor.raw(`/api/v1${into.path}/files/${board.banner_file_id}`)
    expect(picture.status).toBe(200)
    expect(picture.headers.get('content-type')).toBe('image/webp')
    const average = story.bundle.worksheets[chartSlide.worksheet_id].worksheet
    expect(average).toMatchObject({
      dataset_id: into.openings,
      query: { measures: [{ field: own.rata }] },
    })

    // The figures come from the datasets here.
    const ask = (state: unknown) =>
      editor.post(`${into.path}/dashboards/${dashSlide.dashboard_id}/query`, {
        items: ['c1', 'c3'],
        state,
      })
    const all = await ask({ filters: {}, clicks: {} })
    expect(all.status, JSON.stringify(all.json)).toBe(200)
    expect(all.json.results.c1.totals).toEqual([330])
    expect(all.json.results.c3.totals).toEqual([66])
    const java = await ask({ filters: { f1: { values: ['Jawa'] } }, clicks: {} })
    expect(java.json.results.c1.totals).toEqual([270])

    // One entry in the activity log, not one per part.
    const log = await select<{
      action_code: string
      entity_type: string
      entity_id: unknown
      new_values_json: unknown
    }>(
      h.pool,
      `SELECT action_code, entity_type, entity_id, new_values_json FROM audit_logs
        WHERE workspace_id = ? AND entity_type IN ('worksheet', 'dashboard', 'story')`,
      [into.id],
    )
    expect(log.map((e) => [e.action_code, e.entity_type, String(e.entity_id)])).toEqual([
      ['IMPORT', 'story', done.json.id],
    ])
    expect(parseJson(log[0]?.new_values_json)).toEqual({
      title: 'Cerita Pasar Kerja Uji',
      file_name: 'cerita.json',
      worksheets: 3,
      dashboards: 1,
      stories: 1,
      pictures: 1,
    })

    // Out of this workspace again, the file is the same.
    const again = await editor.get(`${into.path}/stories/${done.json.id}/export`)
    expect(again.status, JSON.stringify(again.json)).toBe(200)
    expect(comparable(again.json)).toEqual(comparable(file))
  })

  it('keeps titles that exist and makes new drafts beside them', async () => {
    const before = (await editor.get(`${into.path}/dashboards`)).json.length
    const preview = await editor.post(`${into.path}/imports/preview`, request())
    expect(preview.json.same_title).toEqual(
      expect.arrayContaining([
        { kind: 'STORY', title: 'Cerita Pasar Kerja Uji' },
        { kind: 'DASHBOARD', title: 'Pasar Kerja Uji' },
        { kind: 'WORKSHEET', title: 'Rata-Rata Lowongan' },
      ]),
    )
    expect(preview.json.refusals).toEqual([])
    const done = await editor.post(`${into.path}/imports`, request())
    expect(done.status, JSON.stringify(done.json)).toBe(201)
    const boards = (await editor.get(`${into.path}/dashboards`)).json
    expect(boards).toHaveLength(before + 1)
    expect(boards.filter((d: { title: string }) => d.title === 'Pasar Kerja Uji')).toHaveLength(2)
  })

  it('names the columns this workspace lacks, and refuses until they are there', async () => {
    const lacking = await workspaceWithData(false)
    const refusal = `IMPORT_MISSING_FIELDS|${OPENINGS}: Rata-Rata Lowongan (rata)`
    const preview = await editor.post(`${lacking.path}/imports/preview`, request())
    expect(preview.json.refusals).toEqual([refusal])
    const openings = preview.json.datasets.find((d: { name: string }) => d.name === OPENINGS)
    expect(openings).toMatchObject({ chosen: lacking.openings, match: 'NAME' })
    expect(
      openings.fields
        .filter((f: { found: boolean }) => !f.found)
        .map((f: { key: string }) => f.key),
    ).toEqual(['rata'])
    const refused = await editor.post(`${lacking.path}/imports`, request())
    expect(refused.status).toBe(422)
    expect(refused.json.error.details).toEqual([{ field: 'datasets', message: refusal }])
    expect((await editor.get(`${lacking.path}/worksheets`)).json).toEqual([])

    // Another dataset with every column, once it is linked to the regions as well.
    const complete = await addDataset(lacking.path, 'Lowongan Lengkap', CSV, true)
    const chosen = request({ datasets: { [openings.ref]: complete } })
    const unlinked = await editor.post(`${lacking.path}/imports/preview`, chosen)
    expect(unlinked.json.refusals).toEqual([`IMPORT_UNLINKED|${OPENINGS} - ${REGIONS}`])
    await link(lacking.path, complete, lacking.regions)
    const done = await editor.post(`${lacking.path}/imports`, chosen)
    expect(done.status, JSON.stringify(done.json)).toBe(201)
    const charts = (await editor.get(`${lacking.path}/worksheets`)).json
    expect(charts.map((w: { dataset_id: string }) => w.dataset_id)).toEqual([
      complete,
      complete,
      complete,
    ])
  })

  it('is for editors, takes JSON files only, and reads but never runs them', async () => {
    expect((await viewer.post(`${into.path}/imports/preview`, request())).status).toBe(403)
    expect((await viewer.post(`${into.path}/imports`, request())).status).toBe(403)
    const refusal = async (body: Record<string, unknown>) => {
      const res = await editor.post(`${into.path}/imports/preview`, request(body))
      return [res.status, res.json.error.details.map((d: { message: string }) => d.message)]
    }
    expect(await refusal({ file_name: 'cerita.txt' })).toEqual([415, ['IMPORT_NOT_JSON']])
    expect(await refusal({ text: 'bukan JSON' })).toEqual([422, ['IMPORT_NOT_JSON']])
    expect(await refusal({ text: JSON.stringify({ ...file, format: 'lain' }) })).toEqual([
      422,
      ['IMPORT_FORMAT'],
    ])
    expect(await refusal({ text: JSON.stringify({ ...file, version: 2 }) })).toEqual([
      422,
      ['IMPORT_VERSION'],
    ])
    expect(await refusal({ text: `${' '.repeat(5 * 1024 * 1024)}{}` })).toEqual([
      413,
      ['IMPORT_TOO_LARGE'],
    ])
    const [key, board] = Object.entries(file.dashboards)[0] ?? []
    const wrong = {
      ...board,
      pages: [{ ...board?.pages[0], items: [{ type: 'WORKSHEET', worksheet_id: 'tidak-ada' }] }],
    }
    const [status, details] = await refusal({
      text: JSON.stringify({ ...file, dashboards: { [key ?? 'x']: wrong } }),
    })
    expect(status).toBe(422)
    expect(details[0]).toMatch(/^IMPORT_BROKEN\|/)
  })

  it('leaves nothing behind when a picture in the file is not a picture', async () => {
    const folder = join(h.config.storageDir, 'objects', into.id)
    const onDisk = () =>
      existsSync(folder)
        ? readdirSync(folder, { recursive: true }).filter((name) =>
            statSync(join(folder, String(name))).isFile(),
          ).length
        : 0
    const rows = async () =>
      (await select(h.pool, 'SELECT id FROM file_objects WHERE workspace_id = ?', [into.id])).length
    const stories = (await editor.get(`${into.path}/stories`)).json.length
    const [before, beforeRows] = [onDisk(), await rows()]
    // The real picture is stored first; the second one is refused, and both are gone again.
    const [key, board] = Object.entries(file.dashboards)[0] ?? []
    const [picture] = Object.values(file.pictures)
    const broken = {
      ...file,
      pictures: {
        ...file.pictures,
        rusak: {
          ...picture,
          name: 'rusak.webp',
          data: Buffer.from('<svg onload=1>').toString('base64'),
        },
      },
      dashboards: {
        [key ?? 'x']: {
          ...board,
          pages: [
            {
              ...board?.pages[0],
              items: [
                ...(board?.pages[0]?.items ?? []),
                {
                  type: 'IMAGE',
                  file_id: 'rusak',
                  config: { key: 'g2' },
                  layout: place(6, 0, 3, 2),
                },
              ],
            },
          ],
        },
      },
    }
    const res = await editor.post(`${into.path}/imports`, request({ text: JSON.stringify(broken) }))
    expect(res.status, JSON.stringify(res.json)).toBe(422)
    expect(res.json.error.details).toEqual([{ field: 'file', message: 'IMPORT_BROKEN|rusak.webp' }])
    expect(onDisk()).toBe(before)
    expect(await rows()).toBe(beforeRows)
    expect((await editor.get(`${into.path}/stories`)).json.length).toBe(stories)
  })
})

describe('Perbarui dari Berkas', () => {
  type Chart = { id: string; title: string; current_version: number }
  type Item = { type: string; worksheet_id: string | null; file_id: string | null }
  const charts = async () =>
    ((await editor.get(`${from.path}/worksheets`)).json as Chart[]).filter((chart) =>
      [
        'Lowongan per Provinsi',
        'Lowongan per Pulau',
        'Rata-Rata Lowongan',
        'Lowongan per Sektor',
      ].includes(chart.title),
    )
  const dashboard = async () => (await editor.get(`${from.path}/dashboards/${ids.dashboard}`)).json
  const itemsOf = (detail: { bundle: Part }) =>
    detail.bundle.pages.flatMap((page) => page.items) as unknown as Item[]

  it('makes the file the newest draft of the dashboard, with the charts it can keep', async () => {
    // Light enough for an assistant: the pictures stay out of the file.
    const light = await editor.get(`${from.path}/dashboards/${ids.dashboard}/export?pictures=0`)
    expect(light.status, JSON.stringify(light.json)).toBe(200)
    const own = light.json as FileJson
    expect(Object.values(own.pictures).map((picture) => picture.data)).toEqual([null])

    const keyOf = (title: string) =>
      Object.entries(own.worksheets).find(
        ([, chart]) => (chart as { title: string }).title === title,
      )?.[0] ?? ''
    const worksheets = own.worksheets as Record<string, Record<string, unknown>>
    const province = worksheets[keyOf('Lowongan per Provinsi')] as {
      query: Record<string, unknown>
    }
    const average = worksheets[keyOf('Rata-Rata Lowongan')] as { subtitle?: string | null }
    // Changed here only: saved in place. Changed but also on a slide of the story: made anew.
    province.query = { ...province.query, sort: { by: 'VALUE', dir: 'ASC' } }
    average.subtitle = 'Per baris data'
    worksheets.sektor = {
      title: 'Lowongan per Sektor',
      dataset_id: (province as { dataset_id?: string }).dataset_id,
      chart_type: 'BAR_HORIZONTAL',
      query: { dims: [{ field: 'sektor' }], measures: [{ field: 'lowongan', agg: 'SUM' }] },
      style: {},
    }
    const root = own.dashboards[own.root as string] as Part
    root.pages[0]?.items.push({
      type: 'WORKSHEET',
      worksheet_id: 'sektor',
      file_id: null,
      config: { key: 'c4' },
      layout: place(6, 10, 6, 8),
    })
    const text = JSON.stringify(own)
    const before = await charts()
    const old = await dashboard()

    const preview = await editor.post(
      `${from.path}/dashboards/${ids.dashboard}/from-file/preview`,
      {
        file_name: 'pasar-kerja.json',
        text,
      },
    )
    expect(preview.status, JSON.stringify(preview.json)).toBe(200)
    expect(preview.json.refusals).toEqual([])
    // The banner of the dashboard is found by kind and name, so nothing is left out.
    expect(preview.json.left_out).toEqual([])
    expect(preview.json.update).toEqual({
      target: { id: ids.dashboard, title: 'Pasar Kerja Uji', version: old.current_version },
      charts: { same: 1, changed: 1, created: 2 },
      unused: [],
      also_new: [],
    })

    const done = await editor.post(`${from.path}/dashboards/${ids.dashboard}/from-file`, {
      file_name: 'pasar-kerja.json',
      text,
      base_version: old.current_version,
    })
    expect(done.status, JSON.stringify(done.json)).toBe(200)
    expect(done.json).toMatchObject({
      kind: 'DASHBOARD',
      id: ids.dashboard,
      title: 'Pasar Kerja Uji',
    })

    const now = await dashboard()
    expect(now.current_version).toBe(old.current_version + 1)
    expect(now.bundle.banner_file_id).toBe(ids.banner)
    const items = itemsOf(now)
    expect(items.find((item) => item.type === 'IMAGE')?.file_id).toBe(ids.banner)

    const after = await charts()
    const one = (list: Chart[], title: string) => list.filter((chart) => chart.title === title)
    const [provinceBefore] = one(before, 'Lowongan per Provinsi')
    const [provinceAfter] = one(after, 'Lowongan per Provinsi')
    expect(provinceAfter?.id).toBe(provinceBefore?.id)
    expect(provinceAfter?.current_version).toBe((provinceBefore?.current_version ?? 0) + 1)
    expect(one(after, 'Lowongan per Pulau')).toEqual(one(before, 'Lowongan per Pulau'))
    // The story still shows the chart it had; the dashboard shows the new one.
    const averages = one(after, 'Rata-Rata Lowongan')
    expect(averages).toHaveLength(2)
    const [oldAverage] = one(before, 'Rata-Rata Lowongan')
    const newAverage = averages.find((chart) => chart.id !== oldAverage?.id)
    const shown = items.flatMap((item) => (item.worksheet_id ? [item.worksheet_id] : []))
    expect(shown).toContain(newAverage?.id)
    expect(shown).not.toContain(oldAverage?.id)
    expect(shown).toContain(one(after, 'Lowongan per Sektor')[0]?.id)

    const log = await select<{ action_code: string; new_values_json: string }>(
      h.pool,
      `SELECT action_code, new_values_json FROM audit_logs
        WHERE entity_type = 'dashboard' AND entity_id = ? ORDER BY id DESC LIMIT 1`,
      [ids.dashboard],
    )
    expect(log[0]?.action_code).toBe('UPDATE_FROM_FILE')
    expect(parseJson(log[0]?.new_values_json ?? '{}')).toMatchObject({
      file_name: 'pasar-kerja.json',
    })
  })

  it('names the charts it no longer shows, and refuses a version that is not the newest', async () => {
    const light = (await editor.get(`${from.path}/dashboards/${ids.dashboard}/export?pictures=0`))
      .json as FileJson
    const root = light.dashboards[light.root as string] as Part
    const sector = Object.entries(light.worksheets).find(
      ([, chart]) => (chart as { title: string }).title === 'Lowongan per Sektor',
    )?.[0]
    for (const page of root.pages) {
      page.items = page.items.filter((item) => item.worksheet_id !== sector)
    }
    if (sector) delete light.worksheets[sector]
    const body = { file_name: 'pasar-kerja.json', text: JSON.stringify(light) }
    const preview = await editor.post(
      `${from.path}/dashboards/${ids.dashboard}/from-file/preview`,
      body,
    )
    expect(preview.status, JSON.stringify(preview.json)).toBe(200)
    expect(preview.json.update.unused).toEqual(['Lowongan per Sektor'])
    expect(preview.json.update.charts).toEqual({ same: 3, changed: 0, created: 0 })

    const stale = await editor.post(`${from.path}/dashboards/${ids.dashboard}/from-file`, {
      ...body,
      base_version: preview.json.update.target.version - 1,
    })
    expect(stale.status, JSON.stringify(stale.json)).toBe(409)
    expect(stale.json.error.details).toEqual([
      expect.objectContaining({ field: 'base_version', message: 'NEWER|Penyunting Uji' }),
    ])
  })

  it('takes a dashboard file only, and is for editors', async () => {
    const list = (await editor.get(`${from.path}/worksheets`)).json as Chart[]
    const chart = list.find((one) => one.title === 'Lowongan per Pulau')
    const single = (await editor.get(`${from.path}/worksheets/${chart?.id}/export`)).json
    const body = { file_name: 'grafik.json', text: JSON.stringify(single) }
    const wrong = await editor.post(
      `${from.path}/dashboards/${ids.dashboard}/from-file/preview`,
      body,
    )
    expect(wrong.status).toBe(422)
    expect(wrong.json.error.details).toEqual([
      expect.objectContaining({ field: 'file', message: 'IMPORT_UPDATE_KIND' }),
    ])
    const reader = await viewer.post(`${from.path}/dashboards/${ids.dashboard}/from-file`, {
      file_name: 'pasar-kerja.json',
      text: JSON.stringify(file),
    })
    expect(reader.status).toBe(403)
  })
})
