import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it } from 'vitest'
import { createI18n } from '../../i18n'
import { DatasetPage } from '../../pages/data/DatasetPage'
import { checkFormula } from '../fields'
import { dataset, field, person, showPage, space, total } from '../test-kit'
import { FormulaInput } from './FormulaInput'

/** Formula examples under an empty formula box of a new calculated column. Made-up data. */

function open() {
  const shown = dataset({
    fields: [
      field(),
      total(),
      field({
        id: '53',
        field_key: 'tanggal_posting',
        label: 'Tanggal Posting',
        data_type: 'DATE',
      }),
    ],
  })
  return showPage(
    '/ruang/:code/data/:id',
    <DatasetPage />,
    '/ruang/CONTOH/data/5?tab=kolom',
    {
      getCurrentUser: () => Promise.resolve(person(false)),
      getWorkspace: () => Promise.resolve(space({ role_code: 'EDITOR' })),
      getDataset: () => Promise.resolve(shown),
    },
    { elsewhere: ['/ruang/:code/data'] },
  )
}

const COLUMNS = [
  field(),
  total(),
  field({ id: '53', field_key: 'tanggal_posting', label: 'Tanggal Posting', data_type: 'DATE' }),
]

function box(locale: 'id' | 'en', perRow = false) {
  return render(
    <I18nextProvider i18n={createI18n(locale)}>
      <FormulaInput
        value=""
        onChange={() => undefined}
        checked={checkFormula('', COLUMNS)}
        fields={COLUMNS}
        self={null}
        tried={false}
        perRow={perRow}
      />
    </I18nextProvider>,
  )
}

describe('formula examples', () => {
  it('keep the Indonesian words of the data on an English screen', () => {
    box('en')
    const recent = screen.getByRole('button', { name: /^Time Groups/ })
    // The words are values readers see as they are; the function names follow the screen.
    expect(recent).toHaveTextContent("'Sampai 7 Hari'")
    expect(recent).toHaveTextContent('REFERENCE_DATE()')
  })

  it('leave out the functions that add rows up when the formula is for a filter', () => {
    box('id', true)
    expect(screen.queryByRole('button', { name: /^SUM\(/ })).toBeNull()
    expect(screen.getByRole('button', { name: /^IF\(/ })).toBeVisible()
    expect(screen.getByRole('textbox', { name: /^Rumus/ })).toHaveAttribute(
      'placeholder',
      "IF([jumlah] >= 10, 'Besar', 'Kecil')",
    )
    box('id')
    expect(screen.getAllByRole('button', { name: /^SUM\(/ })).toHaveLength(1)
  })

  it('fill an empty formula with the likeliest column, then make way for it', async () => {
    const { user } = open()
    await user.click(await screen.findByRole('button', { name: 'Tambah Kolom Hitungan' }))
    expect(screen.getByRole('heading', { name: 'Contoh Rumus' })).toBeVisible()
    await user.click(screen.getByRole('button', { name: /^Kelompok Waktu/ }))
    expect(screen.getByRole('textbox', { name: /^Rumus/ })).toHaveValue(
      "IF(DAYS_BETWEEN([tanggal_posting], TANGGAL_ACUAN()) <= 7, 'Sampai 7 Hari', IF(DAYS_BETWEEN([tanggal_posting], TANGGAL_ACUAN()) <= 30, '8 sampai 30 Hari', 'Lebih dari 30 Hari'))",
    )
    expect(screen.queryByRole('heading', { name: 'Contoh Rumus' })).toBeNull()
  })

  it('offer every template the columns of the data allow', async () => {
    const { user } = open()
    await user.click(await screen.findByRole('button', { name: 'Tambah Kolom Hitungan' }))
    expect(screen.getByRole('button', { name: /^Kelompok Angka/ })).toBeVisible()
    expect(screen.getByRole('button', { name: /^Terisi atau Kosong/ })).toBeVisible()
    // Text, number and date columns are all here, so all six show.
    expect(
      screen.getAllByRole('button', {
        name: /^(Status Aktif|Masih Berlaku|Kelompok|Terisi|Mengandung)/,
      }),
    ).toHaveLength(6)
  })
})
