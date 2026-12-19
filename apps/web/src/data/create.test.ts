import type { SnapshotDto } from '@dashboard/shared'
import { describe, expect, it, vi } from 'vitest'
import type { DataSource } from '../services/data-source'
import { createData, untilRead, type CreationPlan, type Phase } from './create'
import { dataset, snapshot } from './test-kit'

const plan = (more: Partial<CreationPlan> = {}): CreationPlan => ({
  create: {
    name: 'Lowongan Contoh',
    source_label: 'Contoh',
    is_people: false,
    connection_id: '4',
    source: { kind: 'TABLE', table: 'lowongan' },
  },
  settings: {},
  columns: new Map(),
  ...more,
})

const answer = (snap: SnapshotDto, dropped: string[] = []) => ({
  dataset_id: '5',
  snapshot: snap,
  dropped,
})
const noWait = () => Promise.resolve()
const server = (more: Partial<DataSource>) => more as DataSource

describe('making a dataset', () => {
  it('asks again until a long reading has ended', async () => {
    const running = snapshot({ status_code: 'RUNNING' })
    const listSnapshots = vi
      .fn<DataSource['listSnapshots']>()
      .mockResolvedValueOnce([running])
      .mockResolvedValueOnce([snapshot()])
    const read = await untilRead(server({ listSnapshots }), 'CONTOH', answer(running), noWait)
    expect(read.status_code).toBe('READY')
    expect(listSnapshots).toHaveBeenCalledTimes(2)
  })

  it('sends nothing more when nothing was changed', async () => {
    const phases: Phase[] = []
    const made = await createData(
      server({ createDataset: () => Promise.resolve(answer(snapshot(), ['nik'])) }),
      'CONTOH',
      plan(),
      (phase) => phases.push(phase),
      noWait,
    )
    expect(made).toMatchObject({ id: '5', dropped: ['nik'], problem: null })
    expect(phases).toEqual(['SEND', 'READ'])
  })

  it('then applies names, types and protection, and waits for the second reading', async () => {
    const updateDataset = vi.fn<DataSource['updateDataset']>().mockResolvedValue({
      dataset: dataset(),
      refresh: answer(snapshot({ id: '91', row_count: 1100 })),
    })
    const made = await createData(
      server({
        createDataset: () => Promise.resolve(answer(snapshot())),
        getDataset: () => Promise.resolve(dataset()),
        updateDataset,
      }),
      'CONTOH',
      plan({
        settings: { data_producer: 'Unit Contoh' },
        columns: new Map([['jumlah', { label: 'Jumlah Lowongan' }]]),
      }),
      undefined,
      noWait,
    )
    const sent = updateDataset.mock.calls[0]?.[2]
    expect(sent?.data_producer).toBe('Unit Contoh')
    // The whole list goes along: a field that is left out would be deleted.
    expect(sent?.fields?.map((f) => f.label)).toEqual(['Provinsi', 'Jumlah Lowongan'])
    expect(made.snapshot.row_count).toBe(1100)
  })

  it('never hides that the data exists when a setting is refused', async () => {
    const problem = new Error('refused')
    const made = await createData(
      server({
        createDataset: () => Promise.resolve(answer(snapshot())),
        updateDataset: () => Promise.reject(problem),
      }),
      'CONTOH',
      plan({ settings: { min_cell_size: 25 } }),
      undefined,
      noWait,
    )
    expect(made).toMatchObject({ id: '5', problem })
  })

  it('does not ask for columns when the source could not be read', async () => {
    const made = await createData(
      server({
        createDataset: () =>
          Promise.resolve(answer(snapshot({ status_code: 'FAILED', error_message: 'FILE_GONE' }))),
      }),
      'CONTOH',
      plan({ columns: new Map([['jumlah', { label: 'Jumlah Lowongan' }]]) }),
      undefined,
      noWait,
    )
    expect(made.snapshot.status_code).toBe('FAILED')
    expect(made.problem).toBeNull()
  })
})
