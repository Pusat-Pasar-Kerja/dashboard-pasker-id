import type { BundleField, Locale, QueryResult } from '@dashboard/shared'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it } from 'vitest'
import { createI18n } from '../../i18n'
import { emptyDraft, type WorksheetDraft } from './model'
import { StylePanel } from './StylePanel'

/** The level of a map: open, so the names decide, or chosen. Made-up vacancies. */

const field = (id: string, more: Partial<BundleField>): BundleField => ({
  id,
  dataset_id: '1',
  key: `kolom_${id}`,
  label: `Kolom ${id}`,
  label_en: null,
  type: 'TEXT',
  role: 'DIMENSION',
  aggregation: 'NONE',
  format: {},
  description: null,
  description_en: null,
  ...more,
})
const fields = new Map(
  [
    field('5', { label: 'Kabupaten/Kota', label_en: 'Regency/City' }),
    field('6', {
      label: 'Jumlah Lowongan',
      label_en: 'Vacancies',
      type: 'INTEGER',
      role: 'MEASURE',
      aggregation: 'SUM',
    }),
  ].map((f) => [f.id, f]),
)

const map: WorksheetDraft = {
  ...emptyDraft,
  dataset_id: '1',
  chart_type: 'MAP',
  query: { dims: [{ field: '5' }], measures: [{ field: '6', agg: 'SUM' }], filters: [] },
}

const answerOf = (names: string[]) =>
  ({
    dims: [{ field: '5', label: 'Kabupaten/Kota', label_en: null, type: 'TEXT', grain: null }],
    has_series: false,
    measures: [
      {
        label: 'Lowongan',
        label_en: null,
        agg: 'SUM',
        field: '6',
        calc: null,
        format: {},
        additive: true,
      },
    ],
    rows: names.map((name, i) => ({ d: [name], m: [i + 1] })),
    totals: [],
    members: names.length,
    masked: 0,
    truncated: false,
    source_rows: names.length,
    stamp: { as_of: null, refreshed_at: null },
  }) as unknown as QueryResult

const regencies = answerOf(['Kab. Bogor', 'Kota Bandung', 'Kota Adm. Jakarta Pusat'])
const provinces = answerOf(['Jawa Barat', 'Bali'])

function Builder({ start, result }: { start: WorksheetDraft; result: QueryResult | null }) {
  const [draft, setDraft] = useState(start)
  return (
    <>
      <StylePanel
        draft={draft}
        result={result}
        fields={fields}
        onStyle={(change) => setDraft((now) => ({ ...now, style: change(now.style) }))}
      />
      <output data-testid="style">{JSON.stringify(draft.style)}</output>
    </>
  )
}
const open = (start: WorksheetDraft, result: QueryResult | null, locale: Locale = 'id') =>
  render(
    <I18nextProvider i18n={createI18n(locale)}>
      <Builder start={start} result={result} />
    </I18nextProvider>,
  )
const style = () => JSON.parse(screen.getByTestId('style').textContent ?? '{}') as object

describe('the level of a map in the editor', () => {
  it('is left open at first, and tells what the names in the data are', () => {
    open(map, regencies)
    const level = screen.getByRole('group', { name: 'Tingkat Wilayah' })
    expect(level).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Otomatis' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Provinsi' })).not.toBeChecked()
    expect(screen.getByRole('radio', { name: 'Kabupaten/Kota' })).not.toBeChecked()
    expect(screen.getByText('Terbaca dari data: Kabupaten/Kota.')).toBeInTheDocument()
  })

  it('reads provinces from provinces, and says nothing before there are figures', () => {
    const { unmount } = open(map, provinces)
    expect(screen.getByText('Terbaca dari data: Provinsi.')).toBeInTheDocument()
    unmount()
    open(map, null)
    expect(screen.queryByText(/Terbaca dari data/)).toBeNull()
  })

  it('keeps a choice, and forgets it again with Otomatis', async () => {
    const user = userEvent.setup()
    open(map, provinces)
    await user.click(screen.getByRole('radio', { name: 'Kabupaten/Kota' }))
    expect(style()).toEqual({ map_level: 'REGENCY' })
    expect(screen.queryByText(/Terbaca dari data/)).toBeNull()
    await user.click(screen.getByRole('radio', { name: 'Provinsi' }))
    expect(style()).toEqual({ map_level: 'PROVINCE' })
    await user.click(screen.getByRole('radio', { name: 'Otomatis' }))
    expect(style()).toEqual({})
  })

  it('says why regencies get their borders when squares are chosen', async () => {
    const user = userEvent.setup()
    open(map, regencies)
    const why =
      'Kotak Sama Besar hanya ada untuk provinsi, jadi kabupaten/kota digambar sebagai Peta Wilayah.'
    expect(screen.queryByText(why)).toBeNull()
    await user.click(screen.getByRole('radio', { name: 'Kotak Sama Besar' }))
    expect(screen.getByText(why)).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: 'Provinsi' }))
    expect(screen.queryByText(why)).toBeNull()
  })

  it('writes the choice in English too', () => {
    open({ ...map, style: { map_level: 'REGENCY' } }, regencies, 'en')
    expect(screen.getByRole('group', { name: 'Region Level' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Regency/City' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Automatic' })).not.toBeChecked()
  })

  it('is offered for maps only', () => {
    open({ ...map, chart_type: 'BAR' }, regencies)
    expect(screen.queryByRole('group', { name: 'Tingkat Wilayah' })).toBeNull()
  })
})
