import { describe, expect, it } from 'vitest'
import type {
  BundleField,
  BundleWorksheet,
  CanvasItem,
  DashboardBundle,
  StoryBundle,
} from './content.js'
import {
  buildContentFile,
  CONTENT_FILE_LIMITS,
  contentFileCounts,
  contentFileJsonSchemas,
  contentFileText,
  contentFileTitles,
  contentFileUses,
  fileKeyOf,
  importPreview,
  importRefusals,
  isJsonFileName,
  keySchema,
  leftOutPictures,
  makeContentFile,
  mapDashboardIds,
  mapStoryIds,
  mapWorksheetIds,
  matchDatasets,
  parseContentFileText,
  readContentFile,
  sameWorksheet,
  withoutLeftOutPictures,
  type ContentFile,
  type ContentFileSource,
  type ContentIds,
  type DashboardSave,
  type ImportDatasetHere,
  type StorySave,
  type WorksheetSave,
} from './index.js'
import { dashboardSaveSchema, storySaveSchema, worksheetSaveSchema } from './schemas.js'

/*
 * One made-up world, twice: with the ids of the workspace a file comes from (prefix '') and of
 * the one it goes into (prefix '9'). Job openings per province look up the island of each
 * province in a second dataset.
 */
const field = (
  p: string,
  id: string,
  dataset: string,
  key: string,
  more: Partial<BundleField> = {},
): BundleField => ({
  id: `${p}${id}`,
  dataset_id: `${p}${dataset}`,
  key,
  label: key,
  label_en: null,
  type: 'TEXT',
  role: 'DIMENSION',
  aggregation: 'NONE',
  format: {},
  description: null,
  description_en: null,
  ...more,
})

