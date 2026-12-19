import type { PrepStep } from '@dashboard/shared'

export const STEP_KINDS = ['TRIM', 'CASE', 'REPLACE', 'FILL', 'KEEP'] as const
export type StepKind = (typeof STEP_KINDS)[number]
export const CASES = ['TITLE', 'UPPER', 'LOWER'] as const
export const KEEPS = ['IN', 'NOT_IN', 'NOT_EMPTY'] as const

/** A clean-up step while it is being written: every setting at hand, whatever the kind. */
export interface StepDraft {
  id: number
  step: StepKind
  field: string
  to: (typeof CASES)[number]
  find: string
  with: string
  whole: boolean
  op: (typeof KEEPS)[number]
  /** One value per line. */
  values: string
}

export const newStep = (id: number, field: string): StepDraft => ({
  id,
  step: 'TRIM',
  field,
  to: 'TITLE',
  find: '',
  with: '',
  whole: true,
  op: 'IN',
  values: '',
})

export function draftOf(step: PrepStep, id: number): StepDraft {
  const draft = { ...newStep(id, step.field), step: step.step }
  switch (step.step) {
    case 'CASE':
      return { ...draft, to: step.to }
    case 'REPLACE':
      return { ...draft, find: step.find, with: step.with, whole: step.whole }
    case 'FILL':
      return { ...draft, with: step.with }
    case 'KEEP':
      return { ...draft, op: step.op, values: step.values.join('\n') }
    default:
      return draft
  }
}

const linesOf = (text: string) => [
  ...new Set(
    text
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean),
  ),
]

/** How many values the server keeps in one step, and how long each may be. */
export const KEEP_LIMITS = { most: 200, longest: 300 }

export function valuesFit(text: string): boolean {
  const values = linesOf(text)
  return (
    values.length <= KEEP_LIMITS.most &&
    values.every((value) => value.length <= KEEP_LIMITS.longest)
  )
}

/** The step as the server keeps it, or null while something is missing. */
export function stepOf(draft: StepDraft): PrepStep | null {
  const { field } = draft
  if (!field) return null
  switch (draft.step) {
    case 'TRIM':
      return { step: 'TRIM', field }
    case 'CASE':
      return { step: 'CASE', field, to: draft.to }
    case 'REPLACE':
      return draft.find
        ? { step: 'REPLACE', field, find: draft.find, with: draft.with, whole: draft.whole }
        : null
    case 'FILL':
      return draft.with.trim() ? { step: 'FILL', field, with: draft.with.trim() } : null
    case 'KEEP': {
      if (draft.op === 'NOT_EMPTY') return { step: 'KEEP', field, op: draft.op, values: [] }
      const values = linesOf(draft.values)
      return values.length > 0 && valuesFit(draft.values)
        ? { step: 'KEEP', field, op: draft.op, values }
        : null
    }
  }
}

/** Move one entry up (-1) or down (1). */
export function moved<T>(list: T[], at: number, by: -1 | 1): T[] {
  const next = [...list]
  const [item] = next.splice(at, 1)
  if (item !== undefined) next.splice(at + by, 0, item)
  return next
}
