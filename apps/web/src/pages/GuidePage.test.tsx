import {
  LOCALES,
  type ContentFile,
  type ContentListItem,
  type CurrentUser,
  type DatabaseMapDto,
} from '@dashboard/shared'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { dataset, listItem } from '../data/test-kit'
import { resources } from '../i18n'
import type * as Download from '../lib/download'
import { saveFile } from '../lib/download'
import type { DataSource } from '../services/data-source'
import { person, renderPages } from '../test/render'
import { connection } from '../test/samples'
import { readText } from '../transfer/read-text'
import { expectSoundPage } from '../test/sound-page'
import { GuidePage } from './GuidePage'

// The browser's own download is not part of the test page.
vi.mock('../lib/download', async (importOriginal) => ({
  ...(await importOriginal<typeof Download>()),
  saveFile: vi.fn(),
}))

const open = (locale: 'id' | 'en') =>
  renderPages([{ path: '/panduan', element: <GuidePage /> }], { at: '/panduan', locale })

describe('guide', () => {
  it.each(LOCALES)(
    'has complete texts, and names buttons as the screens do (%s)',
    async (locale) => {
      open(locale)
      await screen.findByRole('heading', { level: 1 })
      expectSoundPage()
      const { nav, board } = resources[locale].common
      for (const name of [nav.requests, nav.shares, board.publish.ask, board.toolbar.SHARE]) {
        expect(screen.getAllByText(name, { selector: 'strong' }).length).toBeGreaterThan(0)
      }
    },
  )

  it('leads from every line of the contents to a part of the page', async () => {
    open('id')
    const [contents] = await screen.findAllByRole('navigation', {
      name: resources.id.common.guide.contents,
    })
    const links = within(contents as HTMLElement).getAllByRole('link')
    expect(links.length).toBeGreaterThan(20)
    for (const link of links) {
      const part = document.getElementById(link.getAttribute('href')?.slice(1) ?? '')
      expect(part).not.toBeNull()
      expect(within(part as HTMLElement).getAllByRole('heading')[0]).toHaveTextContent(
        link.textContent ?? '',
      )
    }
  })

  it('keeps the place that the sign-in page links to', async () => {
    open('id')
    await screen.findByRole('heading', { level: 1 })
    expect(document.getElementById('masuk')).toHaveTextContent(
      resources.id.common.guide.topic.signIn.title,
    )
  })

  it('shows a sample that adapts its height', async () => {
    open('id')
    const sample = await screen.findByText(/data-dashboard-pasker/)
    expect(sample).toHaveTextContent('/embed/nama-dashboard')
    expect(sample).toHaveTextContent('embed.js')
  })

  it.each(LOCALES)(
    'shows a picture under each step and enlarges it in the screen language (%s)',
    async (locale) => {
      const user = userEvent.setup()
      open(locale)
      const { guide, pagination } = resources[locale].common
      const say = (text: string, values: Record<string, string | number>) =>
        Object.entries(values).reduce((all, [k, v]) => all.replace(`{{${k}}}`, String(v)), text)
      const title = await screen.findByRole('heading', { name: guide.topic.filter.title })
      const topic = title.closest('section') as HTMLElement
      const steps = guide.topic.filter.steps
      const buttons = steps.map((_, i) =>
        within(topic).getByRole('button', { name: say(guide.picture.enlarge, { n: i + 1 }) }),
      )
      // Small pictures load only when the reader gets near them.
      expect(buttons[0]?.querySelector('img')).toHaveAttribute('loading', 'lazy')

      await user.click(buttons[1] as HTMLElement)
      const viewer = await screen.findByRole('dialog', { name: guide.topic.filter.title })
      const shows = (step: number) => {
        expect(within(viewer).getByRole('img').getAttribute('src')).toContain(
          `/${locale}/filter-${step}.webp`,
        )
        expect(
          within(viewer).getByText(say(guide.picture.stepOf, { n: step, total: steps.length })),
        ).toBeInTheDocument()
      }
      shows(2)
      expect(within(viewer).getByText(steps[1] as string, { exact: false })).toBeInTheDocument()

      const next = within(viewer).getByRole('button', { name: pagination.next })
      for (let step = 3; step <= steps.length; step++) {
        await user.click(next)
        shows(step)
      }
      expect(next).toBeDisabled()
      // The last step turns "next" off; the focus moves on instead of getting lost.
      expect(within(viewer).getByRole('button', { name: pagination.previous })).toHaveFocus()
      await user.keyboard('{ArrowLeft}'.repeat(steps.length))
      shows(1)
      expect(within(viewer).getByRole('button', { name: pagination.previous })).toBeDisabled()

      await user.keyboard('{Escape}')
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      expect(buttons[1]).toHaveFocus()
    },
  )

  it('gives a topic without steps one picture of its own', async () => {
    const user = userEvent.setup()
    open('id')
    const { guide, pagination } = resources.id.common
    const title = guide.topic.buttons.title
    await user.click(
      await screen.findByRole('button', {
        name: guide.picture.enlargeTopic.replace('{{title}}', title),
      }),
    )
    const viewer = await screen.findByRole('dialog', { name: title })
    expect(within(viewer).getByRole('img').getAttribute('src')).toContain('/id/buttons.webp')
    expect(within(viewer).queryByRole('button', { name: pagination.next })).toBeNull()
  })
})

