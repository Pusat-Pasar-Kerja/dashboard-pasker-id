import type { ContentBundle, ContentDetail } from '@dashboard/shared'
import type { UseQueryResult } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { ErrorState, LoadingState } from '../components/ui/States'
import { useSpace } from '../hooks/use-space'
import { NotFoundPage } from '../pages/NotFoundPage'
import { ApiClientError } from '../services/api-client'

/** Editors only, and only once what they change is here. `item` null = something new. */
export function EditorGate<B extends ContentBundle>({
  item,
  children,
}: {
  item: UseQueryResult<ContentDetail<B>> | null
  children: (detail: ContentDetail<B> | null) => ReactNode
}) {
  const { workspace, canEdit } = useSpace()
  if (workspace.isPending || item?.isPending) return <LoadingState rows={8} />
  if (workspace.isError) {
    return <ErrorState error={workspace.error} onRetry={() => void workspace.refetch()} />
  }
  if (!canEdit) return <NotFoundPage reason="item" />
  if (item?.isError) {
    return item.error instanceof ApiClientError && item.error.status === 404 ? (
      <NotFoundPage reason="item" />
    ) : (
      <ErrorState error={item.error} onRetry={() => void item.refetch()} />
    )
  }
  return children(item?.data ?? null)
}
