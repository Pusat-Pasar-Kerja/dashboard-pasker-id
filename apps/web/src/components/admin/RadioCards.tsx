import { useId, type ReactNode } from 'react'

export interface RadioCard<V extends string> {
  value: V
  label: string
  hint?: ReactNode
}

/** One choice out of a few, each explained: the whole card can be pressed. */
export function RadioCards<V extends string>({
  legend,
  value,
  options,
  onChange,
  columns = '',
  disabled = false,
}: {
  legend: string
  value: V
  options: RadioCard<V>[]
  onChange: (value: V) => void
  /** Tailwind columns for wider screens, e.g. "sm:grid-cols-3". */
  columns?: string
  disabled?: boolean
}) {
  const name = useId()
  return (
    <fieldset className="min-w-0" disabled={disabled}>
      <legend className="mb-1.5 text-sm font-medium">{legend}</legend>
      <div className={`grid gap-2 ${columns}`}>
        {options.map((option) => {
          const selected = option.value === value
          const id = `${name}-${option.value}`
          return (
            <label
              key={option.value}
              className={`flex min-h-14 items-start gap-3 rounded-xl border-2 p-3 ${
                selected ? 'border-brand-700 bg-brand-50' : 'border-line hover:bg-neutral-soft'
              } ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
            >
              <input
                type="radio"
                name={name}
                value={option.value}
                checked={selected}
                onChange={() => onChange(option.value)}
                // The name alone; the explanation follows as a description.
                aria-labelledby={id}
                aria-describedby={option.hint ? `${id}-hint` : undefined}
                className="mt-0.5 size-5 shrink-0 accent-brand-700"
              />
              <span className="min-w-0">
                <span id={id} className="block text-sm font-semibold break-words">
                  {option.label}
                </span>
                {option.hint && (
                  <span id={`${id}-hint`} className="mt-0.5 block text-xs text-ink-muted">
                    {option.hint}
                  </span>
                )}
              </span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}