function world(p: string) {
  const ids = {
    openings: `${p}11`,
    regions: `${p}12`,
    province: `${p}111`,
    amount: `${p}112`,
    day: `${p}113`,
    ratio: `${p}114`,
    island: `${p}121`,
  }
  const openingFields = {
    [ids.province]: field(p, '111', '11', 'provinsi', { label: 'Provinsi' }),
    [ids.amount]: field(p, '112', '11', 'jumlah', {
      label: 'Jumlah Lowongan',
      label_en: 'Openings',
      type: 'INTEGER',
      role: 'MEASURE',
      aggregation: 'SUM',
    }),
    [ids.day]: field(p, '113', '11', 'tanggal_tayang', { label: 'Tanggal Tayang', type: 'DATE' }),
    [ids.ratio]: field(p, '114', '11', 'rasio', {
      label: 'Rasio',
      type: 'DECIMAL',
      role: 'MEASURE',
    }),
    // Looked up: it sits with the dataset that borrows it.
    [ids.island]: field(p, '121', '12', 'pulau', { label: 'Pulau' }),
  }
  const openings = {
    id: ids.openings,
    name: 'Lowongan Contoh',
    name_en: 'Example Openings',
    source_label: 'Sumber Contoh',
    source_label_en: null,
    classification: 'TERBUKA' as const,
    fields: openingFields,
  }
  const regions = {
    ...openings,
    id: ids.regions,
    name: 'Wilayah Contoh',
    name_en: null,
    fields: { [ids.island]: field(p, '121', '12', 'pulau', { label: 'Pulau' }) },
  }
  const perProvince: BundleWorksheet = {
    id: `${p}21`,
    dataset_id: ids.openings,
    title: 'Lowongan per Provinsi',
    title_en: 'Openings by Province',
    subtitle: null,
    subtitle_en: null,
    note: 'Contoh catatan.',
    note_en: null,
    chart_type: 'BAR',
    query: {
      dims: [{ field: ids.province }],
      series: { field: ids.island },
      measures: [{ field: ids.amount, agg: 'SUM', label: 'Lowongan' }],
      filters: [{ field: ids.day, grain: 'MONTH', op: 'LAST', count: 12 }],
      sort: { by: 'VALUE', dir: 'DESC', measure: 0 },
    },
    style: { colors: { Bali: '#0f766e' }, measure_colors: ['#1d4ed8'], labels: true },
  }
  const total: BundleWorksheet = {
    ...perProvince,
    id: `${p}22`,
    title: 'Rasio Lowongan',
    title_en: null,
    note: null,
    chart_type: 'KPI',
    query: {
      dims: [],
      measures: [
        { field: ids.ratio, agg: 'SUM' },
        { field: null, agg: 'COUNT' },
      ],
      filters: [{ field: ids.province, op: 'IN', values: ['Bali', 'Riau'] }],
    },
    style: {},
  }
  const perIsland: BundleWorksheet = {
    ...total,
    id: `${p}23`,
    dataset_id: ids.regions,
    title: 'Provinsi per Pulau',
    chart_type: 'BAR',
    query: {
      dims: [{ field: ids.island }],
      measures: [{ field: null, agg: 'COUNT' }],
      filters: [],
    },
  }
  const item = (type: CanvasItem['type'], key: string, more: Partial<CanvasItem> = {}) =>
    ({
      type,
      worksheet_id: null,
      file_id: null,
      config: { key },
      layout: { lg: { x: 0, y: 0, w: 4, h: 3 } },
      ...more,
    }) as CanvasItem
  const dashboard: DashboardBundle = {
    kind: 'DASHBOARD',
    title: 'Pasar Kerja Contoh',
    title_en: 'Example Job Market',
    description: 'Dashboard dengan data karangan.',
    description_en: null,
    banner_file_id: `${p}42`,
    theme: { header: 'BANNER', palette: 'OCEAN' },
    interaction: { play_filter: 'saring-provinsi', play_seconds: 2 },
    pages: [
      {
        key: 'utama',
        title: 'Utama',
        title_en: 'Main',
        items: [
          item('WORKSHEET', 'grafik-provinsi', {
            worksheet_id: perProvince.id,
            config: { key: 'grafik-provinsi', click: true },
          }),
          item('WORKSHEET', 'kartu-rasio', { worksheet_id: total.id }),
          item('FILTER', 'saring-provinsi', {
            config: {
              key: 'saring-provinsi',
              control: 'SELECT',
              multiple: true,
              default: { values: ['Bali'] },
              targets: [
                { dataset: ids.openings, field: ids.province },
                { dataset: ids.openings, field: ids.island },
              ],
            },
          }),
          item('IMAGE', 'logo', {
            file_id: `${p}41`,
            config: { key: 'logo', alt: 'Logo contoh', fit: 'CONTAIN' },
          }),
          item('BUTTON', 'ke-kedua', {
            config: { key: 'ke-kedua', action: 'PAGE', page: 'kedua', text: 'Halaman Kedua' },
          }),
          item('TEXT', 'catatan', { config: { key: 'catatan', text: 'Semua angka karangan.' } }),
          item('ROWS', 'tabel-rinci', {
            config: {
              key: 'tabel-rinci',
              dataset: ids.openings,
              columns: [ids.province, ids.island, ids.amount],
            },
          }),
        ],
      },
      { key: 'kedua', title: 'Kedua', title_en: null, items: [] },
    ],
    worksheets: { [perProvince.id]: perProvince, [total.id]: total },
    datasets: { [ids.openings]: openings },
  }
  const story: StoryBundle = {
    kind: 'STORY',
    title: 'Cerita Contoh',
    title_en: null,
    description: null,
    description_en: null,
    theme: {},
    slides: [
      {
        key: 'awal',
        title: 'Awal',
        title_en: null,
        narrative: 'Riau lebih dulu.',
        narrative_en: null,
        worksheet_id: null,
        dashboard_id: `${p}31`,
        state: {
          page: 'utama',
          filters: { 'saring-provinsi': { values: ['Riau'] } },
          clicks: { 'grafik-provinsi': { field: ids.province, values: ['Riau'] } },
        },
      },
      {
        key: 'pulau',
        title: 'Pulau',
        title_en: null,
        narrative: null,
        narrative_en: null,
        worksheet_id: perIsland.id,
        dashboard_id: null,
        state: { filters: {}, clicks: {} },
      },
    ],
    dashboards: { [`${p}31`]: dashboard },
    worksheets: {
      [perIsland.id]: {
        kind: 'WORKSHEET',
        worksheet: perIsland,
        datasets: { [ids.regions]: regions },
      },
    },
  }
  const here: ImportDatasetHere[] = [
    {
      id: ids.openings,
      name: 'Lowongan Contoh',
      source_kind: 'TABLE',
      table: 'lowongan_contoh',
      fields: {
        provinsi: ids.province,
        jumlah: ids.amount,
        tanggal_tayang: ids.day,
        rasio: ids.ratio,
      },
      links: [ids.regions],
    },
    {
      id: ids.regions,
      name: 'Wilayah Contoh',
      source_kind: 'FILE',
      table: null,
      fields: { pulau: ids.island },
      links: [],
    },
  ]
  return { ids, perProvince, total, perIsland, dashboard, story, here }
}

const PICTURE = Buffer.from('a made-up picture').toString('base64')

