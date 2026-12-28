import { wibDay } from '@dashboard/shared'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  addMember,
  createHarness,
  createWorkspace,
  signedIn,
  unique,
  type Client,
} from './support/harness.js'

/** A formula tried out before it is saved, for "Buat Saringan dengan Rumus". Made-up data. */
const h = await createHarness()
afterAll(async () => {
  await h.services.refresher.idle()
  await h.pool.end()
})

let admin: Client
let editor: Client
let viewer: Client
let ws = ''

beforeAll(async () => {
  const workspace = await createWorkspace(h.pool)
  ws = `/workspaces/${workspace.code}`
  admin = (await signedIn(h, { siteAdmin: true })).client
  const a = await signedIn(h)
  const b = await signedIn(h)
  editor = a.client
  viewer = b.client
  await addMember(h.pool, workspace.id, a.user.id, 'EDITOR')
  await addMember(h.pool, workspace.id, b.user.id, 'VIEWER')
})

async function datasetFrom(client: Client, csv: string, extra: Record<string, unknown> = {}) {
  const up = await client.upload(`${ws}/uploads`, { name: 'contoh.csv', data: csv })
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
  return made.json.dataset_id as string
}

const tryOut = (client: Client, id: string, formula: string) =>
  client.post(`${ws}/datasets/${id}/formula/values`, { formula })

const CSV = [
  'provinsi;jumlah;berakhir',
  'Jawa Tengah;12;2026-03-01',
  'Jawa Tengah;30;2026-01-10',
  'Bali;4;2026-02-20',
  'Bali;;2026-03-05',
  ';8;2026-01-31',
].join('\n')

describe('a formula tried out before it is saved', () => {
  it('shows the choices it would give a filter, most rows first', async () => {
    const id = await datasetFrom(editor, CSV)
    const found = await tryOut(editor, id, "IF([jumlah] >= 10, 'Besar', 'Kecil')")
    expect(found.status, JSON.stringify(found.json)).toBe(200)
    // An empty number is not 10 or more, so its row counts as small.
    expect(found.json).toEqual({
      values: [
        { value: 'Kecil', rows: 3 },
        { value: 'Besar', rows: 2 },
      ],
      total: 2,
      hidden: 0,
      blank: 0,
    })
  })

  it('counts the rows for which the formula gives nothing', async () => {
    const id = await datasetFrom(editor, CSV)
    const found = await tryOut(editor, id, 'UPPER([provinsi])')
    expect(found.status, JSON.stringify(found.json)).toBe(200)
    expect(found.json).toMatchObject({
      values: [
        { value: 'BALI', rows: 2 },
        { value: 'JAWA TENGAH', rows: 2 },
      ],
      blank: 1,
    })
  })

  it('counts from the date of the data with TANGGAL_ACUAN(), or from today without one', async () => {
    const id = await datasetFrom(editor, CSV)
    const detail = await editor.get(`${ws}/datasets/${id}`)
    const asOf = String(detail.json.latest?.data_as_of ?? '').slice(0, 10) || wibDay(Date.now())
    const found = await tryOut(
      editor,
      id,
      "IF([berakhir] >= TANGGAL_ACUAN(), 'Aktif', 'Tidak Aktif')",
    )
    expect(found.status, JSON.stringify(found.json)).toBe(200)
    const active = ['2026-03-01', '2026-01-10', '2026-02-20', '2026-03-05', '2026-01-31'].filter(
      (day) => day >= asOf,
    ).length
    const rows = (value: string) =>
      found.json.values.find((v: { value: string }) => v.value === value)?.rows ?? 0
    expect(rows('Aktif')).toBe(active)
    expect(rows('Tidak Aktif')).toBe(5 - active)
  })

  it('saves nothing and remembers nothing about the formula', async () => {
    const id = await datasetFrom(editor, CSV)
    const before = (await editor.get(`${ws}/datasets/${id}`)).json.fields.length
    expect((await tryOut(editor, id, "CONCAT([provinsi], ' / ', [jumlah])")).status).toBe(200)
    expect((await editor.get(`${ws}/datasets/${id}`)).json.fields.length).toBe(before)
  })

  it('refuses a total, a broken formula and anyone who may not edit', async () => {
    const id = await datasetFrom(editor, CSV)
    const total = await tryOut(editor, id, 'SUM([jumlah])')
    expect(total.status).toBe(422)
    expect(JSON.stringify(total.json)).toContain('TOTAL')
    const broken = await tryOut(editor, id, 'IF([jumlah] >')
    expect(broken.status).toBe(422)
    expect(JSON.stringify(broken.json)).toContain('FORMULA')
    const unknown = await tryOut(editor, id, "IF([tidak_ada] > 1, 'A', 'B')")
    expect(unknown.status).toBe(422)
    expect((await tryOut(viewer, id, 'UPPER([provinsi])')).status).toBe(403)
    expect((await tryOut(editor, id, '')).status).toBe(422)
  })
})

describe('a formula tried out on data about people', () => {
  /** 30 in Jawa Tengah, 12 in Bali and 3 misspelt: the 3 can never be told apart. */
  const people = [
    'provinsi,kelamin',
    ...Array.from({ length: 30 }, (_, i) => `Jawa Tengah,${i % 2 ? 'L' : 'P'}`),
    ...Array.from({ length: 12 }, (_, i) => `Bali,${i % 2 ? 'L' : 'P'}`),
    ...Array.from({ length: 3 }, () => 'Jawa Tenggah,P'),
  ].join('\n')

  it('hides small groups as a filter does, from administrators too', async () => {
    const id = await datasetFrom(editor, people, { is_people: true })
    for (const client of [editor, admin]) {
      const found = await tryOut(client, id, 'UPPER([provinsi])')
      expect(found.status, JSON.stringify(found.json)).toBe(200)
      // Bali goes too, or 45 - 30 would give the three away.
      expect(found.json).toMatchObject({
        values: [{ value: 'JAWA TENGAH', rows: 30 }],
        total: 1,
        hidden: 2,
      })
      expect(JSON.stringify(found.json)).not.toContain('TENGGAH')
    }
  })
})
