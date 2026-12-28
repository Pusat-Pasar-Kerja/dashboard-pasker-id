import { LOCALES, type DatasetHealthDto, type SystemHealthDto } from '@dashboard/shared'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { createI18n, resources } from '../../i18n'
import { ApiClientError } from '../../services/api-client'
import { renderPages } from '../../test/render'
import { expectSoundPage } from '../../test/sound-page'
import { HealthPage } from './HealthPage'

/** "Kesehatan Sistem" with made-up answers from the server. */
const GB = 1024 ** 3
const MB = 1024 ** 2

const dataset = (parts: Partial<DatasetHealthDto> = {}): DatasetHealthDto => ({
  id: '11',
  name: 'Lowongan Harian',
  name_en: 'Daily Vacancies',
  workspace: { code: 'PASAR-KERJA', name: 'Pasar Kerja', name_en: 'Labour Market' },
  source_kind: 'TABLE',
  refresh_interval_minutes: 1440,
  last_success_at: '2026-12-22T23:00:00.000Z',
  last_result: { status: 'READY', at: '2026-12-22T23:00:00.000Z', error_message: null },
  state: 'OK',
  problem: null,
  ...parts,
})

const HEALTHY: SystemHealthDto = {
  // 14.30 WIB.
  checked_at: '2026-12-23T07:30:00.000Z',
  // The server runs the version of these screens.
  version: { state: 'OK', problem: null, value: __APP_VERSION__ },
  backup: {
    state: 'OK',
    problem: null,
    name: '20261223-024500-nightly',
    created_at: '2026-12-22T19:45:00.000Z',
    bytes: 1.2 * GB,
  },
  disk: { state: 'OK', problem: null, free_bytes: 112.95 * GB, total_bytes: 240 * GB },
  database: { state: 'OK', problem: null, bytes: 350 * MB },
  datasets: { state: 'OK', items: [dataset()] },
}

const TROUBLED: SystemHealthDto = {
  ...HEALTHY,
  backup: {
    state: 'PERLU',
    problem: 'OLD',
    name: '20261219-024500-nightly',
    created_at: '2026-12-18T19:45:00.000Z',
    bytes: 900 * MB,
  },
  disk: { state: 'PERLU', problem: 'LOW', free_bytes: 4.99 * GB, total_bytes: 50 * GB },
  datasets: {
    state: 'PERLU',
    items: [
      dataset({
        id: '12',
        name: 'Angkatan Kerja',
        name_en: null,
        state: 'PERLU',
        problem: 'FAILED',
        last_result: {
          status: 'FAILED',
          at: '2026-12-23T06:00:00.000Z',
          error_message: 'SOURCE_OFF',
        },
      }),
      dataset({
        id: '13',
        name: 'Pelatihan Kerja',
        name_en: null,
        state: 'PERLU',
        problem: 'LATE',
        refresh_interval_minutes: 60,
      }),
      dataset({ id: '14', name: 'Unggahan Bulanan', source_kind: 'FILE', name_en: null }),
      dataset(),
    ],
  },
}

const page = (source: Parameters<typeof renderPages>[1] = {}) =>
  renderPages([{ path: '/', element: <HealthPage /> }], source)

describe.each(LOCALES)('system health (%s)', (locale) => {
  const text = resources[locale].common.admin.health
  const state = text.state

  it('shows the five lines with their words, not only colours', async () => {
    page({ source: { getSystemHealth: () => Promise.resolve(HEALTHY) }, locale })
    expect(await screen.findByText(text.allOk)).toBeVisible()
    for (const title of [
      text.version.title,
      text.backup.title,
      text.disk.title,
      text.database.title,
      text.datasets.title,
    ]) {
      expect(screen.getByRole('heading', { level: 2, name: title })).toBeVisible()
    }
    expect(screen.getAllByText(state.OK).length).toBeGreaterThanOrEqual(6)
    expect(screen.queryByText(state.PERLU)).toBeNull()
    expect(screen.getByText(__APP_VERSION__)).toBeVisible()
    expect(screen.getByText('20261223-024500-nightly')).toBeVisible()
    expectSoundPage()
  })

  it('puts what needs a look first and says what to do', async () => {
    page({ source: { getSystemHealth: () => Promise.resolve(TROUBLED) }, locale })
    const names = [text.backup.title, text.disk.title, text.datasets.title].join(', ')
    expect(await screen.findByText(new RegExp(`${names}\\.$`))).toBeVisible()
    expect(screen.getByText(text.backup.problem.OLD)).toBeVisible()
    expect(screen.getByText(text.disk.problem.LOW)).toBeVisible()
    expect(screen.getByText('bash ops/dashboard.sh backup')).toBeVisible()

    const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1)
    expect(rows.map((row) => within(row).getAllByRole('link')[0]?.textContent)).toEqual([
      'Angkatan Kerja',
      'Pelatihan Kerja',
      'Unggahan Bulanan',
      locale === 'en' ? 'Daily Vacancies' : 'Lowongan Harian',
    ])
    const [failed, late] = rows as [HTMLElement, HTMLElement]
    expect(within(failed).getByRole('link')).toHaveAttribute('href', '/ruang/PASAR-KERJA/data/12')
    expect(within(failed).getByText(resources[locale].common.server.SOURCE_OFF)).toBeVisible()
    expect(within(failed).getByText(state.PERLU)).toBeVisible()
    const { t } = createI18n(locale)
    expect(within(late).getByText(t('admin.health.datasets.problem.LATE'))).toBeVisible()
    expectSoundPage()
  })

  it('says that there is no data yet', async () => {
    const empty = { ...HEALTHY, datasets: { state: 'OK' as const, items: [] } }
    page({ source: { getSystemHealth: () => Promise.resolve(empty) }, locale })
    expect(await screen.findByText(text.datasets.emptyTitle)).toBeVisible()
    expect(screen.getByText(text.datasets.empty)).toBeVisible()
    expectSoundPage()
  })
})

