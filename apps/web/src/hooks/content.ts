import type { ContentBundle, ContentDetail, ContentKind } from '@dashboard/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useDataSource } from '../services/use-data-source'

/** Address part of each kind: /ruang/PASKER/dashboard/12. */
export const KIND_PATH: Record<ContentKind, string> = {
  DASHBOARD: 'dashboard',
  WORKSHEET: 'worksheet',
  STORY: 'story',
}

export const kindOfPath = (path: string | undefined): ContentKind | null =>
  (Object.keys(KIND_PATH) as ContentKind[]).find((kind) => KIND_PATH[kind] === path) ?? null

const itemKey = (code: string, kind: ContentKind, id: string, version?: number) => [
  'content-item',
  code,
  kind,
  id,
  version ?? null,
]

/** One chart, dashboard or story with everything needed to draw it. */
export function useContentItem<B extends ContentBundle = ContentBundle>(
  code: string,
  kind: ContentKind,
  id: string | null,
  version?: number,
) {
  const ds = useDataSource()
  return useQuery({
    queryKey: itemKey(code, kind, id ?? '', version),
    queryFn: () => ds.getContent<B>(code, kind, id as string, version),
    enabled: Boolean(id),
  })
}

/** After any change: this thing, the lists it is in, and the counts beside the menu. */
export function useContentChanged() {
  const client = useQueryClient()
  return (code: string, detail?: ContentDetail | null) => {
    if (detail) client.setQueryData(itemKey(code, detail.kind, detail.id), detail)
    else void client.invalidateQueries({ queryKey: ['content-item', code] })
    for (const key of ['content', 'workspace', 'datasets', 'trash']) {
      void client.invalidateQueries({ queryKey: [key, code] })
    }
    for (const key of ['requests', 'shares', 'admin-summary', 'workspaces']) {
      void client.invalidateQueries({ queryKey: [key] })
    }
    void client.invalidateQueries({ queryKey: ['public'] })
  }
}

/** One of the steps between draft and public; each answers with the new state. */
export function useContentStep(
  code: string,
  step: (ds: ReturnType<typeof useDataSource>) => Promise<ContentDetail>,
) {
  const ds = useDataSource()
  const changed = useContentChanged()
  return useMutation({
    mutationFn: () => step(ds),
    onSuccess: (detail) => changed(code, detail),
  })
}
