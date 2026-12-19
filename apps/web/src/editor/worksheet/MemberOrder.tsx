import type { BundleField, DateGrain } from '@dashboard/shared'
import { ArrowDown, ArrowUp } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useSpace } from '../../hooks/use-space'
import { IconButton } from '../controls'
import { moved } from '../moved'
import { useMembers } from './use-members'

/** Members in an order of one's own: "SD, SMP, SMA" instead of the alphabet. */
export function MemberOrder({
  datasetId,
  field,
  grain,
  order,
  onOrder,
}: {
  datasetId: string
  field: BundleField
  grain: DateGrain | undefined
  order: (string | null)[]
  onOrder: (order: (string | null)[]) => void
}) {
  const { t } = useTranslation()
  const { code } = useSpace()
  const { members, label, isPending } = useMembers(code, datasetId, field, grain)
  if (isPending) return <p className="text-xs text-ink-muted">{t('states.loading')}</p>
  // New members show up at the end until somebody gives them a place.
  const list = [
    ...order,
    ...members.map((member) => member.key).filter((key) => !order.includes(key)),
  ].slice(0, 200)
  return (
    <div>
      <p className="mb-1 text-xs font-semibold">{t('editor.order.own')}</p>
      <ol className="max-h-72 space-y-0.5 overflow-y-auto rounded-lg border border-line p-1">
        {list.map((key, i) => (
          <li key={key ?? '\u0000'} className="flex items-center gap-1 rounded-md pl-2 text-sm">
            <span className="w-6 shrink-0 text-xs text-ink-muted tabular-nums">{i + 1}</span>
            <span className="min-w-0 flex-1 break-words">{label(key)}</span>
            <IconButton
              icon={ArrowUp}
              label={`${t('actions.moveUp')}: ${label(key)}`}
              disabled={i === 0}
              onClick={() => onOrder(moved(list, i, i - 1))}
            />
            <IconButton
              icon={ArrowDown}
              label={`${t('actions.moveDown')}: ${label(key)}`}
              disabled={i === list.length - 1}
              onClick={() => onOrder(moved(list, i, i + 1))}
            />
          </li>
        ))}
      </ol>
    </div>
  )
}
