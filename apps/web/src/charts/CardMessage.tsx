import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTextHeight } from './use-text-height'

/** Words in place of a chart. In the small card of a key figure only the words are left. */
export function CardMessage({
  icon: Icon,
  title,
  body,
  action,
  alert = false,
  small = false,
  onNeed,
}: {
  icon: LucideIcon
  title?: string
  body: string
  action?: ReactNode
  /** Something went wrong, so screen readers say it at once. */
  alert?: boolean
  small?: boolean
  onNeed?: (height: number) => void
}) {
  const { ref } = useTextHeight(onNeed)
  return (
    <div role={alert ? 'alert' : undefined} className="flex h-full flex-col justify-center-safe">
      <div
        ref={ref}
        className={`flex shrink-0 flex-col gap-1 ${
          small ? 'items-start py-1' : 'items-center px-3 text-center'
        }`}
      >
        {!small && (
          <span
            aria-hidden="true"
            className={`inline-flex size-9 items-center justify-center rounded-full bg-neutral-soft ${
              alert ? 'text-warning' : 'text-ink-muted'
            }`}
          >
            <Icon className="size-5" />
          </span>
        )}
        {title && <p className="text-sm font-bold text-brand-800">{title}</p>}
        <p className="max-w-xs text-xs text-ink-muted">{body}</p>
        {action}
      </div>
    </div>
  )
}
