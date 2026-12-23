import { figureWorksheets } from '@dashboard/shared'
import { useEffect, useRef } from 'react'
import { useContentList } from '../../hooks/queries'
import { useDataSource } from '../../services/use-data-source'
import { partsOf, withParts, type DashboardDraft, type Parts } from './model'

/**
 * Charts are changed in another tab. Coming back to the dashboard brings in their newest
 * version, the same one that will be saved with it.
 */
export function useFreshCharts(
  code: string,
  draft: Pick<DashboardDraft, 'pages'>,
  parts: Parts,
  onParts: (next: (parts: Parts) => Parts) => void,
) {
  const ds = useDataSource()
  const { refetch, data } = useContentList(code, 'WORKSHEET')
  const seen = useRef<Map<string, number>>(new Map())
  useEffect(() => {
    const onFocus = () => void refetch()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [refetch])
  useEffect(() => {
    if (!data) return
    const used = new Set([
      ...draft.pages.flatMap((page) => page.items.map((item) => item.worksheet_id)),
      ...figureWorksheets(draft.pages),
    ])
    for (const item of data) {
      if (!used.has(item.id)) continue
      const before = seen.current.get(item.id)
      seen.current.set(item.id, item.current_version)
      const known = before === undefined ? Boolean(parts.worksheets[item.id]) : true
      if (known && (before === undefined || before === item.current_version)) continue
      void ds
        .getContent(code, 'WORKSHEET', item.id)
        .then(({ bundle }) => onParts((now) => withParts(now, partsOf(bundle))))
        .catch(() => undefined)
    }
  }, [data, draft.pages, parts.worksheets, ds, code, onParts])
}
