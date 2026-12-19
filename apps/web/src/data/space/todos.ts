import type { ContentListItem, DatasetListItem } from '@dashboard/shared'
import { KIND_PATH } from '../../hooks/content'

/** Something in the workspace that waits for a person. */
export type Todo =
  | { kind: 'HELD' | 'FAILED'; key: string; page: string; dataset: DatasetListItem }
  | { kind: 'REJECTED' | 'PENDING'; key: string; page: string; content: ContentListItem }

/**
 * What needs attention, most urgent first: figures waiting for a decision, figures that could
 * not be renewed, requests that came back, and requests an administrator still has to answer.
 */
export function todosOf(datasets: DatasetListItem[], contents: ContentListItem[]): Todo[] {
  const data = (kind: 'HELD' | 'FAILED'): Todo[] =>
    datasets
      .filter((dataset) => dataset.attention === kind)
      .map((dataset) => ({
        kind,
        key: `data-${dataset.id}`,
        page: `data/${dataset.id}?tab=pembaruan`,
        dataset,
      }))
  const requests = (kind: 'REJECTED' | 'PENDING'): Todo[] =>
    contents
      .filter((content) =>
        kind === 'PENDING' ? content.pending : content.rejected && !content.pending,
      )
      .map((content) => ({
        kind,
        key: `${content.kind}-${content.id}`,
        page: `${KIND_PATH[content.kind]}/${content.id}`,
        content,
      }))
  return [...data('HELD'), ...data('FAILED'), ...requests('REJECTED'), ...requests('PENDING')]
}

/** The newest first, as many as fit on the first page of a workspace. */
export const newest = (contents: ContentListItem[], count: number) =>
  [...contents].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, count)
