import type { WorkspaceDto } from '@dashboard/shared'
import { Fragment, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ButtonLink } from '../components/ui/Button'
import { PageHeaderSkeleton } from '../components/ui/PageHeader'
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States'
import { useSpace } from '../hooks/use-space'
import { inLocale, useLocale } from '../i18n/use-locale'
import { spacePath } from '../lib/home'
import { NotFoundPage } from '../pages/NotFoundPage'
import { isGone } from './gone'

export interface Space {
  code: string
  workspace: WorkspaceDto
  /** The workspace name in the language on screen. */
  name: string
  isAdmin: boolean
  canEdit: boolean
}

/** Waits for the workspace and keeps the pages for editors away from people who only read. */
export function SpacePage({
  editor = false,
  children,
}: {
  editor?: boolean
  children: (space: Space) => ReactNode
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { code, workspace, isAdmin, canEdit } = useSpace()
  // Every page here opens with a header that names the workspace: its shape comes first.
  if (workspace.isPending) {
    return (
      <>
        <PageHeaderSkeleton />
        <LoadingState />
      </>
    )
  }
  if (workspace.isError) {
    return isGone(workspace.error) ? (
      <NotFoundPage reason="item" />
    ) : (
      <ErrorState error={workspace.error} onRetry={() => void workspace.refetch()} />
    )
  }
  const space = workspace.data
  if (editor && !canEdit) {
    return (
      <EmptyState
        title={space.is_archived ? t('data.gate.archivedTitle') : t('data.gate.editorTitle')}
        description={space.is_archived ? t('data.gate.archivedBody') : t('data.gate.editorBody')}
        action={<ButtonLink to={spacePath(code)}>{t('data.gate.back')}</ButtonLink>}
      />
    )
  }
  // Another workspace starts with a clean page: nothing typed or chosen comes along.
  return (
    <Fragment key={code}>
      {children({
        code,
        workspace: space,
        name: inLocale(locale, space.name, space.name_en),
        isAdmin,
        canEdit,
      })}
    </Fragment>
  )
}
