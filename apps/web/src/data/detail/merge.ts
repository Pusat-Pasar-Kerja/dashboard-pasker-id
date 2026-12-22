import {
  nameKey,
  type DatasetDetail,
  type DatasetFieldDto,
  type FieldValue,
  type MergeSuggestion,
  type PrepStep,
} from '@dashboard/shared'
import { readStored, writeStored } from '../../lib/storage'
import { MERGE_LIMITS } from './steps'

/** As many clean-up steps as a dataset keeps. */
export const MOST_STEPS = 60
/** Values on one page of the list. */
export const PAGE_SIZE = 50

/** These values become one name. */
export interface Merge {
  values: string[]
  into: string
}

export type MergeProblem =
  | { code: 'NO_NAME' }
  | { code: 'TOO_LONG' }
  | { code: 'NOTHING' }
  | { code: 'TWICE'; value: string }
  | { code: 'TOO_MANY_STEPS' }

type MergeStep = Extract<PrepStep, { step: 'MERGE' }>

/** Text columns of the dataset itself: only their values can be merged. */
export const mergeColumns = (dataset: DatasetDetail): DatasetFieldDto[] =>
  dataset.fields.filter((field) => field.data_type === 'TEXT' && !field.formula)

/**
 * The clean-up steps with these merges added. A merge into a name that an earlier merge of
 * the same column already uses joins that step, as long as no later step touches the column
 * (a later step could change or drop what it gives); otherwise a new step goes at the end,
 * where it sees the values exactly as the list showed them.
 */
export function planMerges(
  steps: PrepStep[],
  field: string,
  merges: Merge[],
): { steps: PrepStep[] } | { problem: MergeProblem } {
  const out = [...steps]
  const used = new Set<string>()
  const names = new Set(merges.map((merge) => merge.into.trim()))
  for (const merge of merges) {
    const into = merge.into.trim()
    if (!into) return { problem: { code: 'NO_NAME' } }
    if (into.length > MERGE_LIMITS.longest) return { problem: { code: 'TOO_LONG' } }
    const values = [...new Set(merge.values)].filter((value) => value !== into)
    for (const value of values) {
      // One value in two merges, or merged away and also a name to merge into: unclear.
      if (used.has(value) || names.has(value)) return { problem: { code: 'TWICE', value } }
      used.add(value)
    }
    if (values.length === 0) continue
    const at = out.findIndex(
      (step, i) =>
        step.step === 'MERGE' &&
        step.field === field &&
        step.into === into &&
        !out.slice(i + 1).some((later) => later.field === field),
    )
    const known = out[at] as MergeStep | undefined
    if (known) {
      const added = values.filter((value) => !known.values.includes(value))
      if (known.values.length + added.length <= MERGE_LIMITS.most) {
        out[at] = { ...known, values: [...known.values, ...added] }
        continue
      }
    }
    for (let i = 0; i < values.length; i += MERGE_LIMITS.most) {
      out.push({ step: 'MERGE', field, into, values: values.slice(i, i + MERGE_LIMITS.most) })
    }
  }
  if (out.length > MOST_STEPS) return { problem: { code: 'TOO_MANY_STEPS' } }
  if (JSON.stringify(out) === JSON.stringify(steps)) return { problem: { code: 'NOTHING' } }
  return { steps: out }
}

export type ValueOrder = 'ROWS' | 'NAME'

const collator = new Intl.Collator('id', { numeric: true, sensitivity: 'base' })

/** The values a search finds, in the chosen order. "jawatengah" finds "JAWA TENGAH" too. */
export function shownValues(values: FieldValue[], words: string, order: ValueOrder): FieldValue[] {
  const wanted = words.trim().toLowerCase()
  const key = nameKey(words)
  const found = wanted
    ? values.filter(
        (v) =>
          v.value.toLowerCase().includes(wanted) || (key !== '' && nameKey(v.value).includes(key)),
      )
    : values
  return order === 'NAME'
    ? [...found].sort((a, b) => collator.compare(a.value, b.value) || b.rows - a.rows)
    : found
}

/** The name a merge starts with: the ticked value with the most rows. */
export function firstName(values: FieldValue[], picked: ReadonlySet<string>): string {
  let best: FieldValue | null = null
  for (const value of values) {
    if (picked.has(value.value) && (!best || value.rows > best.rows)) best = value
  }
  return best?.value ?? ''
}

/** Rows that carry the name once merged: the ticked values and the name itself. */
export function rowsAfter(values: FieldValue[], merged: Iterable<string>, into: string): number {
  const counted = new Set(merged)
  counted.add(into)
  return values.reduce((sum, v) => (counted.has(v.value) ? sum + v.rows : sum), 0)
}

/** One suggestion, whatever its proposed name. */
export const suggestionKey = (suggestion: MergeSuggestion): string =>
  suggestion.values
    .map((v) => v.value)
    .sort()
    .join('\u0000')

const MOST_DISMISSED = 500
const dismissedKey = (datasetId: string, field: string) =>
  `dp.merge.dismissed.${datasetId}.${field}`

/** Suggestions put aside on this device for one column. */
export function readDismissed(datasetId: string, field: string): Set<string> {
  try {
    const list: unknown = JSON.parse(readStored(dismissedKey(datasetId, field)) ?? '[]')
    return new Set(Array.isArray(list) ? list.filter((x) => typeof x === 'string') : [])
  } catch {
    return new Set()
  }
}

export function writeDismissed(datasetId: string, field: string, keys: ReadonlySet<string>) {
  const list = [...keys].slice(-MOST_DISMISSED)
  writeStored(dismissedKey(datasetId, field), list.length > 0 ? JSON.stringify(list) : null)
}