describe('system health in Indonesian', () => {
  it('writes times in WIB and sizes the Indonesian way, never rounding free space up', async () => {
    page({ source: { getSystemHealth: () => Promise.resolve(TROUBLED) } })
    expect(await screen.findByText('19 Des 2026, 02.45 WIB')).toBeVisible()
    expect(screen.getByText(/900 MB/)).toBeVisible()
    // 4,99 GB free stays under the limit of 5 GB, as its PERLU says.
    expect(screen.getByText('4,9 GB')).toBeVisible()
    expect(screen.getByText('Dari 50 GB di disk tempat data disimpan.')).toBeVisible()
    expect(screen.getByText('350 MB')).toBeVisible()
    expect(screen.getByText('Diperiksa 23 Des 2026, 14.30 WIB')).toBeVisible()
    expect(
      screen.getByText(
        '3 dari 5 hal perlu dilihat: Backup Terakhir, Ruang Disk Kosong, Pembaruan Data.',
      ),
    ).toBeVisible()
    expect(screen.getAllByText('Dengan Mengirim Berkas Baru').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Setiap Jam').length).toBeGreaterThan(0)
  })

  it('names what it could not read, with the command for the server team', async () => {
    const unread: SystemHealthDto = {
      ...HEALTHY,
      version: { state: 'PERLU', problem: 'UNKNOWN', value: 'unknown' },
      backup: { state: 'PERLU', problem: 'NOT_SET', name: null, created_at: null, bytes: null },
      disk: { state: 'PERLU', problem: 'UNREADABLE', free_bytes: null, total_bytes: null },
      database: { state: 'PERLU', problem: 'UNREADABLE', bytes: null },
    }
    page({ source: { getSystemHealth: () => Promise.resolve(unread) } })
    expect(await screen.findByText('Belum Diatur')).toBeVisible()
    expect(screen.getAllByText('Tidak Terbaca')).toHaveLength(3)
    expect(screen.queryByText('unknown')).toBeNull()
    for (const command of ['status', 'restart', 'logs']) {
      expect(screen.getByText(`bash ops/dashboard.sh ${command}`)).toBeVisible()
    }
    expect(screen.getByText(/^4 dari 5 hal perlu dilihat/)).toBeVisible()
    expectSoundPage()
  })

  it('asks for a look when the screens and the server run different versions', async () => {
    const behind: SystemHealthDto = {
      ...HEALTHY,
      version: { state: 'OK', problem: null, value: '0.1.0' },
    }
    page({ source: { getSystemHealth: () => Promise.resolve(behind) } })
    expect(
      await screen.findByText(
        `Tampilan di browser ini versi ${__APP_VERSION__}, sedangkan server versi 0.1.0. Muat ulang halaman ini dulu. Bila masih berbeda, minta tim server menjalankan pembaruan sekali lagi dan memeriksa layanannya.`,
      ),
    ).toBeVisible()
    expect(screen.getByText('0.1.0')).toBeVisible()
    expect(screen.getByText('bash ops/dashboard.sh status')).toBeVisible()
    expect(screen.getByText('1 dari 5 hal perlu dilihat: Versi yang Berjalan.')).toBeVisible()
    expectSoundPage()
  })

  it('checks again on request and when loading failed', async () => {
    const answer = vi
      .fn<() => Promise<SystemHealthDto>>()
      .mockRejectedValueOnce(new ApiClientError(500, 'INTERNAL_ERROR', 'Broken.', null))
      .mockResolvedValueOnce(HEALTHY)
      .mockResolvedValueOnce({ ...HEALTHY, checked_at: '2026-12-23T08:00:00.000Z' })
    page({ source: { getSystemHealth: answer } })
    const user = userEvent.setup()
    await user.click(
      within(await screen.findByRole('alert')).getByRole('button', { name: 'Coba Lagi' }),
    )
    expect(await screen.findByText('Diperiksa 23 Des 2026, 14.30 WIB')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Periksa Lagi' }))
    expect(await screen.findByText('Diperiksa 23 Des 2026, 15.00 WIB')).toBeVisible()
    await waitFor(() => expect(answer).toHaveBeenCalledTimes(3))
    expectSoundPage()
  })
})
