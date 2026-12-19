import { useId, type ReactNode } from 'react'

/**
 * An on/off switch with its name and a line of explanation. The whole row can be pressed, so
 * it is easy to hit with a thumb. `compact` leaves out the frame, for use inside a list.
 */
export function Switch({
  checked,
  onChange,
  label,
  hint,
  disabled = false,
  compact = false,
}: {
  checked: boolean
  onChange: (value: boolean) => void
  label: ReactNode
  hint?: ReactNode
  disabled?: boolean
  compact?: boolean
}) {
  const id = useId()
  return (
    <label
      htmlFor={id}
      className={`flex items-center justify-between ${
        compact
          ? 'min-h-11 gap-2.5'
          : 'min-h-14 gap-4 rounded-xl border border-line px-4 py-3 hover:bg-neutral-soft'
      } ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
    >
      <span className="min-w-0">
        <span
          id={`${id}-label`}
          className={`block font-semibold text-ink ${compact ? 'text-sm' : ''}`}
        >
          {label}
        </span>
        {hint && (
          <span id={`${id}-hint`} className="block text-sm text-ink-muted">
            {hint}
          </span>
        )}
      </span>
      <input
        id={id}
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        // The name alone; the explanation follows as a description.
        aria-labelledby={`${id}-label`}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(event) => onChange(event.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className="relative inline-flex h-8 w-14 shrink-0 rounded-full bg-line-strong transition-colors peer-checked:bg-brand-700 peer-focus-visible:ring-4 peer-focus-visible:ring-brand-300 after:absolute after:top-1 after:left-1 after:size-6 after:rounded-full after:bg-surface after:shadow after:transition-transform peer-checked:after:translate-x-6"
      />
    </label>
  )
}
