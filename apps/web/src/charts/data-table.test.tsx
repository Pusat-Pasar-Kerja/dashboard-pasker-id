import type { QueryResult } from '@dashboard/shared'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createI18n } from '../i18n'
import { onALaptop } from '../test/sized'
import { DataTable } from './DataTable'
import type { ChartWords } from './shape'

/** A table wider than a phone becomes one card per row. Made-up figures only. */

// The card of a phone: 330 px.
onALaptop(330)

const words: ChartWords = {
  none: 'Tanpa Keterangan',
  other: 'Lainnya',
  hidden: 'Tidak Ditampilkan',
  yes: 'Ya',
  no: 'Tidak',
  rows: 'Jumlah Baris',
  total: 'Total',
}

const measure = (label: string, field: string) => ({
  label,
  label_en: null,
  agg: 'SUM' as const,
  field,
  calc: null,
  format: {},
  additive: true,
})

const result: QueryResult = {
  dims: [{ field: '1', label: 'Provinsi', label_en: 'Province', type: 'TEXT', grain: null }],
  has_series: false,
  measures: [measure('Laki-laki', '2'), measure('Perempuan', '3'), measure('Jumlah Orang', '4')],
  rows: [
    { d: ['Bali'], m: [10, 20, 30] },
    { d: ['Riau'], m: [5, 2, 7] },
    { d: ['Banten'], m: [7, 1, 8] },
  ],
  totals: [22, 23, 45],
  members: 3,
  masked: 0,
  truncated: false,
  source_rows: 3,
  stamp: { as_of: '2026-11-30', refreshed_at: null },
}

let wide: { mockRestore: () => void } | null = null

/** The table needs `width` px; the card has 330. */
function open(width: number) {
  wide = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(width)
  const onPick = vi.fn()
  render(
    <I18nextProvider i18n={createI18n('id')}>
      <DataTable
        result={result}
        style={{}}
        locale="id"
        words={words}
        caption="Lowongan per Provinsi"
        colors={['#1d4ed8']}
        onPick={onPick}
      />
    </I18nextProvider>,
  )
  return { onPick, user: userEvent.setup() }
}

const cardNames = () =>
  within(screen.getByRole('list'))
    .getAllByRole('listitem')
    .map((card) => card.querySelector('p')?.textContent)

afterEach(() => {
  wide?.mockRestore()
  wide = null
})

describe('a table on a phone', () => {
  it('keeps its columns while they fit', () => {
    open(320)
    expect(screen.getByRole('table')).toBeInTheDocument()
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
  })

  it('becomes one card per row when it is too wide, with every figure named', async () => {
    const { onPick, user } = open(640)
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(cardNames()).toEqual(['Bali', 'Riau', 'Banten', 'Total'])
    const bali = within(screen.getByRole('list')).getAllByRole('listitem')[0] as HTMLElement
    const pairs = [...bali.querySelectorAll('dt')].map((dt) => [
      dt.textContent,
      dt.nextElementSibling?.textContent,
    ])
    expect(pairs).toEqual([
      ['Laki-laki', '10'],
      ['Perempuan', '20'],
      ['Jumlah Orang', '30'],
    ])
    const total = within(screen.getByRole('list')).getAllByRole('listitem')[3] as HTMLElement
    expect(within(total).getByText('45')).toBeInTheDocument()

    // The cards are ordered without the heads of the columns.
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Urutkan' }),
      'Jumlah Orang: Terkecil Dulu',
    )
    expect(cardNames()).toEqual(['Riau', 'Banten', 'Bali', 'Total'])
    await user.selectOptions(screen.getByRole('combobox', { name: 'Urutkan' }), 'Provinsi: Z–A')
    expect(cardNames()).toEqual(['Riau', 'Banten', 'Bali', 'Total'])
    await user.selectOptions(screen.getByRole('combobox', { name: 'Urutkan' }), 'Urutan Bawaan')
    expect(cardNames()).toEqual(['Bali', 'Riau', 'Banten', 'Total'])

    // A tap on a card chooses its province, as a tap on the row of the table did.
    await user.click(screen.getByRole('button', { name: 'Riau' }))
    expect(onPick).toHaveBeenCalledWith(
      { key: 'Riau', other: false, label: 'Riau' },
      result.dims[0],
    )
  })
})
