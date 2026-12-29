import {
  contentFileProblems,
  importPreview,
  matchDatasets,
  parseContentFileText,
  type DatasetDetail,
  type DatasetFieldDto,
} from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import { createI18n } from '../i18n'
import { joinKit, kitExample, kitFileName, makeKit } from './kit'
import { KIT_TEXTS } from './kit-texts'

// Made-up datasets: names, columns and rules only, as the kit carries them.
function field(key: string, over: Partial<DatasetFieldDto> = {}): DatasetFieldDto {
  return {
    id: String(key.length * 7 + key.charCodeAt(0)),
    field_key: key,
    label: key[0]?.toUpperCase() + key.slice(1),
    label_en: null,
    description: null,
    description_en: null,
    description_public: false,
    field_role: 'DIMENSION',
    data_type: 'TEXT',
    default_aggregation: 'NONE',
    formula: null,
    format: {},
    is_hidden: false,
    used_by: 0,
    ...over,
  }
}

function dataset(over: Partial<DatasetDetail>): DatasetDetail {
  return {
    id: '1',
    name: 'Contoh',
    name_en: null,
    description: null,
    source_kind: 'TABLE',
    source_label: 'Pusat Contoh',
    classification_code: 'TERBUKA',
    is_people: false,
    status_code: 'READY',
    row_count: 120,
    stamp: { as_of: '2026-12-20', refreshed_at: '2026-12-21T01:00:00.000Z' },
    attention: null,
    worksheet_count: 0,
    updated_at: '2026-12-21T01:00:00.000Z',
    workspace_id: '9',
    connection: { id: '3', name: 'Koneksi Contoh' },
    source: { kind: 'TABLE', table: 'tabel_rahasia_contoh' },
    source_file_name: null,
    prep_steps: [],
    data_producer: null,
    source_label_en: 'Sample Centre',
    people_field_key: null,
    min_cell_size: 10,
    exact_people: false,
    row_access_code: 'NONE',
    mask_order: [],
    live_rows: null,
    drop_alert_percent: 10,
    refresh_interval_minutes: null,
    next_refresh_at: null,
    fields: [],
    relations: [],
    can_view_rows: false,
    row_level: 'NONE',
    latest: null,
    ...over,
  } as DatasetDetail
}

const seekers = dataset({
  id: '11',
  name: 'Pencari Kerja Contoh',
  name_en: 'Sample Job Seekers',
  is_people: true,
  classification_code: 'TERBATAS',
  fields: [
    field('provinsi', { label: 'Provinsi', label_en: 'Province', description: 'Tempat tinggal.' }),
    field('tanggal_daftar', { label: 'Tanggal Daftar', data_type: 'DATE' }),
    field('jumlah', {
      label: 'Jumlah Orang',
      label_en: 'People',
      field_role: 'MEASURE',
      data_type: 'INTEGER',
      default_aggregation: 'MAX',
    }),
    field('status_aktif', { label: 'Status Aktif', formula: 'IF([jumlah] > 0, "Aktif", "Tidak")' }),
    field('nik_samaran', { label: 'Nomor Samaran', is_hidden: true }),
  ],
  relations: [
    {
      id: '5',
      left_dataset: { id: '11', name: 'Pencari Kerja Contoh' },
      right_dataset: { id: '12', name: 'Wilayah Contoh' },
      left_field: 'provinsi',
      right_field: 'nama',
    },
  ],
})
const regions = dataset({
  id: '12',
  name: 'Wilayah Contoh',
  fields: [field('nama', { label: 'Nama Wilayah' })],
})
const draft = dataset({ id: '13', name: 'Data Belum Siap', status_code: 'DRAFT' })

const input = {
  workspace: { code: 'RUANG-CONTOH', name: 'Ruang Contoh' },
  datasets: [regions, draft, seekers],
  made: new Date('2026-12-29T03:00:00.000Z'),
  version: '0.7.0',
}