const source = (p: string, bundle: ContentFileSource['bundle']): ContentFileSource => ({
  bundle,
  datasets: {
    [`${p}11`]: {
      name: 'Lowongan Contoh',
      name_en: 'Example Openings',
      source_kind: 'TABLE',
      table: 'lowongan_contoh',
      formulas: { [`${p}114`]: 'SUM([jumlah]) / COUNT()' },
    },
    [`${p}12`]: {
      name: 'Wilayah Contoh',
      name_en: null,
      source_kind: 'FILE',
      table: null,
      formulas: {},
    },
  },
  pictures: {
    [`${p}41`]: {
      name: 'logo.webp',
      kind: 'IMAGE',
      alt: 'Logo contoh',
      alt_en: null,
      data: PICTURE,
    },
    [`${p}42`]: { name: 'banner.webp', kind: 'BANNER', alt: null, alt_en: null, data: PICTURE },
  },
  exported_at: '2026-12-22T03:00:00.000Z',
})

const fileOf = (p: string, pick: (w: ReturnType<typeof world>) => ContentFileSource['bundle']) => {
  const read = readContentFile(
    JSON.parse(contentFileText(buildContentFile(source(p, pick(world(p)))))),
  )
  if (!read.ok) throw new Error(JSON.stringify(read.problems))
  return read.file
}

/** Make a file in the second workspace; every part is kept by its title. */
async function importInto(file: ContentFile, here: ImportDatasetHere[]) {
  const matches = matchDatasets(file, here)
  const made = {
    worksheets: {} as Record<string, WorksheetSave>,
    dashboards: {} as Record<string, DashboardSave>,
    stories: {} as Record<string, StorySave>,
    pictures: [] as string[],
  }
  const idOf: Record<string, string> = {
    'Lowongan per Provinsi': '921',
    'Rasio Lowongan': '922',
    'Provinsi per Pulau': '923',
    'Pasar Kerja Contoh': '931',
    'Cerita Contoh': '951',
    'logo.webp': '941',
    'banner.webp': '942',
  }
  const id = (name: string) => idOf[name] ?? 'unknown'
  const root = await makeContentFile(
    file,
    {
      datasets: Object.fromEntries(matches.map((match) => [match.ref, match.chosen ?? ''])),
      fields: Object.fromEntries(here.map((dataset) => [dataset.id, dataset.fields])),
    },
    {
      picture: async (picture) => {
        made.pictures.push(picture.name)
        return id(picture.name)
      },
      worksheet: async (body) => {
        made.worksheets[body.title] = body
        return id(body.title)
      },
      dashboard: async (body) => {
        made.dashboards[body.title] = body
        return id(body.title)
      },
      story: async (body) => {
        made.stories[body.title] = body
        return id(body.title)
      },
    },
  )
  return { root, made, matches }
}

const asSaved = ({ id: _id, ...worksheet }: BundleWorksheet) => worksheetSaveSchema.parse(worksheet)
const dashboardSaved = ({ kind: _k, worksheets: _w, datasets: _d, ...rest }: DashboardBundle) =>
  dashboardSaveSchema.parse(rest)

