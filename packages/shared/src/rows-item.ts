import { DEFAULT_PUBLIC_ROWS, PUBLIC_ROW_LIMITS } from './enums.js'

/**
 * What a table of detail rows on a dashboard shows to visitors of its public page, as the
 * editor set it (owner, 28 December 2026). The server holds visitors to it; the screen only
 * follows. Members who sign in see the whole table.
 */
interface RowsSettings {
  columns?: string[] | undefined
  public_limit?: number | undefined
  public_columns?: string[] | undefined
  public_search?: boolean | undefined
}

/** How many rows from the top a visitor may page through. */
export function publicLimitOf(config: Pick<RowsSettings, 'public_limit'>): number {
  const limit = config.public_limit
  return limit !== undefined && (PUBLIC_ROW_LIMITS as readonly number[]).includes(limit)
    ? limit
    : DEFAULT_PUBLIC_ROWS
}

/**
 * The columns a visitor sees, in the table's order; undefined = every column of the table.
 * null when none of the visitors' columns is in the table any more: the table then stays off
 * the public page, rather than showing the columns that were left out.
 */
export function publicColumnsOf(
  config: Pick<RowsSettings, 'columns' | 'public_columns'>,
): string[] | undefined | null {
  const chosen = config.public_columns
  if (!chosen?.length) return config.columns
  // Every column of the dataset: the server refuses a column it no longer shows.
  if (!config.columns?.length) return chosen
  const wanted = new Set(chosen)
  const kept = config.columns.filter((id) => wanted.has(id))
  return kept.length > 0 ? kept : null
}

/** Visitors may search and sort the table unless the editor turned it off. */
export const publicSearchOf = (config: Pick<RowsSettings, 'public_search'>): boolean =>
  config.public_search !== false

/**
 * A web address a link may open: http or https, nothing else, and nothing that was blanked
 * for privacy in it. Anything else stays plain text.
 */
export function webAddressOf(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const text = value.trim()
  if (!/^https?:\/\/[^\s<>"'`]+$/i.test(text) || text.includes('•')) return null
  try {
    const url = new URL(text)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null
  } catch {
    return null
  }
}
