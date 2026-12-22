import type { QueryResult } from '@dashboard/shared'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it } from 'vitest'
import { createI18n } from '../../i18n'
import { emptyDraft, type WorksheetDraft } from './model'
import { StylePanel } from './StylePanel'

/** The colour of a key figure, which an imported dashboard may bring. Made-up figures only. */

const result = {
  dims: [],
  measures: [{ label: 'Jumlah Baris', label_en: null, format: {}, additive: true }],
  rows: [{ d: [], m: [1204] }],
  totals: [],
  has_series: false,
  masked: 0,
  truncated: false,
  members: 1,
  source_rows: 1204,
} as unknown as QueryResult

const figure: WorksheetDraft = {
  ...emptyDraft,
  dataset_id: '1',
  chart_type: 'KPI',
  query: { dims: [], measures: [{ field: null, agg: 'COUNT' }], filters: [] },
  style: { color: '#10a493' },
}

function Builder() {
  const [draft, setDraft] = useState(figure)
  return (
    <>
      <StylePanel
        draft={draft}
        result={result}
        fields={new Map()}
        onStyle={(change) => setDraft((now) => ({ ...now, style: change(now.style) }))}
      />
      <output data-testid="style">{JSON.stringify(draft.style)}</output>
    </>
  )
}
const kept = () => JSON.parse(screen.getByTestId('style').textContent ?? '{}') as unknown

describe('the colour of a key figure', () => {
  it('shows the colour it came with, takes another, and goes back to the usual ink', async () => {
    render(
      <I18nextProvider i18n={createI18n('id')}>
        <Builder />
      </I18nextProvider>,
    )
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Warna Angka: Hijau Toska' }))
    await user.click(screen.getByRole('button', { name: 'Biru' }))
    expect(kept()).toEqual({ color: '#1f6cbc' })
    await user.click(screen.getByRole('button', { name: 'Warna Angka: Biru' }))
    await user.click(screen.getByRole('button', { name: 'Kembali ke Bawaan' }))
    expect(kept()).toEqual({})
    expect(screen.getByRole('button', { name: 'Warna Angka: Bawaan' })).toBeInTheDocument()
  })
})