describe('a content file', () => {
  it('names everything by key and field_key, never by an id of the site', () => {
    const file = fileOf('', (w) => w.story)
    expect(file.kind).toBe('STORY')
    expect(file.root).toBe('cerita-contoh')
    expect(Object.keys(file.worksheets).sort()).toEqual([
      'lowongan-per-provinsi',
      'provinsi-per-pulau',
      'rasio-lowongan',
    ])
    const chart = file.worksheets['lowongan-per-provinsi'] as Record<string, unknown>
    expect(chart.dataset_id).toBe('lowongan-contoh')
    expect(chart.query).toMatchObject({
      dims: [{ field: 'provinsi' }],
      // A column of another dataset, reached through the link, names that dataset.
      series: { field: 'wilayah-contoh.pulau' },
      measures: [{ field: 'jumlah' }],
      filters: [{ field: 'tanggal_tayang', op: 'LAST', count: 12 }],
    })
    // Colours and anything else of the style travel as they are.
    expect(chart.style).toEqual({
      colors: { Bali: '#0f766e' },
      measure_colors: ['#1d4ed8'],
      labels: true,
    })
    const board = file.dashboards['pasar-kerja-contoh'] as DashboardSave
    expect(board.banner_file_id).toBe('banner')
    const items = board.pages[0]?.items ?? []
    expect(items.map((i) => i.worksheet_id ?? i.file_id)).toEqual([
      'lowongan-per-provinsi',
      'rasio-lowongan',
      null,
      'logo',
      null,
      null,
      null,
    ])
    expect(items[2]?.config.targets).toEqual([
      { dataset: 'lowongan-contoh', field: 'provinsi' },
      { dataset: 'lowongan-contoh', field: 'wilayah-contoh.pulau' },
    ])
    // A table of rows names its dataset and the columns it shows.
    expect(items[6]?.config).toEqual({
      key: 'tabel-rinci',
      dataset: 'lowongan-contoh',
      columns: ['provinsi', 'wilayah-contoh.pulau', 'jumlah'],
    })
    // Keys of pages and items stay: they are not ids.
    expect(items[4]?.config.page).toBe('kedua')
    expect(board.interaction.play_filter).toBe('saring-provinsi')
    const story = file.stories['cerita-contoh'] as StorySave
    expect(story.slides.map((s) => s.dashboard_id ?? s.worksheet_id)).toEqual([
      'pasar-kerja-contoh',
      'provinsi-per-pulau',
    ])
    // A click is saved without its chart, so it always names its dataset.
    expect(story.slides[0]?.state.clicks['grafik-provinsi']?.field).toBe('lowongan-contoh.provinsi')
    expect(contentFileText(file)).not.toMatch(/"\d{2,}"/)
  })

  it('describes the datasets by name, source and the columns used, without secrets', () => {
    const file = fileOf('', (w) => w.story)
    expect(file.datasets).toEqual({
      'lowongan-contoh': {
        name: 'Lowongan Contoh',
        name_en: 'Example Openings',
        source_kind: 'TABLE',
        table: 'lowongan_contoh',
        fields: {
          provinsi: { label: 'Provinsi', label_en: null, type: 'TEXT', role: 'DIMENSION' },
          jumlah: {
            label: 'Jumlah Lowongan',
            label_en: 'Openings',
            type: 'INTEGER',
            role: 'MEASURE',
          },
          tanggal_tayang: {
            label: 'Tanggal Tayang',
            label_en: null,
            type: 'DATE',
            role: 'DIMENSION',
          },
          rasio: {
            label: 'Rasio',
            label_en: null,
            type: 'DECIMAL',
            role: 'MEASURE',
            formula: 'SUM([jumlah]) / COUNT()',
          },
        },
      },
      'wilayah-contoh': {
        name: 'Wilayah Contoh',
        name_en: null,
        source_kind: 'FILE',
        table: null,
        fields: { pulau: { label: 'Pulau', label_en: null, type: 'TEXT', role: 'DIMENSION' } },
      },
    })
    expect(contentFileText(file)).not.toMatch(/connection|password|"sql"|"host"/i)
  })

  it('is the same file whichever workspace it comes from', () => {
    expect(fileOf('9', (w) => w.story)).toEqual(fileOf('', (w) => w.story))
    expect(fileOf('9', (w) => w.dashboard)).toEqual(fileOf('', (w) => w.dashboard))
  })

  it('brings the charts of a dashboard, and only what a chart needs', () => {
    const board = fileOf('', (w) => w.dashboard)
    expect(board.root).toBe('pasar-kerja-contoh')
    expect(Object.keys(board.worksheets).sort()).toEqual([
      'lowongan-per-provinsi',
      'rasio-lowongan',
    ])
    expect(Object.keys(board.stories)).toEqual([])
    const chart = fileOf('', (w) => ({
      kind: 'WORKSHEET',
      worksheet: w.perIsland,
      datasets: w.story.worksheets[w.perIsland.id]?.datasets ?? {},
    }))
    expect(chart.root).toBe('provinsi-per-pulau')
    expect(Object.keys(chart.datasets)).toEqual(['wilayah-contoh'])
    expect(chart.pictures).toEqual({})
  })

  it('makes short keys that stay unique', () => {
    const w = world('')
    const twin = { ...w.total, id: '24', title: 'Rasio Lowongan' }
    const odd = { ...w.total, id: '25', title: 'Ringkasan: Ä Ö — 2026 😀' }
    const board: DashboardBundle = {
      ...w.dashboard,
      pages: [
        {
          key: 'utama',
          title: 'Utama',
          title_en: null,
          items: [twin, w.total, odd].map((sheet, i) => ({
            type: 'WORKSHEET' as const,
            worksheet_id: sheet.id,
            file_id: null,
            config: { key: `grafik-${i}` },
            layout: { lg: { x: 0, y: i, w: 4, h: 1 } },
          })),
        },
      ],
      banner_file_id: null,
      worksheets: { [twin.id]: twin, [w.total.id]: w.total, [odd.id]: odd },
    }
    const file = buildContentFile(source('', board))
    const keys = Object.keys(file.worksheets)
    expect(keys).toEqual(['rasio-lowongan', 'rasio-lowongan-2', 'ringkasan-a-o-2026'])
    for (const key of keys) expect(keySchema.safeParse(key).success).toBe(true)
  })
})