describe('the AI kit', () => {
  it('makes six files whose every mark is filled in', () => {
    const t = createI18n('id').t
    const files = makeKit(t, KIT_TEXTS.id, { ...input, locale: 'id' })
    expect(files.map((file) => file.name)).toEqual([
      '00-mulai-di-sini.md',
      '01-data-dan-kolom.md',
      '02-format-berkas.md',
      '03-grafik-dan-rumus.md',
      '04-aturan-tampilan.md',
      '05-daftar-periksa.md',
    ])
    for (const file of files) expect(file.text).not.toMatch(/\{\{\w+\}\}/)
    expect(files[0]?.text).toContain('Ruang Contoh (`RUANG-CONTOH`)')
    expect(files[0]?.text).toContain('Kamu membantu menyusun dashboard')
  })

  it('lists ready datasets and shown columns, never a table or a row', () => {
    const t = createI18n('id').t
    const files = makeKit(t, KIT_TEXTS.id, { ...input, locale: 'id' })
    const data = files[1]?.text ?? ''
    expect(data).toContain('## Pencari Kerja Contoh')
    expect(data).toContain('## Wilayah Contoh')
    expect(data).not.toContain('Data Belum Siap')
    expect(data).toContain('`pencari-kerja-contoh`')
    expect(data).toContain('Tempat tinggal.')
    expect(data).toContain('Kolom hitungan: `IF([jumlah] > 0, "Aktif", "Tidak")`.')
    expect(data).toContain('kurang dari 10 orang disamarkan')
    expect(data).toContain('`wilayah-contoh` (Wilayah Contoh) lewat `provinsi` = `nama`')
    expect(data).not.toContain('nik_samaran')
    for (const file of files) expect(file.text).not.toContain('tabel_rahasia_contoh')
  })

  it('carries an example that the import takes as it is', () => {
    const t = createI18n('id').t
    const example = kitExample(t, input.datasets)
    expect(example?.dataset.name).toBe('Pencari Kerja Contoh')
    const files = makeKit(t, KIT_TEXTS.id, { ...input, locale: 'id' })
    const block = /```json\n(\{\n {2}"format"[\s\S]*?)\n```/.exec(files[2]?.text ?? '')?.[1]
    const reading = parseContentFileText(block ?? '')
    expect(reading.ok).toBe(true)
    if (!reading.ok) return
    expect(contentFileProblems(reading.file)).toEqual([])
    const here = [seekers, regions].map((one) => ({
      id: one.id,
      name: one.name,
      source_kind: one.source_kind,
      table: null,
      fields: Object.fromEntries(one.fields.map((f) => [f.field_key, f.id])),
      links: one.relations.map((relation) => relation.right_dataset.id),
    }))
    const matches = matchDatasets(reading.file, here)
    expect(matches.map((match) => [match.match, match.chosen])).toEqual([['NAME', '11']])
    expect(importPreview(reading.file, matches, []).refusals).toEqual([])
    // About people there is no largest value, so the key figure adds up instead.
    expect(block).toContain('"agg": "SUM"')
    // Both languages, whichever one the screen is in.
    expect(block).toContain('"title": "Contoh Dashboard Pencari Kerja Contoh"')
    expect(block).toContain('"title_en": "Sample Dashboard: Sample Job Seekers"')
  })

  it('writes the schemas without the version a save starts from', () => {
    const t = createI18n('en').t
    const files = makeKit(t, KIT_TEXTS.en, { ...input, locale: 'en' })
    const format = files[2]?.text ?? ''
    const schemas = [...format.matchAll(/```json\n(\{\n {2}"\$schema"[\s\S]*?)\n```/g)]
    expect(schemas).toHaveLength(3)
    for (const [, schema] of schemas) {
      const parsed = JSON.parse(schema ?? '') as Record<string, unknown>
      expect(JSON.stringify(parsed)).not.toContain('base_version')
      expect(JSON.stringify(parsed)).toContain('wilayah.nama')
    }
  })

  it('says it all in English on an English screen, and joins into one file', () => {
    const t = createI18n('en').t
    const files = makeKit(t, KIT_TEXTS.en, { ...input, locale: 'en' })
    expect(files.map((file) => file.name)).toEqual([
      '00-start-here.md',
      '01-datasets-and-columns.md',
      '02-file-format.md',
      '03-charts-and-formulas.md',
      '04-look-rules.md',
      '05-checklist.md',
    ])
    expect(files[0]?.text).toContain('You help build dashboards')
    expect(files[3]?.text).toContain('| `KPI` | Key Figure |')
    expect(files[5]?.text).toContain('- [ ] ')
    const whole = joinKit(files)
    for (const file of files) expect(whole).toContain(`<!-- ${file.name} -->`)
    expect(kitFileName('ai-kit', 'RUANG-CONTOH')).toBe('ai-kit-ruang-contoh')
  })
})
