import type { LucideIcon } from 'lucide-react'
import { useId } from 'react'

/** One choice out of a few short ones, all in sight. */
export function Segments<T extends string>({
  label,
  hideLabel = false,
  value,
  options,
  onValue,
}: {
  label: string
  /** Only for screen readers, where the choices speak for themselves. */
  hideLabel?: boolean
  value: T
  options: readonly { value: T; label: string; icon?: LucideIcon }[]
  onValue: (value: T) => void
}) {
  const name = useId()
  return (
    <fieldset className="min-w-0">
      <legend className={hideLabel ? 'sr-only' : 'mb-1 text-xs font-semibold text-ink'}>
        {label}
      </legend>
      <div className="flex flex-wrap gap-1 rounded-lg bg-neutral-soft p-1">
        {options.map(({ icon: Icon, ...option }) => (
          <label
            key={option.value}
            className="relative flex min-h-9 flex-1 cursor-pointer pointer-coarse:min-h-11 items-center justify-center gap-1.5 rounded-md px-2 text-center text-xs font-semibold text-ink-muted has-checked:bg-surface has-checked:text-brand-800 has-checked:shadow-xs has-focus-visible:outline-2 has-focus-visible:outline-brand-500"
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onValue(option.value)}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
            {Icon && <Icon aria-hidden="true" className="size-4 shrink-0" />}
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
