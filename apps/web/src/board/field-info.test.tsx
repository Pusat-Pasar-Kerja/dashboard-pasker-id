import type { BundleField, DashboardBundle } from '@dashboard/shared'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import { createI18n } from '../i18n'
import { SharePage } from '../pages/SharePage'
import { count, dashboard, publicDashboard } from '../test/board'
import { renderPages } from '../test/render'
import { onALaptop } from '../test/sized'
import { BoardContext, type Board } from './board-context'
import { FieldInfo } from './FieldInfo'

/** The (i) beside a filter: what the column means. Made-up words only. */

onALaptop()

/** The sample dashboard with a description on its province column. */
function described(description: string | null): DashboardBundle {
  const bundle = dashboard()
  const datasets = Object.fromEntries(
    Object.entries(bundle.datasets).map(([id, dataset]) => [
      id,
      {
        ...dataset,
        fields: Object.fromEntries(
          Object.entries(dataset.fields).map(([key, field]) => [
            key,
            field.key === 'provinsi' ? { ...field, description, description_public: true } : field,
          ]),
        ),
      },
    ]),
  )
  return { ...bundle, datasets }
}

function open(bundle: DashboardBundle) {
  renderPages([{ path: '/lihat/:slug', element: <SharePage /> }], {
    at: '/lihat/lowongan-contoh',
    source: {
      getShare: () => Promise.resolve(publicDashboard({ bundle })),
      askShare: vi.fn().mockImplementation((_slug, body) => Promise.resolve(count(bundle, body))),
      countUse: () => Promise.resolve(undefined),
    },
  })
}

describe('the (i) of a filter', () => {
  it('opens what the column means, for a reader of the public page', async () => {
    open(described('Provinsi tempat lowongan dibuka.'))
    const button = await screen.findByRole('button', { name: 'Keterangan Provinsi' })
    // The mark is drawn small; on a touch screen it takes a whole thumb (44 by 44).
    expect(button).toHaveClass('pointer-coarse:after:-inset-3')
    await userEvent.click(button)
    expect(await screen.findByText('Provinsi tempat lowongan dibuka.')).toBeVisible()
    // A reader never sees the words meant for editors.
    expect(screen.queryByText(/hanya terlihat oleh anggota/)).toBeNull()
  })

  it('is not there when the column has no description', async () => {
    open(described(null))
    await screen.findAllByText('Provinsi')
    expect(screen.queryByRole('button', { name: 'Keterangan Provinsi' })).toBeNull()
  })
})

const field = (more: Partial<BundleField>): BundleField => ({
  id: '31',
  dataset_id: '1',
  key: 'status_hitung',
  label: 'Status Dihitung',
  label_en: null,
  type: 'TEXT',
  role: 'DIMENSION',
  aggregation: 'NONE',
  format: {},
  description: null,
  description_en: null,
  ...more,
})

function inDraft(shown: BundleField) {
  const board = {
    source: { id: 'draft', place: { kind: 'DRAFT', code: 'UJI' }, ask: vi.fn(), rows: vi.fn() },
  } as unknown as Board
  render(
    <I18nextProvider i18n={createI18n('id')}>
      <BoardContext.Provider value={board}>
        <FieldInfo field={shown} name={shown.label} />
      </BoardContext.Provider>
    </I18nextProvider>,
  )
}

describe('the (i) in the dashboard editor', () => {
  it('also shows the formula of a calculated column, and who reads its description', async () => {
    inDraft(
      field({
        description: 'Aktif bila belum berakhir.',
        formula_text: "IF([tanggal_berakhir] >= TANGGAL_ACUAN(), 'Aktif', 'Tidak Aktif')",
      }),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Keterangan Status Dihitung' }))
    expect(screen.getByText('Rumus')).toBeVisible()
    expect(
      screen.getByText("IF([tanggal_berakhir] >= TANGGAL_ACUAN(), 'Aktif', 'Tidak Aktif')"),
    ).toBeVisible()
    expect(screen.getByText(/hanya terlihat oleh anggota ruang kerja/)).toBeVisible()
  })

  it('names a formula without a description, so the editor knows what to write', async () => {
    inDraft(field({ formula_text: "IF([jumlah] > 9, 'Banyak', 'Sedikit')" }))
    await userEvent.click(screen.getByRole('button', { name: 'Keterangan Status Dihitung' }))
    expect(screen.getByText(/Belum ada deskripsi/)).toBeVisible()
  })
})
