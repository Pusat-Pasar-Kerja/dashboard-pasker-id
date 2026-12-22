import type { BundleField, Locale } from '@dashboard/shared'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it } from 'vitest'
import { createI18n } from '../../i18n'
import { emptyDraft, type WorksheetDraft } from './model'
import { StylePanel } from './StylePanel'

/** Which figures a chart of several writes on itself. Made-up vacancies and wages. */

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
    field('5', { label: 'Provinsi', label_en: 'Province' }),
    field('6', {
      label: 'Jumlah Lowongan',
      label_en: 'Vacancies',
      type: 'INTEGER',
      role: 'MEASURE',
      aggregation: 'SUM',
    }),
    field('7', {
      label: 'Rata-rata Upah',
      label_en: 'Average Wage',
      type: 'DECIMAL',
      role: 'MEASURE',
      aggregation: 'AVG',
    }),
  ].map((f) => [f.id, f]),
)

const combo: WorksheetDraft = {
  ...emptyDraft,
  dataset_id: '1',
  chart_type: 'COMBO',
  query: {
    dims: [{ field: '5' }],
    measures: [
      { field: '6', agg: 'SUM' },
      { field: '7', agg: 'AVG', mark: 'LINE', axis: 'RIGHT' },
    ],
    filters: [],
  },
}

function Builder({ start }: { start: WorksheetDraft }) {
  const [draft, setDraft] = useState(start)
  return (
    <>
      <StylePanel
        draft={draft}
        result={null}
        fields={fields}
        onStyle={(change) => setDraft((now) => ({ ...now, style: change(now.style) }))}
      />
      <output data-testid="style">{JSON.stringify(draft.style)}</output>
    </>
  )
}
const open = (start: WorksheetDraft, locale: Locale = 'id') =>
  render(
    <I18nextProvider i18n={createI18n(locale)}>
      <Builder start={start} />
    </I18nextProvider>,
  )
const kept = () => JSON.parse(screen.getByTestId('style').textContent ?? '{}') as unknown

describe('the figures a chart of several writes', () => {
  it('are chosen one by one, in both languages, and kept only where they differ', async () => {
    for (const [locale, words] of [
      [
        'id',
        {
          title: 'Angka yang Ditulis',
          hint: 'Pilih angka mana yang ditulis di grafik. Semuanya tetap ada di "Lihat Tabel".',
          all: 'Tulis Angkanya di Grafik',
          bars: /Jumlah Lowongan/,
          line: /Rata-rata Upah/,
        },
      ],
      [
        'en',
        {
          title: 'Figures Written on the Chart',
          hint: 'Choose which figures are written on the chart. "View Table" always has them all.',
          all: 'Write Figures on the Chart',
          bars: /Vacancies/,
          line: /Average Wage/,
        },
      ],
    ] as const) {
      const view = open(combo, locale)
      const user = userEvent.setup()
      const list = screen.getByRole('region', { name: words.title })
      expect(within(list).getByText(words.hint)).toBeVisible()
      const bars = within(list).getByRole('checkbox', { name: words.bars })
      const line = within(list).getByRole('checkbox', { name: words.line })
      // Bars with a line write nothing by themselves.
      expect(bars).not.toBeChecked()
      expect(line).not.toBeChecked()
      await user.click(bars)
      expect(kept()).toEqual({ measure_labels: [true] })
      await user.click(line)
      expect(kept()).toEqual({ measure_labels: [true, true] })
      await user.click(bars)
      expect(kept()).toEqual({ measure_labels: [null, true] })
      await user.click(line)
      expect(kept()).toEqual({})
      // With the chart's switch on the bars write their figures, and can still keep quiet.
      await user.click(screen.getByRole('checkbox', { name: words.all }))
      expect(bars).toBeChecked()
      expect(line).not.toBeChecked()
      await user.click(bars)
      expect(kept()).toEqual({ labels: true, measure_labels: [false] })
      view.unmount()
    }
  })

  it('are not asked for one figure alone, or for a chart split by colour', () => {
    const one = { ...combo, chart_type: 'BAR' as const }
    for (const draft of [
      { ...one, query: { ...one.query, measures: [{ field: '6', agg: 'SUM' as const }] } },
      { ...one, query: { ...one.query, series: { field: '5' } } },
    ]) {
      const view = open(draft)
      expect(screen.getByRole('checkbox', { name: 'Tulis Angkanya di Grafik' })).toBeVisible()
      expect(screen.queryByRole('region', { name: 'Angka yang Ditulis' })).toBeNull()
      view.unmount()
    }
  })
})
