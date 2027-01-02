import { EMPTY_STATE, type CanvasItem, type DashboardState } from '@dashboard/shared'
import { QueryClient } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemberColors } from '../charts/palette'
import { createI18n } from '../i18n'
import { saveFile } from '../lib/download'
import { count, dashboard } from '../test/board'
import { recorder } from '../test/canvas'
import { words } from '../test/slides'
import type { Board } from './board-context'
import { saveBoard } from './save-board'
import type { BoardSource } from './source'
import type { BoardControls } from './use-board-state'

/** The picture of a page as a file, drawn on a stand-in canvas. Made-up vacancies only. */

vi.mock(import('../lib/download'), async (load) => ({ ...(await load()), saveFile: vi.fn() }))

let drawn = recorder()
let heights: number[] = []

beforeEach(() => {
  drawn = recorder()
  heights = []
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
    this: HTMLCanvasElement,
  ) {
    return drawn.contextOf(this)
  } as unknown as HTMLCanvasElement['getContext'])
  // The mark of the site is a path, which jsdom does not know.
  vi.stubGlobal('Path2D', class {})
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
    this: HTMLCanvasElement,
    done: BlobCallback,
  ) {
    heights.push(this.height)
    done(new Blob(['gambar']))
  })
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const item = (
  type: CanvasItem['type'],
  config: CanvasItem['config'],
  y: number,
  h: number,
): CanvasItem => ({
  type,
  worksheet_id: null,
  file_id: null,
  config,
  layout: { lg: { x: 0, y, w: 12, h } },
})

/** Saves the first page as a picture, with these things below its charts. */
async function picture(below: CanvasItem[], state: DashboardState = EMPTY_STATE) {
  const bundle = dashboard()
  const page = bundle.pages[0]
  if (!page) throw new Error('The made-up dashboard has no page')
  page.items.push(...below)
  const source: BoardSource = {
    id: 'tes',
    place: { kind: 'PUBLIC', slug: 'lowongan-contoh' },
    ask: async (key, asked) =>
      count(bundle, { items: [key], state: asked }).results[key] ?? { error: 'BROKEN' },
    rows: () => Promise.reject(new Error('A file never asks for detail rows')),
    fileUrl: (id) => id,
  }
  const board: Board = {
    bundle,
    page,
    state,
    controls: { original: EMPTY_STATE } as BoardControls,
    source,
    palette: 'PASKER',
    colors: new MemberColors(),
    stamps: {},
    fieldName: (id) => id,
    downloads: true,
  }
  const queryClient = new QueryClient()
  await saveBoard({ how: 'png', board, queryClient, locale: 'id', words, t: createI18n('id').t })
  return { height: heights.at(-1), name: vi.mocked(saveFile).mock.lastCall?.[1] }
}

describe('a page as a picture', () => {
  const note = (y: number) =>
    item('TEXT', { key: 'catatan', text: 'Catatan di bawah tabel.' }, y, 2)

  it('closes the space of a table of detail rows, which no file holds', async () => {
    const without = await picture([note(18)])
    const table = item('ROWS', { key: 'lowongan', dataset: '1', title: 'Daftar Lowongan' }, 18, 30)
    const withTable = await picture([table, note(48)])
    expect(without.height).toBeGreaterThan(0)
    expect(withTable.height).toBe(without.height)
    expect(drawn.texts).toContain('Catatan di bawah tabel.')
    expect(drawn.texts).not.toContain('Daftar Lowongan')
  })

  it('writes each filter with what was chosen, and names the file after it', async () => {
    const plain = await picture([])
    expect(drawn.texts).toContain('Semua')
    expect(plain.name).toMatch(/^Lowongan Contoh 2026 \d{4}-\d{2}-\d{2}\.png$/)

    drawn.texts.length = 0
    const filtered = await picture([], { filters: { provinsi: { values: ['Riau'] } }, clicks: {} })
    expect(drawn.texts).toContain('Riau')
    expect(drawn.texts).toContain('Filter: Provinsi: Riau')
    expect(drawn.texts).not.toContain('Semua')
    expect(filtered.name).toMatch(/^Lowongan Contoh 2026 \(Riau\) \d{4}-\d{2}-\d{2}\.png$/)
  })
})