describe('importing a content file', () => {
  it('makes every part again with the ids of the other workspace, exactly', async () => {
    const there = world('9')
    const { root, made, matches } = await importInto(
      fileOf('', (w) => w.story),
      there.here,
    )
    expect(matches.map((m) => [m.ref, m.chosen, m.match])).toEqual([
      ['lowongan-contoh', '911', 'NAME'],
      ['wilayah-contoh', '912', 'NAME'],
    ])
    expect(importRefusals(matches)).toEqual([])
    expect(root).toBe('951')
    expect(made.pictures.sort()).toEqual(['banner.webp', 'logo.webp'])
    expect(made.worksheets).toEqual({
      'Lowongan per Provinsi': asSaved(there.perProvince),
      'Rasio Lowongan': asSaved(there.total),
      'Provinsi per Pulau': asSaved(there.perIsland),
    })
    expect(made.dashboards).toEqual({ 'Pasar Kerja Contoh': dashboardSaved(there.dashboard) })
    const { kind: _k, dashboards: _d, worksheets: _w, ...story } = there.story
    expect(made.stories).toEqual({ 'Cerita Contoh': storySaveSchema.parse(story) })
  })

  it('carries the look of the cards, the logos and the colour of single cards', async () => {
    // The made-up dashboard with tinted cards, the logos, and two cards in a colour of their own.
    const own: Record<string, string> = {
      'grafik-provinsi': '#cf3a45',
      'saring-provinsi': '#6a4ce2',
    }
    const tinted = (p: string): DashboardBundle => {
      const { dashboard } = world(p)
      return {
        ...dashboard,
        theme: { ...dashboard.theme, palette: 'PURPLE', logos: true, cards: 'TINTED' },
        pages: dashboard.pages.map((page) => ({
          ...page,
          items: page.items.map((item) => {
            const tint = own[item.config.key]
            return tint ? { ...item, config: { ...item.config, tint } } : item
          }),
        })),
      }
    }
    const file = fileOf('', () => tinted(''))
    const text = contentFileText(file)
    expect(text).toContain('"cards": "TINTED"')
    expect(text).toContain('"logos": true')
    expect(text).toContain('"tint": "#cf3a45"')

    const { made } = await importInto(file, world('9').here)
    const saved = made.dashboards['Pasar Kerja Contoh']
    expect(saved).toEqual(dashboardSaved(tinted('9')))
    expect(saved?.theme).toEqual({
      header: 'BANNER',
      palette: 'PURPLE',
      logos: true,
      cards: 'TINTED',
    })
    // Anything else is refused, so a file cannot slip in a look the site does not know.
    const base = dashboardSaved(tinted('9'))
    expect(dashboardSaveSchema.safeParse({ ...base, theme: { cards: 'BRIGHT' } }).success).toBe(
      false,
    )
    const [page] = base.pages
    const [first] = page?.items ?? []
    if (!page || !first) throw new Error('no item')
    const odd = { ...first, config: { ...first.config, tint: 'red' } }
    expect(
      dashboardSaveSchema.safeParse({ ...base, pages: [{ ...page, items: [odd] }] }).success,
    ).toBe(false)
  })

  it('leaves out the pictures that did not fit, and says so', async () => {
    const w = world('')
    const big = 'A'.repeat(CONTENT_FILE_LIMITS.bytes)
    const roomy = source('', w.dashboard)
    const file = buildContentFile({
      ...roomy,
      pictures: {
        ...roomy.pictures,
        '42': { name: 'banner.webp', kind: 'BANNER', alt: null, alt_en: null, data: big },
      },
    })
    expect(file.pictures.banner?.data).toBeNull()
    expect(file.pictures.logo?.data).toBe(PICTURE)
    expect(new TextEncoder().encode(contentFileText(file)).length).toBeLessThan(
      CONTENT_FILE_LIMITS.bytes,
    )
    expect(leftOutPictures(file)).toEqual(['banner.webp'])
    const there = world('9')
    const { made } = await importInto(file, there.here)
    expect(made.pictures).toEqual(['logo.webp'])
    expect(made.dashboards['Pasar Kerja Contoh']?.banner_file_id).toBeNull()

    const withoutLogo = buildContentFile({ ...roomy, pictures: {} })
    expect(leftOutPictures(withoutLogo).sort()).toEqual(['gambar', 'gambar'])
    const imported = await importInto(withoutLogo, there.here)
    const items = imported.made.dashboards['Pasar Kerja Contoh']?.pages[0]?.items ?? []
    expect(items.map((item) => item.type)).not.toContain('IMAGE')
  })

  it('stores only the pictures that a dashboard shows', async () => {
    const file = fileOf('', (w) => w.dashboard)
    const extra = { name: 'lain.webp', kind: 'IMAGE' as const, data: PICTURE }
    const padded = { ...file, pictures: { ...file.pictures, lain: extra } }
    expect(contentFileCounts(padded).pictures).toBe(2)
    const { made } = await importInto(padded, world('9').here)
    expect(made.pictures.sort()).toEqual(['banner.webp', 'logo.webp'])
  })

  it('names every column the workspace lacks, and refuses until it has them', () => {
    const file = fileOf('', (w) => w.story)
    const [openings, regions] = world('9').here as [ImportDatasetHere, ImportDatasetHere]
    const { tanggal_tayang: _gone, ...fewer } = openings.fields
    const matches = matchDatasets(file, [{ ...openings, fields: fewer }, regions])
    expect(matches[0]?.fields.filter((f) => !f.found).map((f) => f.key)).toEqual(['tanggal_tayang'])
    expect(importRefusals(matches)).toEqual([
      'IMPORT_MISSING_FIELDS|Lowongan Contoh: Tanggal Tayang (tanggal_tayang)',
    ])
    const preview = importPreview(file, matches, [
      { kind: 'DASHBOARD', title: 'Pasar Kerja Contoh' },
    ])
    expect(preview).toMatchObject({
      kind: 'STORY',
      title: 'Cerita Contoh',
      counts: { worksheets: 3, dashboards: 1, stories: 1, pictures: 2 },
      same_title: [{ kind: 'DASHBOARD', title: 'Pasar Kerja Contoh' }],
      left_out: [],
    })
    expect(preview.refusals).toHaveLength(1)
    // The formula of a calculated column is shown, so it can be made here first.
    expect(matches[0]?.fields.find((f) => f.key === 'rasio')?.formula).toBe(
      'SUM([jumlah]) / COUNT()',
    )
  })

  it('needs the link to the dataset a column is looked up in', () => {
    const file = fileOf('', (w) => w.dashboard)
    const [openings, regions] = world('9').here as [ImportDatasetHere, ImportDatasetHere]
    const matches = matchDatasets(file, [{ ...openings, links: [] }, regions])
    expect(matches[0]?.unlinked).toEqual(['wilayah-contoh'])
    expect(importRefusals(matches)).toEqual(['IMPORT_UNLINKED|Lowongan Contoh - Wilayah Contoh'])
    // The same dataset for both needs no link.
    const one = matchDatasets(
      file,
      [{ ...openings, fields: { ...openings.fields, pulau: '9121' } }],
      {
        'wilayah-contoh': '911',
      },
    )
    expect(importRefusals(one)).toEqual([])
  })

  it('picks a dataset by name, then by table, and lets a person choose another', () => {
    const file = fileOf('', (w) => w.dashboard)
    const [openings, regions] = world('9').here as [ImportDatasetHere, ImportDatasetHere]
    const partial = { ...openings, id: '800', fields: { provinsi: '8001' } }
    const otherTable = { ...openings, id: '700', table: 'lain' }
    const renamed = { ...openings, id: '600', name: 'Lowongan 2026' }
    const best = matchDatasets(file, [partial, renamed, otherTable, openings, regions])
    // Same name and every column: the one with the same table, not the oldest.
    expect(best[0]).toMatchObject({ chosen: '911', match: 'NAME', same_name: 3 })
    const byTable = matchDatasets(file, [renamed, regions])
    expect(byTable[0]).toMatchObject({ chosen: '600', match: 'TABLE', same_name: 0 })
    const none = matchDatasets(file, [regions])
    expect(none[0]).toMatchObject({ chosen: null, match: null })
    expect(importRefusals(none)).toContain('IMPORT_NO_DATASET|Lowongan Contoh')
    const chosen = matchDatasets(file, [renamed, openings, regions], { 'lowongan-contoh': '600' })
    expect(chosen[0]).toMatchObject({ chosen: '600', match: 'CHOSEN' })
    // A choice that is not in the workspace (any more) is no choice.
    const gone = matchDatasets(file, [openings, regions], { 'lowongan-contoh': '999' })
    expect(gone[0]).toMatchObject({ chosen: null, match: null })
  })

  it('lists what a file uses', () => {
    const uses = contentFileUses(fileOf('', (w) => w.story))
    expect(uses.datasets).toEqual(['lowongan-contoh', 'wilayah-contoh'])
    expect(uses.fields).toEqual({
      'lowongan-contoh': ['provinsi', 'jumlah', 'tanggal_tayang', 'rasio'],
      'wilayah-contoh': ['pulau'],
    })
    expect(uses.links).toEqual([['lowongan-contoh', 'wilayah-contoh']])
    expect(contentFileTitles(fileOf('', (w) => w.dashboard))).toEqual([
      { kind: 'WORKSHEET', title: 'Lowongan per Provinsi' },
      { kind: 'WORKSHEET', title: 'Rasio Lowongan' },
      { kind: 'DASHBOARD', title: 'Pasar Kerja Contoh' },
    ])
  })
})

