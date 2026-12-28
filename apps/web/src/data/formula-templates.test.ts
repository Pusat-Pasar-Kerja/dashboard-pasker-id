import { describe, expect, it } from 'vitest'
import { checkFormula } from './fields'
import {
  columnsFor,
  TEMPLATE_WORDS,
  TEMPLATES,
  templateFormula,
  type TemplateField,
  type TemplateKey,
} from './formula-templates'

/** Ready-made formulas for filters. Made-up columns of a list of vacancies. */

const column = (field_key: string, data_type: TemplateField['data_type'], label = field_key) => ({
  field_key,
  label,
  label_en: null,
  data_type,
  formula: null,
})
const FIELDS: TemplateField[] = [
  column('provinsi', 'TEXT', 'Provinsi'),
  column('tanggal_posting', 'DATE', 'Tanggal Posting'),
  column('tanggal_berakhir', 'DATE', 'Tanggal Berakhir'),
  column('tanggal_berakhir_normalized', 'DATE', 'Tanggal Berakhir (Dirapikan)'),
  column('jumlah_lowongan_orang', 'INTEGER', 'Jumlah Lowongan'),
  { ...column('total_lowongan', 'DECIMAL'), formula: 'SUM([jumlah_lowongan_orang])' },
]
const say = (template: TemplateKey) => (word: string) => `${template}:${word}`

describe('ready-made formulas', () => {
  it('each read as a column of words, in both languages', () => {
    for (const template of TEMPLATES) {
      const [first] = columnsFor(template, FIELDS)
      expect(first, template).toBeDefined()
      for (const locale of ['id', 'en'] as const) {
        const text = templateFormula(template, first!.field_key, say(template), locale)
        const read = checkFormula(text, FIELDS)
        expect(read, `${template} ${locale}: ${text}`).toMatchObject({
          ok: true,
          aggregate: false,
          type: 'text',
        })
        for (const word of TEMPLATE_WORDS[template]) expect(text).toContain(`${template}:${word}`)
      }
    }
  })

  it('count days with the functions of the page language', () => {
    const id = templateFormula('ACTIVE_REFERENCE', 'tanggal_berakhir', () => 'x', 'id')
    expect(id).toBe("IF([tanggal_berakhir] >= TANGGAL_ACUAN(), 'x', 'x')")
    expect(templateFormula('ACTIVE_TODAY', 'tanggal_berakhir', () => 'x', 'en')).toContain(
      'TODAY()',
    )
    expect(templateFormula('RECENT', 'tanggal_posting', () => 'x', 'en')).toContain(
      'DAYS_BETWEEN([tanggal_posting], REFERENCE_DATE())',
    )
  })

  it('pick the column a person most likely means', () => {
    const keys = (template: TemplateKey) =>
      columnsFor(template, FIELDS).map((field) => field.field_key)
    expect(keys('ACTIVE_REFERENCE')).toEqual([
      'tanggal_berakhir_normalized',
      'tanggal_berakhir',
      'tanggal_posting',
    ])
    expect(keys('RECENT')[0]).toBe('tanggal_posting')
    // A total has one value for all the rows, so it cannot be put in groups.
    expect(keys('NUMBER_GROUPS')).toEqual(['jumlah_lowongan_orang'])
    expect(keys('FILLED')).toEqual(['provinsi'])
  })

  it('leave quotes out of the words, so the formula still reads', () => {
    const text = templateFormula('CONTAINS', 'provinsi', () => "Jum'at", 'id')
    expect(text).toBe("IF(CONTAINS([provinsi], 'Jumat'), 'Jumat', 'Jumat')")
    expect(checkFormula(text, FIELDS).ok).toBe(true)
  })

  it('fit no data without a column of their kind', () => {
    expect(columnsFor('NUMBER_GROUPS', [column('provinsi', 'TEXT')])).toEqual([])
  })
})
