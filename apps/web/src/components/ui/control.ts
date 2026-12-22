/*
 * One set of sizes for every control that can stand in a row: text fields, dropdowns, date
 * fields, buttons and filters. A row lines up when all of them take their sizes from here.
 * The arrow of a dropdown and the calendar of a date field are drawn in styles.css: 16 px
 * wide, 12 px from the right edge, like the arrow of a list that opens a panel.
 */

/** Height of every control in a row: 44 px, also the smallest target for a finger. */
export const CONTROL_HEIGHT = 'min-h-11'

/** A text field, dropdown or date field: corners, letters and 12 px inside. */
export const FIELD =
  'w-full rounded-lg border bg-surface px-3 text-sm text-ink placeholder:text-ink-muted/70 focus:border-brand-500 disabled:bg-neutral-soft'

/** The border of a field: red while it holds a mistake. */
export const fieldBorder = (error?: string | boolean | null) =>
  error ? 'border-danger' : 'border-line-strong'

/** A button beside the fields: the same height, corners and letters. */
export const BUTTON =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold whitespace-nowrap'

/** A list button that opens a panel of choices: looks like a dropdown, arrow at the end. */
export const LIST_BUTTON =
  'inline-flex min-h-11 items-center gap-2 rounded-lg border border-line-strong bg-surface px-3 text-left text-sm text-ink hover:bg-neutral-soft'

/** The small label above a filter. */
export const FILTER_LABEL = 'mb-1 block text-xs font-medium text-ink-muted'
