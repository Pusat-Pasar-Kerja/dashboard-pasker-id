import type { ToolbarButton } from '@dashboard/shared'
import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { SharePage } from '../pages/SharePage'
import { count, dashboard, publicDashboard } from '../test/board'
import { renderPages } from '../test/render'
import { onALaptop } from '../test/sized'

/** The tools of a dashboard, which share the width on a phone. Made-up dashboard only. */

onALaptop()

function open(toolbar: ToolbarButton[]) {
  const bundle = dashboard()
  return renderPages([{ path: '/lihat/:slug', element: <SharePage /> }], {
    at: '/lihat/lowongan-contoh',
    source: {
      getShare: () => Promise.resolve(publicDashboard({ bundle, toolbar })),
      askShare: (_slug, body) => Promise.resolve(count(bundle, body)),
      countUse: () => Promise.resolve(undefined),
    },
  })
}

describe('the tools of a dashboard', () => {
  it('go in two even rows on a phone where more than six would be too narrow to touch', async () => {
    const seven: ToolbarButton[] = [
      'UNDO',
      'REDO',
      'RESET',
      'REFRESH',
      'DOWNLOAD',
      'FULLSCREEN',
      'SHARE',
    ]
    const view = open(seven)
    const tools = await screen.findByRole('toolbar', { name: 'Alat Dashboard' })
    expect(within(tools).getAllByRole('button')).toHaveLength(7)
    expect(tools).toHaveClass('max-sm:grid', 'max-sm:grid-cols-4')
    view.unmount()

    open(['UNDO', 'REDO', 'RESET', 'SHARE'])
    const few = await screen.findByRole('toolbar', { name: 'Alat Dashboard' })
    expect(within(few).getAllByRole('button')).toHaveLength(4)
    expect(few).not.toHaveClass('max-sm:grid')
  })
})
