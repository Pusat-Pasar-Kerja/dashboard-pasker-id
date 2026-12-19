import { Check } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/** Where someone is in a short series of steps; finished ones can be opened again. */
export function Steps({
  labels,
  at,
  locked = false,
  onPick,
}: {
  labels: string[]
  at: number
  /** Nothing can be changed any more (the work is being done). */
  locked?: boolean
  onPick: (step: number) => void
}) {
  const { t } = useTranslation()
  return (
    <ol aria-label={t('data.new.steps')} className="mb-5 grid grid-cols-3 gap-2 sm:gap-3">
      {labels.map((label, i) => {
        const done = i < at
        const now = i === at
        const look = `flex h-full min-h-14 w-full flex-col items-center justify-center gap-1.5 rounded-xl border-2 p-2 text-center text-xs font-semibold sm:flex-row sm:justify-start sm:gap-3 sm:px-4 sm:text-left sm:text-sm ${
          now
            ? 'border-brand-600 bg-surface text-brand-800 shadow-xs'
            : done
              ? 'border-line bg-surface text-ink'
              : 'border-transparent bg-neutral-soft text-ink-muted'
        }`
        const content = (
          <>
            <span
              className={`inline-flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums ${
                now
                  ? 'bg-brand-700 text-white'
                  : done
                    ? 'bg-success-soft text-success'
                    : 'bg-surface text-ink-muted'
              }`}
            >
              {done ? <Check aria-hidden="true" className="size-4" /> : i + 1}
            </span>
            <span className="min-w-0 break-words">
              {label}
              {done && <span className="sr-only"> ({t('data.new.stepDone')})</span>}
            </span>
          </>
        )
        return (
          <li key={label} aria-current={now ? 'step' : undefined}>
            {done && !locked ? (
              <button
                type="button"
                onClick={() => onPick(i)}
                className={`${look} hover:border-brand-300`}
              >
                {content}
              </button>
            ) : (
              <div className={look}>{content}</div>
            )}
          </li>
        )
      })}
    </ol>
  )
}