describe('reading a content file', () => {
  const good = () =>
    JSON.parse(contentFileText(fileOf('', (w) => w.dashboard))) as Record<string, unknown>
  const problemsOf = (value: unknown) => {
    const read = readContentFile(value)
    return read.ok ? [] : read.problems
  }

  it('takes JSON only, of this site and a version it knows', () => {
    expect(isJsonFileName('Dashboard Contoh.JSON')).toBe(true)
    expect(isJsonFileName('dashboard.json.exe')).toBe(false)
    expect(parseContentFileText('{"format":')).toEqual({
      ok: false,
      problems: [{ code: 'IMPORT_NOT_JSON', where: 'file', message: 'Not JSON' }],
    })
    // Saved by a program that marks the text as UTF-8.
    expect(
      parseContentFileText(`\uFEFF${contentFileText(fileOf('', (w) => w.dashboard))}`).ok,
    ).toBe(true)
    expect(problemsOf([1, 2])[0]?.code).toBe('IMPORT_FORMAT')
    expect(problemsOf({ ...good(), format: 'tableau' })[0]?.code).toBe('IMPORT_FORMAT')
    expect(problemsOf({ ...good(), version: 2 })[0]).toMatchObject({ code: 'IMPORT_VERSION' })
  })

  it('names the part that points nowhere or that a save would refuse', () => {
    const file = good()
    const board = (file.dashboards as Record<string, DashboardSave>)['pasar-kerja-contoh']
    const items = board?.pages[0]?.items ?? []
    if (items[0]) items[0].worksheet_id = 'grafik-hilang'
    const problems = problemsOf(file)
    expect(problems).toContainEqual({
      code: 'IMPORT_BROKEN',
      where: 'Pasar Kerja Contoh',
      message: 'Unknown chart "grafik-hilang"',
    })
    const chart = good()
    const sheets = chart.worksheets as Record<string, Record<string, unknown>>
    if (sheets['rasio-lowongan']) sheets['rasio-lowongan'].chart_type = 'PIE3D'
    expect(problemsOf(chart)[0]).toMatchObject({ code: 'IMPORT_BROKEN', where: 'Rasio Lowongan' })
  })

  it('refuses settings that are not settings and clicks without their dataset', () => {
    const sly = good()
    const sheets = sly.worksheets as Record<string, Record<string, unknown>>
    sheets['rasio-lowongan'] = JSON.parse('{"__proto__": {"title": "x"}, "title": "y"}') as Record<
      string,
      unknown
    >
    expect(problemsOf(sly)[0]?.code).toBe('IMPORT_BROKEN')

    const story = JSON.parse(contentFileText(fileOf('', (w) => w.story))) as Record<string, unknown>
    const slides = (story.stories as Record<string, StorySave>)['cerita-contoh']?.slides ?? []
    const click = slides[0]?.state.clicks['grafik-provinsi']
    if (click) click.field = 'provinsi'
    expect(problemsOf(story)).toContainEqual({
      code: 'IMPORT_BROKEN',
      where: 'Cerita Contoh',
      message: 'Column "provinsi" needs its dataset ("data.provinsi")',
    })
  })
})

