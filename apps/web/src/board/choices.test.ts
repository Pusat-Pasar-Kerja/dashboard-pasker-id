import { EMPTY_STATE, type CanvasItem, type DashboardState } from '@dashboard/shared'
import { describe, expect, it } from 'vitest'
import { createI18n } from '../i18n'
import { dashboard } from '../test/board'
import { words } from '../test/slides'
import { choicesInWords, isChanged, namesForFile } from './choices'
import { fileName } from './files'
import type { BoardControls } from './use-board-state'

/** The made-up dashboard of two pages, with more settings on its province filter. */
function board(
  state: Partial<DashboardState>,
  filter: Partial<CanvasItem['config']> = {},
  original: DashboardState = EMPTY_STATE,
) {
  const bundle = dashboard()
  const item = bundle.pages[0]?.items[0] as CanvasItem
  item.config = { ...item.config, ...filter }
  return {
    bundle,
    state: { ...EMPTY_STATE, ...state },
    fieldName: (id: string) => id,
    controls: { original } as BoardControls,
  }
}
const job = (...parts: Parameters<typeof board>) => ({
  board: board(...parts),
  locale: 'id' as const,
  words,
  t: createI18n('id').t,
})

const RIAU = { filters: { provinsi: { values: ['Riau'] } } }
/** A click in the table, which the filter of the same column at the top shows too. */
const CLICKED = {
  filters: { provinsi: { values: ['Banten'] } },
  clicks: { tabel: { field: '11', values: ['Banten'] } },
}

describe('the choices in a file', () => {
  it('are said once when a click and the filter at the top say the same', () => {
    const asked = job(CLICKED)
    expect(choicesInWords(asked, asked.board.bundle.pages)).toEqual(['Provinsi: Banten'])
  })

  it('are only those that reach the chart, when the file holds one chart', () => {
    const apart = job(RIAU, { exclude: ['tabel'] })
    const { pages } = apart.board.bundle
    expect(choicesInWords(apart, pages, 'jumlah')).toEqual(['Provinsi: Riau'])
    expect(choicesInWords(apart, pages, 'tabel')).toEqual([])
    // A clicked chart keeps all its rows, so its own file does not claim the click either.
    const clicked = job(CLICKED)
    expect(choicesInWords(clicked, clicked.board.bundle.pages, 'tabel')).toEqual([])
    expect(choicesInWords(clicked, clicked.board.bundle.pages, 'jumlah')).toEqual([
      'Provinsi: Banten',
    ])
  })

  it('keep a click to the page it was made on', () => {
    const asked = job({ clicks: CLICKED.clicks }, { targets: [] })
    const [first, second] = asked.board.bundle.pages
    expect(choicesInWords(asked, first ? [first] : [])).toEqual(['Provinsi: Banten'])
    expect(choicesInWords(asked, second ? [second] : [])).toEqual([])
  })

  it('say so when the figures are counted for today', () => {
    const today = job({ reference: 'TODAY' }, { reference_choice: true })
    expect(choicesInWords(today, today.board.bundle.pages)).toEqual(['Dihitung per: Hari Ini'])
    // A dashboard without that choice keeps the date of the data, whatever its address says.
    const plain = job({ reference: 'TODAY' })
    expect(choicesInWords(plain, plain.board.bundle.pages)).toEqual([])
  })
})

describe('whether there is an original beside it', () => {
  it('compares with the first choices, and for one chart with its own question', () => {
    expect(isChanged(board({}))).toBe(false)
    expect(isChanged(board(RIAU))).toBe(true)
    expect(isChanged(board(RIAU, {}, { ...EMPTY_STATE, ...RIAU }))).toBe(false)
    expect(isChanged(board(RIAU, { exclude: ['tabel'] }), 'jumlah')).toBe(true)
    expect(isChanged(board(RIAU, { exclude: ['tabel'] }), 'tabel')).toBe(false)
  })
})

describe('the name of a file', () => {
  const NOON = Date.parse('2027-01-02T05:00:00.000Z')
  const named = (names: string[], title = 'Kebutuhan Tenaga Kerja') =>
    fileName(title, 'pdf', names, NOON)

  it('tells the file with choices from the original', () => {
    const chosen = job(RIAU)
    const { pages } = chosen.board.bundle
    expect(namesForFile(chosen, pages)).toEqual(['Riau'])
    expect(namesForFile(job({}), pages)).toEqual([])
    // The choice the editor set was taken away: every province, and nothing to name.
    const cleared = job(
      { filters: { provinsi: { values: [] } } },
      { default: { values: ['Bali'] } },
    )
    expect(namesForFile(cleared, pages)).toEqual(['Tanpa Filter'])
    // That same choice is part of the original, so the name leaves it out.
    expect(namesForFile(job({}, { default: { values: ['Bali'] } }), pages)).toEqual([])
  })

  it('is the title, the choices and the day', () => {
    expect(named([])).toBe('Kebutuhan Tenaga Kerja 2027-01-02.pdf')
    expect(named(['Kota Depok', 'Perempuan'])).toBe(
      'Kebutuhan Tenaga Kerja (Kota Depok, Perempuan) 2027-01-02.pdf',
    )
    expect(named(['Laki-laki/Perempuan'], 'Lowongan: 2026?')).toBe(
      'Lowongan 2026 (Laki-laki Perempuan) 2027-01-02.pdf',
    )
  })

  it('stays short, and says how many choices it left out', () => {
    const provinces = ['Aceh', 'Bali', 'Banten', 'Bengkulu', 'Gorontalo', 'Jambi', 'Jawa Barat']
    expect(named([...provinces, 'Jawa Tengah', 'Jawa Timur'])).toBe(
      'Kebutuhan Tenaga Kerja (Aceh, Bali, Banten, Bengkulu, Gorontalo, Jambi, Jawa Barat, +2) 2027-01-02.pdf',
    )
    const long = 'Administrasi Pemerintahan, Pertahanan, dan Jaminan Sosial Wajib'
    expect(named([long])).toBe(
      'Kebutuhan Tenaga Kerja (Administrasi Pemerintahan, Pertahanan…) 2027-01-02.pdf',
    )
    expect(named([long, long], 'x'.repeat(200)).length).toBeLessThan(160)
  })
})
