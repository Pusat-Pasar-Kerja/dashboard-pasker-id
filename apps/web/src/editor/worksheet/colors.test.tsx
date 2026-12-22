import type { BundleField, QueryResult } from '@dashboard/shared'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it } from 'vitest'
import { createI18n } from '../../i18n'
import { emptyDraft, type WorksheetDraft } from './model'
import { StylePanel } from './StylePanel'

const province: BundleField = {
  id: '5',
  dataset_id: '1',
  key: 'provinsi',
  label: 'Provinsi',
  label_en: 'Province',
  type: 'TEXT',
  role: 'DIMENSION',
  aggregation: 'NONE',
  format: {},
  description: null,
  description_en: null,
}
const result = {
  dims: [{ field: '5', label: 'Provinsi', label_en: 'Province', type: 'TEXT', grain: null }],
  measures: [{ label: 'Jumlah Baris', label_en: null, format: {}, additive: true }],
  rows: [
    { d: ['Bali'], m: [10] },
    { d: ['Riau'], m: [7] },
  ],
  totals: [],
  has_series: false,
  masked: 0,
  truncated: false,
  members: 2,
  source_rows: 2,
} as unknown as QueryResult

const bars: WorksheetDraft = {
  ...emptyDraft,
  dataset_id: '1',
  chart_type: 'BAR',
  query: { dims: [{ field: '5' }], measures: [{ field: null, agg: 'COUNT' }], filters: [] },
}

/** The style panel as the builder holds it; the style it keeps is written out to be read. */
function Builder() {
  const [draft, setDraft] = useState(bars)
  return (
    <>
      <StylePanel
        draft={draft}
        result={result}
        fields={new Map([['5', province]])}
        onStyle={(change) => setDraft((now) => ({ ...now, style: change(now.style) }))}
      />
      <output data-testid="style">{JSON.stringify(draft.style)}</output>
    </>
  )
}
const open = () =>
  render(
    <I18nextProvider i18n={createI18n('id')}>
      <Builder />
    </I18nextProvider>,
  )
const kept = () => JSON.parse(screen.getByTestId('style').textContent ?? '{}') as unknown

describe('choosing the colours of a chart', () => {
  it('works from the keyboard, and goes back to the default', async () => {
    open()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Warna Utama: Bawaan' }))
    await user.tab()
    expect(screen.getByRole('button', { name: 'Biru' })).toHaveFocus()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('button', { name: 'Hijau Toska' })).toHaveFocus()
    await user.keyboard('{End}{Home}{ArrowRight}{Enter}')

    const trigger = screen.getByRole('button', { name: 'Warna Utama: Hijau Toska' })
    expect(trigger).toHaveFocus()
    expect(kept()).toEqual({ color: '#10a493' })
    await user.click(trigger)
    expect(screen.getByRole('button', { name: 'Hijau Toska' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await user.click(screen.getByRole('button', { name: 'Kembali ke Bawaan' }))
    expect(kept()).toEqual({})
    expect(screen.getByRole('button', { name: 'Warna Utama: Bawaan' })).toBeInTheDocument()
  })

  it('takes a colour code, and says plainly when it is hard to see', async () => {
    open()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Warna Utama: Bawaan' }))
    const code = screen.getByRole('textbox', { name: 'Kode Warna' })
    await user.type(code, '#ffee00')
    expect(kept()).toEqual({ color: '#ffee00' })
    const panel = screen.getByRole('group', { name: 'Warna Utama: #FFEE00' })
    expect(
      within(panel).getByText(/^Sulit dilihat di latar terang: kontrasnya 1,2:1/),
    ).toBeVisible()
    await user.clear(code)
    await user.type(code, '#12')
    expect(within(panel).getByText('Kode warna ini belum lengkap.')).toBeInTheDocument()
    expect(kept()).toEqual({ color: '#ffee00' })
    // Three digits count once the field is left.
    await user.clear(code)
    await user.type(code, '#16b')
    expect(kept()).toEqual({ color: '#ffee00' })
    await user.tab()
    expect(kept()).toEqual({ color: '#1166bb' })
  })

  it('gives each bar a colour of its own, in this chart only', async () => {
    open()
    const user = userEvent.setup()
    await user.click(screen.getByText('Warna per Kategori'))
    await user.click(screen.getByRole('button', { name: 'Warna Riau: Bawaan' }))
    await user.click(screen.getByRole('button', { name: 'Merah Mawar' }))
    expect(kept()).toEqual({ colors: { Riau: '#be123c' } })
    expect(screen.getByRole('button', { name: 'Warna Riau: Merah Mawar' })).toBeInTheDocument()
  })
})