describe('the one translation of ids', () => {
  /** Marks every id it is asked for, so nothing can slip through unchanged. */
  const tag: ContentIds = {
    dataset: (id) => `D${id}`,
    field: (id, dataset) => `F${id}@${dataset ?? '-'}`,
    worksheet: (id) => `W${id}`,
    dashboard: (id) => `B${id}`,
    picture: (id) => `P${id}`,
  }

  it('reaches every setting that names something, and nothing else', () => {
    const w = world('')
    const { id: _id, ...chart } = w.perProvince
    expect(
      mapWorksheetIds({ ...chart, style: { ...chart.style, later: { field: '1' } } }, tag),
    ).toEqual({
      ...chart,
      dataset_id: 'D11',
      query: {
        ...chart.query,
        dims: [{ field: 'F111@11' }],
        series: { field: 'F121@11' },
        measures: [{ field: 'F112@11', agg: 'SUM', label: 'Lowongan' }],
        filters: [{ field: 'F113@11', grain: 'MONTH', op: 'LAST', count: 12 }],
      },
      // Unknown style settings stay exactly as they are.
      style: { ...chart.style, later: { field: '1' } },
    })
    // Row counts have no column.
    expect(mapWorksheetIds(w.total, tag).query.measures[1]).toEqual({ field: null, agg: 'COUNT' })

    const board = mapDashboardIds(w.dashboard, tag)
    expect(board.banner_file_id).toBe('P42')
    const items = board.pages[0]?.items ?? []
    expect(items.map((i) => [i.worksheet_id, i.file_id])).toEqual([
      ['W21', null],
      ['W22', null],
      [null, null],
      [null, 'P41'],
      [null, null],
      [null, null],
      [null, null],
    ])
    expect(items[6]?.config).toEqual({
      key: 'tabel-rinci',
      dataset: 'D11',
      columns: ['F111@11', 'F121@11', 'F112@11'],
    })
    expect(items[2]?.config.targets).toEqual([
      { dataset: 'D11', field: 'F111@11' },
      { dataset: 'D11', field: 'F121@11' },
    ])
    expect(items[2]?.config.default).toEqual({ values: ['Bali'] })
    expect(items[4]?.config).toEqual(w.dashboard.pages[0]?.items[4]?.config)
    expect(board.interaction).toEqual(w.dashboard.interaction)

    const story = mapStoryIds(w.story, tag)
    expect(story.slides.map((s) => [s.worksheet_id, s.dashboard_id])).toEqual([
      [null, 'B31'],
      ['W23', null],
    ])
    expect(story.slides[0]?.state).toEqual({
      page: 'utama',
      filters: { 'saring-provinsi': { values: ['Riau'] } },
      clicks: { 'grafik-provinsi': { field: 'F111@-', values: ['Riau'] } },
    })
    // The originals are left alone.
    expect(w.dashboard.banner_file_id).toBe('42')
  })

  it('walks broken input without failing, so the schema can say what is wrong', () => {
    expect(mapWorksheetIds({ dataset_id: 5, query: 'x', style: null }, tag)).toEqual({
      dataset_id: 5,
      query: 'x',
      style: null,
    })
    expect(mapDashboardIds({ pages: [null, { items: 'none' }] }, tag)).toEqual({
      pages: [null, { items: 'none' }],
    })
    expect(mapStoryIds({ slides: [{ state: { clicks: [] } }] }, tag)).toEqual({
      slides: [{ state: { clicks: [] } }],
    })
  })
})

