import type { BundleWorksheet, DashboardBundle, DataStamp } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import { createI18n } from '../i18n'
import { sourceLines } from './source-lines'

const { t } = createI18n('id')

const worksheet = (id: string, dataset_id: string): BundleWorksheet => ({
  id,
  dataset_id,
  title: `Grafik ${id}`,
  title_en: null,
  subtitle: null,
  subtitle_en: null,
  note: null,
  note_en: null,
  chart_type: 'BAR',
  query: { dims: [], measures: [{ field: null, agg: 'COUNT' }], filters: [] },
  style: {},
})

const dataset = (id: string, name: string, source: string) => ({
  id,
  name,
  name_en: null,
  source_label: source,
  source_label_en: null,
  classification: 'TERBUKA' as const,
  fields: {},
})

/** Six copies of one source, as on the Persediaan dashboard, and one from elsewhere. */
const bundle: DashboardBundle = {
  kind: 'DASHBOARD',
  title: 'Contoh',
  title_en: null,
  description: null,
  description_en: null,
  banner_file_id: null,
  theme: {},
  interaction: {},
  pages: [],
  worksheets: {
    '1': worksheet('1', '11'),
    '2': worksheet('2', '12'),
    '3': worksheet('3', '13'),
    '4': worksheet('4', '14'),
  },
  datasets: {
    '11': dataset('11', 'Pencari Kerja: Profil', 'Contoh Sumber'),
    '12': dataset('12', 'Pencari Kerja: Pendidikan', 'Contoh Sumber'),
    '13': dataset('13', 'Pencari Kerja: Keterampilan', 'Contoh Sumber'),
    '14': dataset('14', 'Lowongan Contoh', 'Sumber Lain'),
  },
}

const stamp = (as_of: string, refreshed_at: string): DataStamp => ({ as_of, refreshed_at })
const stamps: Record<string, DataStamp> = {
  '11': stamp('2026-12-01', '2026-12-23T01:47:00Z'),
  '12': stamp('2026-12-01', '2026-12-23T02:43:00Z'),
  '13': stamp('2026-12-01', '2026-12-23T02:10:00Z'),
  '14': stamp('2026-11-30', '2026-12-22T03:00:00Z'),
}

describe('the lines on where the figures come from', () => {
  it('give one line to data that share a source and a date, with the latest update', () => {
    const lines = sourceLines({ bundle, stamps }, 'id', t, { withTime: true })
    expect(lines).toEqual([
      {
        name: null,
        text: 'Sumber: Contoh Sumber · Data per 1 Desember 2026 · Diperbarui 23 Des 2026, 09.43 WIB',
      },
      {
        name: 'Lowongan Contoh',
        text: 'Sumber: Sumber Lain · Data per 30 November 2026 · Diperbarui 22 Des 2026, 10.00 WIB',
      },
    ])
  })

  it('keep the name of data that stands alone, and apart when its date differs', () => {
    const apart = { ...stamps, '12': stamp('2026-11-01', '2026-12-23T02:43:00Z') }
    const lines = sourceLines({ bundle, stamps: apart }, 'id', t, {
      worksheets: [worksheet('1', '11'), worksheet('2', '12')],
    })
    expect(lines).toEqual([
      { name: 'Pencari Kerja: Profil', text: 'Sumber: Contoh Sumber · Data per 1 Desember 2026' },
      {
        name: 'Pencari Kerja: Pendidikan',
        text: 'Sumber: Contoh Sumber · Data per 1 November 2026',
      },
    ])
    const one = sourceLines({ bundle, stamps }, 'id', t, { worksheets: [worksheet('4', '14')] })
    expect(one).toEqual([
      { name: 'Lowongan Contoh', text: 'Sumber: Sumber Lain · Data per 30 November 2026' },
    ])
  })
})