// ---------------------------------------------------------------------------- for the data team

const dashboard = (more: Partial<ContentListItem> = {}): ContentListItem => ({
  id: '12',
  kind: 'DASHBOARD',
  title: 'Kebutuhan Contoh',
  title_en: 'Sample Demand',
  description: null,
  chart_type: null,
  dataset_id: null,
  dataset_name: null,
  parts: 2,
  updated_at: '2026-12-21T03:00:00.000Z',
  updated_by: null,
  share: null,
  sketch: [],
  visibility_code: 'PRIVATE',
  current_version: 3,
  published_version: null,
  published_at: null,
  pending: null,
  rejected: null,
  ...more,
})

const contentFile = (): ContentFile =>
  ({
    format: 'dashboard-pasker-id',
    version: 1,
    kind: 'DASHBOARD',
    root: 'kebutuhan-contoh',
    exported_at: '2026-12-21T03:00:00.000Z',
    datasets: {},
    worksheets: {},
    dashboards: {},
    stories: {},
    pictures: {},
  }) as ContentFile

const databaseMap = (): DatabaseMapDto => ({
  app: { host: '127.0.0.1', port: 3306, database: 'aplikasi_contoh', user: 'aplikasi' },
  connections: [
    {
      ...connection({ secret_name: 'SOURCE_UJI', has_password: false, secret_ready: true }),
      datasets: [
        {
          id: '5',
          name: 'Lowongan Contoh',
          workspace_code: 'PASAR-KERJA',
          workspace_name: 'Pasar Kerja',
          source_kind: 'TABLE',
          table: 'lowongan_contoh',
          status_code: 'READY',
        },
      ],
    },
  ],
  files: [],
})

const openAs = (user: CurrentUser | null, source: Partial<DataSource> = {}) =>
  renderPages([{ path: '/panduan', element: <GuidePage /> }], {
    at: '/panduan',
    locale: 'id',
    source: { getCurrentUser: () => Promise.resolve(user), ...source },
  })

