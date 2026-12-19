import type { ContentKind } from '@dashboard/shared'
import { BookOpenText, ChartColumn, LayoutDashboard, type LucideIcon } from 'lucide-react'
import { spacePath } from '../../lib/home'

/** The same pictures as in the left panel. */
export const KIND_ICON: Record<ContentKind, LucideIcon> = {
  WORKSHEET: ChartColumn,
  DASHBOARD: LayoutDashboard,
  STORY: BookOpenText,
}

/** The page of a chart, dashboard or story inside its workspace, at one version if given. */
export const contentPath = (code: string, kind: ContentKind, id: string, version?: number) =>
  `${spacePath(code, kind.toLowerCase())}/${id}${version ? `?versi=${version}` : ''}`
