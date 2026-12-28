import {
  chartStyleSchema,
  querySchema,
  type BundleField,
  type WorksheetBundle,
} from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import { showsTheSame } from '../src/content/bundle.js'

/** A made-up column as versions saved before 0.6.0 kept it: without the two newer keys. */
const OLD_FIELD: BundleField = {
  id: '1',
  dataset_id: '9',
  key: 'provinsi',
  label: 'Provinsi',
  label_en: 'Province',
  type: 'TEXT',
  role: 'DIMENSION',
  aggregation: 'NONE',
  format: {},
  description: 'Provinsi tempat kerja.',
  description_en: null,
}

const version = (field: BundleField): WorksheetBundle => ({
  kind: 'WORKSHEET',
  worksheet: {
    id: '5',
    dataset_id: '9',
    title: 'Lowongan per Provinsi',
    title_en: null,
    subtitle: null,
    subtitle_en: null,
    note: null,
    note_en: null,
    chart_type: 'BAR',
    query: querySchema.parse({ dims: [{ field: '1' }] }),
    style: chartStyleSchema.parse({}),
  },
  datasets: {
    '9': {
      id: '9',
      name: 'Lowongan Contoh',
      name_en: null,
      source_label: 'Data Contoh',
      source_label_en: null,
      classification: 'TERBUKA',
      fields: { '1': field },
    },
  },
})

describe('whether a version shows the same', () => {
  it('ignores the keys that versions saved before 0.6.0 did not have', () => {
    // The same column as it is read today: nothing a visitor would see has changed.
    const today = { ...OLD_FIELD, description_public: false, formula_text: null }
    expect(showsTheSame(version(OLD_FIELD), version(today))).toBe(true)
  })

  it('counts a description switched on for readers, and a changed description', () => {
    const open = { ...OLD_FIELD, description_public: true, formula_text: null }
    expect(showsTheSame(version(OLD_FIELD), version(open))).toBe(false)
    const reworded = { ...OLD_FIELD, description: 'Provinsi tempat bekerja.' }
    expect(showsTheSame(version(OLD_FIELD), version(reworded))).toBe(false)
  })
})