describe('guide for the data team', () => {
  it('is there only for members who may edit, and the databases only for administrators', async () => {
    const visitor = openAs(null)
    await screen.findByRole('heading', { level: 1 })
    expect(document.getElementById('tim-data')).toBeNull()
    visitor.unmount()

    const reader = openAs(
      person({
        workspaces: [
          { id: '1', workspace_code: 'PASAR-KERJA', name: 'Pasar Kerja', role_code: 'VIEWER' },
        ],
      }),
    )
    await screen.findByRole('heading', { level: 1 })
    await waitFor(() => expect(document.getElementById('membaca')).not.toBeNull())
    expect(document.getElementById('tim-data')).toBeNull()
    reader.unmount()

    const editor = openAs(person(), { listContent: () => Promise.resolve([]) })
    expect(await screen.findByRole('heading', { level: 2, name: 'Untuk Tim Data' })).toBeVisible()
    expect(document.getElementById('paket-ai')).not.toBeNull()
    expect(document.getElementById('database-dan-akun')).toBeNull()
    expectSoundPage()
    editor.unmount()

    const getDatabaseMap = vi.fn(() => Promise.resolve(databaseMap()))
    openAs(person({ is_admin: true, system_role: 'ADMIN' }), {
      listContent: () => Promise.resolve([]),
      getDatabaseMap,
    })
    const part = await screen.findByRole('heading', { level: 3, name: 'Database dan Akun' })
    const section = part.closest('section') as HTMLElement
    expect(await within(section).findByText('aplikasi_contoh')).toBeVisible()
    expect(within(section).getByText('Database Contoh')).toBeVisible()
    expect(
      within(section).getByText('Di berkas pengaturan server (api.env), baris SOURCE_UJI.'),
    ).toBeVisible()
    expect(within(section).getByText(/tabel lowongan_contoh/)).toBeVisible()
    // Where a password is kept, never the password.
    expect(section).not.toHaveTextContent(/rahasia|secret123/i)
    expectSoundPage()
  })

  it('leads from every line of the contents to a part, the team part included', async () => {
    openAs(person({ is_admin: true, system_role: 'ADMIN' }), {
      listContent: () => Promise.resolve([]),
      getDatabaseMap: () => Promise.resolve(databaseMap()),
    })
    await screen.findByRole('heading', { level: 2, name: 'Untuk Tim Data' })
    const [contents] = screen.getAllByRole('navigation', {
      name: resources.id.common.guide.contents,
    })
    const links = within(contents as HTMLElement).getAllByRole('link')
    const team = links.filter((link) =>
      ['#tim-data', '#paket-ai', '#database-dan-akun'].includes(link.getAttribute('href') ?? ''),
    )
    expect(team).toHaveLength(3)
    for (const link of links) {
      const part = document.getElementById(link.getAttribute('href')?.slice(1) ?? '')
      expect(part).not.toBeNull()
      expect(within(part as HTMLElement).getAllByRole('heading')[0]).toHaveTextContent(
        link.textContent ?? '',
      )
    }
  })

  it('downloads the kit of the workspace as one Markdown file', async () => {
    const getDataset = vi.fn(() => Promise.resolve(dataset()))
    openAs(person(), {
      listContent: () => Promise.resolve([]),
      listDatasets: () =>
        Promise.resolve([listItem(), listItem({ id: '6', name: 'Draf', status_code: 'DRAFT' })]),
      getDataset,
    })
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Unduh Paket (.md)' }))
    expect(await screen.findByText('Paket untuk Pasar Kerja sudah diunduh.')).toBeVisible()
    // Only ready data goes into a kit.
    expect(getDataset).toHaveBeenCalledTimes(1)
    expect(getDataset).toHaveBeenCalledWith('PASAR-KERJA', '5')
    const [blob, name] = vi.mocked(saveFile).mock.lastCall ?? []
    expect(name).toBe('paket-ai-pasar-kerja.md')
    const text = await readText(blob ?? new Blob())
    expect(text).toContain('<!-- 01-data-dan-kolom.md -->')
    expect(text).toContain('## Lowongan Contoh')
    expect(text).not.toContain('`lowongan`')
  })

  it('offers the words for the assistant to copy', async () => {
    openAs(person(), { listContent: () => Promise.resolve([]) })
    const user = userEvent.setup()
    const copy = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
    await user.click(await screen.findByRole('button', { name: 'Salin Perintah' }))
    expect(copy).toHaveBeenCalledWith(resources.id.common.guide.team.promptText)
    expect(await screen.findByText('Perintah tersalin.')).toBeVisible()
  })

  it('downloads a dashboard for an assistant without its pictures', async () => {
    const exportContent = vi.fn<DataSource['exportContent']>(() => Promise.resolve(contentFile()))
    openAs(person(), {
      listContent: () =>
        Promise.resolve([dashboard(), dashboard({ id: '13', title: 'Persediaan Contoh' })]),
      exportContent,
    })
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Unduh Kebutuhan Contoh untuk AI' }))
    expect(await screen.findByText('Berkas Kebutuhan Contoh untuk AI sudah diunduh.')).toBeVisible()
    expect(exportContent).toHaveBeenCalledWith('PASAR-KERJA', 'DASHBOARD', '12', false)
    expect(vi.mocked(saveFile).mock.lastCall?.[1]).toBe('Kebutuhan Contoh.json')
    expect(screen.getAllByText('2 halaman', { exact: false })).toHaveLength(2)
  })

  it('names the ideas of Tableau as this site does', async () => {
    openAs(person(), { listContent: () => Promise.resolve([]) })
    const part = await screen.findByRole('heading', { level: 3, name: 'Dari Tableau ke DashBoard' })
    const section = part.closest('section') as HTMLElement
    expect(within(section).getByText('Calculated Field')).toBeVisible()
    expect(within(section).getByText('IF([a] > 0, "Ya", "Tidak")')).toBeVisible()
  })
})
