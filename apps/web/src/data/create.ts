import type { DatasetDetail, FieldType, RefreshAnswer, SnapshotDto } from '@dashboard/shared'
import type { DataSource } from '../services/data-source'
import { isEmpty, toInput } from './fields'

type CreateInput = Parameters<DataSource['createDataset']>[1]
type Settings = Omit<Parameters<DataSource['updateDataset']>[2], 'fields'>

export interface CreationPlan {
  create: CreateInput
  /** What the first request does not take: protection, producer. Only what differs. */
  settings: Settings
  /** Columns that got another name or type, by field key. */
  columns: Map<string, { label?: string; type?: FieldType }>
}

export interface Created {
  id: string
  snapshot: SnapshotDto
  dropped: string[]
  /** The data exists, but this could not be saved afterwards. */
  problem: unknown
}

export type Phase = 'SEND' | 'READ' | 'SETTINGS'

const PAUSE_MS = 2000
const pause = () => new Promise((resolve) => setTimeout(resolve, PAUSE_MS))

/** A large source takes longer than one request: ask again until the reading has ended. */
export async function untilRead(
  ds: DataSource,
  code: string,
  answer: RefreshAnswer,
  wait: () => Promise<unknown> = pause,
): Promise<SnapshotDto> {
  let { snapshot } = answer
  while (snapshot.status_code === 'RUNNING') {
    await wait()
    const list = await ds.listSnapshots(code, answer.dataset_id)
    snapshot = list.find((s) => s.id === snapshot.id) ?? list[0] ?? snapshot
  }
  return snapshot
}

/** The whole list of fields with the new names and types, or null when nothing changed. */
export function renamed(
  dataset: DatasetDetail,
  columns: CreationPlan['columns'],
): ReturnType<typeof toInput>[] | null {
  let changed = false
  const fields = dataset.fields.map((field) => {
    const wanted = columns.get(field.field_key)
    const label = wanted?.label ?? field.label
    const data_type = wanted?.type ?? field.data_type
    if (label === field.label && data_type === field.data_type) return toInput(field)
    changed = true
    return { ...toInput(field), label, data_type }
  })
  return changed ? fields : null
}

/**
 * Make a dataset: create it, wait for its figures, then apply the names, types and protection
 * chosen in the steps. Once the data exists nothing may hide that, so a later problem is part
 * of the answer instead of an error.
 */
export async function createData(
  ds: DataSource,
  code: string,
  plan: CreationPlan,
  onPhase: (phase: Phase) => void = () => undefined,
  wait?: () => Promise<unknown>,
): Promise<Created> {
  onPhase('SEND')
  const answer = await ds.createDataset(code, plan.create)
  const id = answer.dataset_id
  const made: Created = { id, snapshot: answer.snapshot, dropped: answer.dropped, problem: null }
  try {
    onPhase('READ')
    made.snapshot = await untilRead(ds, code, answer, wait)
    // Without figures there are no fields yet; the other settings can still be kept.
    const ready = made.snapshot.status_code === 'READY'
    const fields =
      ready && plan.columns.size > 0 ? renamed(await ds.getDataset(code, id), plan.columns) : null
    if (isEmpty(plan.settings) && !fields) return made
    onPhase('SETTINGS')
    const { refresh } = await ds.updateDataset(code, id, {
      ...plan.settings,
      ...(fields && { fields }),
    })
    // Another type means the figures are read once more.
    if (refresh) made.snapshot = await untilRead(ds, code, refresh, wait)
  } catch (error) {
    made.problem = error
  }
  return made
}
