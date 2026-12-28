import type { CanvasItem, DashboardBundle } from '@dashboard/shared'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { dashboard } from '../../test/board'
import { renderPages } from '../../test/render'
import { FilterPanel } from './FilterPanel'

/** The editor's switch for "Dihitung per" in the settings of a filter. Made-up data only. */

/** The sample dashboard, with one more column counted from TANGGAL_ACUAN() or not. */
function withStatus(formula: string | null): DashboardBundle {
  const bundle = dashboard()
  const dataset = bundle.datasets['1']!
  const province = Object.values(dataset.fields)[0]!
  return {
    ...bundle,
    datasets: {
      '1': {
        ...dataset,
        fields: {
          ...dataset.fields,
          '99': { ...province, id: '99', key: 'status', label: 'Status', formula_text: formula },
        },
      },
    },
  }
}

function open(bundle: DashboardBundle, set = vi.fn()) {
  const item = bundle.pages[0]!.items.find((i) => i.config.key === 'provinsi') as CanvasItem
  renderPages([
    {
      path: '/',
      element: (
        <FilterPanel
          bundle={bundle}
          item={item}
          pageKey="ringkasan"
          parts={{ worksheets: bundle.worksheets, datasets: bundle.datasets }}
          set={set}
          onParts={vi.fn()}
        />
      ),
    },
  ])
  return set
}

describe('the switch for the reference date', () => {
  it('turns the choice on for readers, and off again', async () => {
    const set = open(withStatus("IF([tanggal] >= TANGGAL_ACUAN(), 'Aktif', 'Tidak Aktif')"))
    const box = await screen.findByRole('checkbox', { name: 'Tampilkan Pilihan Dihitung per' })
    expect(box).not.toBeChecked()
    expect(screen.getByText(/Pembaca memilih tanggal acuan/)).toBeVisible()
    await userEvent.click(box)
    expect(set).toHaveBeenLastCalledWith({ reference_choice: true })
  })

  it('says it changes nothing while no column counts from the reference date', async () => {
    open(withStatus(null))
    expect(await screen.findByText(/Belum ada kolom yang memakai TANGGAL_ACUAN\(\)/)).toBeVisible()
  })
})