describe('updating a dashboard from a file', () => {
  it('tells a chart that is the same from one that changed, whatever the order of its settings', () => {
    const saved = asSaved(world('9').perProvince)
    const shuffled = Object.fromEntries(Object.entries(saved).reverse())
    expect(sameWorksheet(saved, shuffled)).toBe(true)
    // What a save does not take (an id, a version) does not make it another chart.
    expect(sameWorksheet(saved, { ...saved, id: '77', current_version: 4 })).toBe(true)
    expect(sameWorksheet(saved, { ...saved, title: 'Lowongan Lain' })).toBe(false)
    expect(sameWorksheet(saved, { ...saved, style: { ...saved.style, legend: 'NONE' } })).toBe(
      false,
    )
    expect(sameWorksheet(null, null)).toBe(false)
  })

  it('keeps the pictures a dashboard shows when the file leaves their contents out', async () => {
    const file = fileOf('', (w) => w.dashboard)
    const light: ContentFile = {
      ...file,
      pictures: Object.fromEntries(
        Object.entries(file.pictures).map(([key, picture]) => [key, { ...picture, data: null }]),
      ),
    }
    const there = world('9')
    const matches = matchDatasets(light, there.here)
    const uploaded: string[] = []
    const dashboards: DashboardSave[] = []
    await makeContentFile(
      light,
      {
        datasets: Object.fromEntries(matches.map((match) => [match.ref, match.chosen ?? ''])),
        fields: Object.fromEntries(there.here.map((dataset) => [dataset.id, dataset.fields])),
        // Found on the dashboard that is updated, by kind and name.
        pictures: { banner: '777', logo: '778' },
      },
      {
        picture: async (picture) => {
          uploaded.push(picture.name)
          return '0'
        },
        worksheet: async () => '921',
        dashboard: async (body) => {
          dashboards.push(body)
          return '931'
        },
        story: async () => '951',
      },
    )
    expect(uploaded).toEqual([])
    const [dashboard] = dashboards
    if (!dashboard) throw new Error('The file holds no dashboard')
    expect(dashboard.banner_file_id).toBe('777')
    const images = dashboard.pages.flatMap((page) => page.items).filter((i) => i.type === 'IMAGE')
    expect(images?.length).toBeGreaterThan(0)
    expect(images?.every((item) => item.file_id === '778')).toBe(true)

    // Not kept: gone from the dashboard, as with a new import.
    expect(withoutLeftOutPictures(dashboard, light).banner_file_id).toBe('777')
    const bare = withoutLeftOutPictures({ banner_file_id: 'banner', pages: [] }, light)
    expect(bare.banner_file_id).toBeNull()
  })

  it('describes the parts of a file as JSON Schema for whoever writes one', () => {
    const schemas = contentFileJsonSchemas('Kunci berkas atau kolom')
    for (const schema of Object.values(schemas)) {
      const text = JSON.stringify(schema)
      expect(text).not.toContain('base_version')
      expect(text).toContain('"description":"Kunci berkas atau kolom"')
    }
    expect(JSON.stringify(schemas.worksheet)).toContain('"chart_type"')
    expect(JSON.stringify(schemas.dashboard)).toContain('"pages"')
    expect(fileKeyOf('Lowongan Kerja 2026', 'data')).toBe('lowongan-kerja-2026')
    expect(fileKeyOf('!!!', 'data')).toBe('data')
  })
})
