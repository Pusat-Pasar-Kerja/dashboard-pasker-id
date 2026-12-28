import type { ContentState } from '@dashboard/shared'
import {
  CircleAlert,
  EyeOff,
  Globe,
  Hourglass,
  PencilLine,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge, type Tone } from '../components/ui/Badge'

type State = ContentState & {
  share?: { is_active: boolean } | null
  changed_since_version?: boolean
}

/** Where something stands between draft and public, in words and icons. */
export function StatusBadges({ state, editor }: { state: State; editor: boolean }) {
  const { t } = useTranslation()
  const off = state.visibility_code === 'PUBLIC' && state.share?.is_active === false
  const main: { tone: Tone; icon: LucideIcon; label: string } = off
    ? { tone: 'warning', icon: EyeOff, label: t('board.status.OFF') }
    : {
        PRIVATE: { tone: 'neutral' as const, icon: PencilLine, label: t('board.status.PRIVATE') },
        USER_ONLY: { tone: 'info' as const, icon: Users, label: t('board.status.USER_ONLY') },
        PUBLIC: { tone: 'success' as const, icon: Globe, label: t('board.status.PUBLIC') },
      }[state.visibility_code]
  return (
    <>
      <Badge {...main} />
      {editor && state.pending && (
        <Badge tone="warning" icon={Hourglass} label={t('board.status.pending')} />
      )}
      {editor && !state.pending && state.rejected && (
        <Badge tone="danger" icon={CircleAlert} label={t('board.status.rejected')} />
      )}
      {editor &&
        state.published_version !== null &&
        (state.current_version > state.published_version || state.changed_since_version) && (
          <Badge tone="muted" icon={PencilLine} label={t('board.status.changed')} />
        )}
    </>
  )
}
