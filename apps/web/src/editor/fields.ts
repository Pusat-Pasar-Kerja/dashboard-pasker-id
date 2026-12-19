import type { BundleField } from '@dashboard/shared'

/** A field that already adds up rows ("Persentase Terisi"): it can only be a figure. */
export const isTotalField = (field: BundleField) =>
  field.role === 'MEASURE' && field.aggregation === 'NONE'
