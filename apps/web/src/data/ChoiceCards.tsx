import type { LucideIcon } from 'lucide-react'
import { CircleAlert } from 'lucide-react'
import { useId, type ReactNode } from 'react'

export interface Choice<T extends string> {
  value: T
  label: string
  hint: ReactNode
  icon?: LucideIcon
  /** Why this one cannot be picked; it stays visible so people know it exists. */
  blocked?: string
}

const COLUMNS = { 2: 'sm:grid-cols-2', 3: 'md:grid-cols-3' }

/** One choice out of a few that need an explanation: a radio group drawn as equal cards. */
export function ChoiceCards<T extends string>({
  legend,
  hint,
  value,
  choices,
  onChange,
  columns = 2,
  error,
}: {
  legend: string
  hint?: ReactNode
  value: T | null
  choices: Choice<T>[]
  onChange: (value: T) => void
  columns?: 2 | 3
  error?: string | null
}) {
  const name = useId()
  return (
    <fieldset className="min-w-0" aria-describedby={error ? `${name}-error` : undefined}>
      <legend className="text-sm font-medium">{legend}</legend>
      {hint && <p className="mt-0.5 text-xs text-ink-muted">{hint}</p>}
      <div className={`mt-2 grid gap-3 ${COLUMNS[columns]}`}>
        {choices.map(({ icon: Icon, ...choice }) => {
          const picked = value === choice.value
          return (
            <label
              key={choice.value}
              className={`flex min-w-0 gap-3 rounded-xl border-2 p-3 text-sm ${
                choice.blocked
                  ? 'cursor-not-allowed border-line bg-neutral-soft'
                  : `cursor-pointer ${picked ? 'border-brand-600 bg-brand-50' : 'border-line hover:border-brand-300'}`
              }`}
            >
              <input
                type="radio"
                name={name}
                value={choice.value}
                checked={picked}
                disabled={Boolean(choice.blocked)}
                onChange={() => onChange(choice.value)}
                className="mt-0.5 size-4 shrink-0 accent-brand-700"
              />
              <span className="min-w-0 flex-1 break-words">
                <span className="flex items-center gap-2 font-semibold">
                  {Icon && <Icon aria-hidden="true" className="size-4 shrink-0 text-brand-700" />}
                  {choice.label}
                </span>
                <span className="mt-0.5 block text-ink-muted">{choice.hint}</span>
                {choice.blocked && (
                  <span className="mt-1 block text-xs font-medium text-ink-muted">
                    {choice.blocked}
                  </span>
                )}
              </span>
            </label>
          )
        })}
      </div>
      {error && (
        <p
          id={`${name}-error`}
          className="mt-1 flex items-center gap-1 text-xs font-medium text-danger"
        >
          <CircleAlert aria-hidden="true" className="size-3.5 shrink-0" />
          {error}
        </p>
      )}
    </fieldset>
  )
}
