import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronsUpDown,
  Minus,
  Plus,
  Trash2,
  type LucideIcon,
} from 'lucide-react'
import { useId, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { TriggerProps } from '../components/ui/Popover'

/**
 * Small controls for the side panels of the editors. They differ from the forms of the site:
 * closer together, and without "(optional)", because everything here has a sensible default.
 */
const CONTROL =
  'w-full rounded-lg border border-line-strong bg-surface px-2.5 text-sm text-ink placeholder:text-ink-muted/70 focus:border-brand-500 disabled:bg-neutral-soft'

export function Field({
  label,
  hint,
  children,
  className = '',
}: {
  label: string
  hint?: ReactNode
  children: (id: string, hintId: string | undefined) => ReactNode
  className?: string
}) {
  const id = useId()
  const hintId = hint ? `${id}-hint` : undefined
  return (
    <div className={`min-w-0 ${className}`}>
      <label htmlFor={id} className="mb-1 block text-xs font-semibold text-ink">
        {label}
      </label>
      {children(id, hintId)}
      {hint && (
        <p id={hintId} className="mt-1 text-xs leading-snug text-ink-muted">
          {hint}
        </p>
      )}
    </div>
  )
}

export function TextBox({
  label,
  hint,
  value,
  onValue,
  className,
  ...input
}: {
  label: string
  hint?: ReactNode
  value: string
  onValue: (value: string) => void
  className?: string
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  return (
    <Field label={label} hint={hint} className={className}>
      {(id, hintId) => (
        <input
          id={id}
          aria-describedby={hintId}
          value={value}
          onChange={(event) => onValue(event.target.value)}
          className={`${CONTROL} min-h-10 pointer-coarse:min-h-11`}
          {...input}
        />
      )}
    </Field>
  )
}

export function LongText({
  label,
  hint,
  value,
  onValue,
  rows = 3,
  maxLength,
  className,
}: {
  label: string
  hint?: ReactNode
  value: string
  onValue: (value: string) => void
  rows?: number
  maxLength?: number
  className?: string
}) {
  return (
    <Field label={label} hint={hint} className={className}>
      {(id, hintId) => (
        <textarea
          id={id}
          aria-describedby={hintId}
          rows={rows}
          maxLength={maxLength}
          value={value}
          onChange={(event) => onValue(event.target.value)}
          className={`${CONTROL} py-2 leading-relaxed`}
        />
      )}
    </Field>
  )
}

/** A number, or nothing. Half-typed text is kept in the box and not passed on. */
export function NumberBox({
  label,
  hint,
  value,
  onValue,
  min,
  max,
  step,
  className,
}: {
  label: string
  hint?: ReactNode
  value: number | undefined
  onValue: (value: number | undefined) => void
  min?: number
  max?: number
  step?: number
  className?: string
}) {
  const [typed, setTyped] = useState<string | null>(null)
  return (
    <Field label={label} hint={hint} className={className}>
      {(id, hintId) => (
        <input
          id={id}
          type="number"
          inputMode="decimal"
          aria-describedby={hintId}
          min={min}
          max={max}
          step={step ?? 'any'}
          value={typed ?? value ?? ''}
          onChange={(event) => {
            const text = event.target.value
            const number = Number(text)
            setTyped(text)
            if (text === '') onValue(undefined)
            else if (
              Number.isFinite(number) &&
              (min === undefined || number >= min) &&
              (max === undefined || number <= max)
            )
              onValue(number)
          }}
          onBlur={() => setTyped(null)}
          className={`${CONTROL} min-h-10 pointer-coarse:min-h-11`}
        />
      )}
    </Field>
  )
}

export interface Option<T extends string> {
  value: T
  label: string
}

export function Select<T extends string>({
  label,
  hint,
  value,
  options,
  onValue,
  className,
  disabled,
}: {
  label: string
  hint?: ReactNode
  value: T
  options: readonly Option<T>[]
  onValue: (value: T) => void
  className?: string
  disabled?: boolean
}) {
  return (
    <Field label={label} hint={hint} className={className}>
      {(id, hintId) => (
        <select
          id={id}
          aria-describedby={hintId}
          value={value}
          disabled={disabled}
          onChange={(event) => onValue(event.target.value as T)}
          className={`${CONTROL} min-h-10 pointer-coarse:min-h-11`}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
    </Field>
  )
}

export function Check({
  label,
  hint,
  checked,
  onValue,
  disabled,
}: {
  label: ReactNode
  hint?: ReactNode
  checked: boolean
  onValue: (checked: boolean) => void
  disabled?: boolean
}) {
  const id = useId()
  return (
    <div>
      {/* The box and its name are one target, grown to 44 px on touch screens. */}
      <label
        htmlFor={id}
        className="tap-area flex cursor-pointer items-start gap-2.5 text-sm leading-snug"
      >
        <input
          id={id}
          type="checkbox"
          checked={checked}
          disabled={disabled}
          aria-describedby={hint ? `${id}-hint` : undefined}
          onChange={(event) => onValue(event.target.checked)}
          className="mt-0.5 size-4.5 shrink-0 cursor-pointer accent-brand-700"
        />
        <span className="min-w-0">{label}</span>
      </label>
      {hint && (
        <span id={`${id}-hint`} className="mt-0.5 block pl-7 text-xs leading-snug text-ink-muted">
          {hint}
        </span>
      )}
    </div>
  )
}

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
  options: readonly (Option<T> & { icon?: LucideIcon })[]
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

/** A named part of a side panel. */
export function Group({
  title,
  hint,
  action,
  children,
}: {
  title: string
  hint?: ReactNode
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section
      aria-label={title}
      className="space-y-2.5 border-b border-line px-4 py-4 last:border-0"
    >
      <div className="flex min-h-9 items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-brand-800">{title}</h3>
          {hint && <p className="text-xs leading-snug text-ink-muted">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

const TOOL =
  'inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-brand-50 hover:text-brand-700 disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent pointer-coarse:size-11'

export function IconButton({
  icon: Icon,
  label,
  danger = false,
  className = '',
  ...button
}: {
  icon: LucideIcon
  label: string
  danger?: boolean
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`${TOOL} ${danger ? 'hover:bg-danger-soft hover:text-danger' : ''} ${className}`}
      {...button}
    >
      <Icon aria-hidden="true" className="size-4" />
    </button>
  )
}

/** A whole number set one step at a time, its value in words between the two buttons. */
export function Stepper({
  label,
  value,
  min,
  max,
  shown,
  lower,
  raise,
  onValue,
}: {
  label: string
  value: number
  min: number
  max: number
  /** The value as readers say it, such as "3 baris". */
  shown: string
  lower: string
  raise: string
  onValue: (value: number) => void
}) {
  const id = useId()
  return (
    <div role="group" aria-labelledby={id} className="min-w-0">
      <p id={id} className="mb-1 text-xs font-semibold text-ink">
        {label}
      </p>
      <div className="flex items-center gap-1 rounded-lg bg-neutral-soft p-1">
        <IconButton
          icon={Minus}
          label={lower}
          disabled={value <= min}
          onClick={() => onValue(Math.max(min, value - 1))}
        />
        <output
          aria-live="polite"
          className="flex-1 text-center text-sm font-semibold text-ink tabular-nums"
        >
          {shown}
        </output>
        <IconButton
          icon={Plus}
          label={raise}
          disabled={value >= max}
          onClick={() => onValue(Math.min(max, value + 1))}
        />
      </div>
    </div>
  )
}

/** One entry of a list in a side panel: its name, its place, and its settings behind a click. */
export function Entry({
  title,
  subtitle,
  name,
  open,
  onOpen,
  onUp,
  onDown,
  onRemove,
  swap,
  children,
}: {
  title: ReactNode
  subtitle?: ReactNode
  /** Plain name, for the labels of the buttons. */
  name: string
  open: boolean
  onOpen: (open: boolean) => void
  /** Left out when there is nothing to change places with; null at the end of the list. */
  onUp?: (() => void) | null
  onDown?: (() => void) | null
  /** Left out for the last one that has to stay. */
  onRemove?: () => void
  /**
   * Puts another field in its place: the name opens a field picker, given the button that
   * opens it, and the settings get a button of their own.
   */
  swap?: (trigger: (props: TriggerProps) => ReactNode) => ReactNode
  children?: ReactNode
}) {
  const { t } = useTranslation()
  const id = useId()
  const text = (
    <span className="min-w-0 flex-1">
      <span className="block text-sm leading-snug font-semibold break-words">{title}</span>
      {subtitle && (
        <span className="block text-xs leading-snug break-words text-ink-muted">{subtitle}</span>
      )}
    </span>
  )
  const turn = `size-4 shrink-0 text-ink-muted transition-transform duration-200 ${open ? 'rotate-180' : ''}`
  return (
    <li className="min-w-0 rounded-xl border border-line bg-surface">
      <div className="flex items-center gap-0.5 pr-1">
        {swap ? (
          swap((props) => (
            <button
              type="button"
              {...props}
              title={t('editor.shelf.swapHint')}
              className="flex min-h-11 w-full min-w-0 items-center gap-2 rounded-xl py-1.5 pl-3 text-left hover:bg-brand-50"
            >
              {/* The space stands between the two words of the name; a flex row draws none. */}
              <span className="sr-only">{`${t('editor.shelf.swap')}:`}</span> {text}
              <ChevronsUpDown aria-hidden="true" className="size-4 shrink-0 text-ink-muted" />
            </button>
          ))
        ) : (
          <button
            type="button"
            aria-expanded={children ? open : undefined}
            aria-controls={open ? id : undefined}
            onClick={() => onOpen(!open)}
            className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl py-1.5 pl-3 text-left hover:bg-brand-50"
          >
            {text}
            {children !== undefined && <ChevronDown aria-hidden="true" className={turn} />}
          </button>
        )}
        {swap && children !== undefined && (
          <button
            type="button"
            aria-label={`${t('editor.shelf.settings')}: ${name}`}
            title={t('editor.shelf.settings')}
            aria-expanded={open}
            aria-controls={open ? id : undefined}
            onClick={() => onOpen(!open)}
            className={TOOL}
          >
            <ChevronDown aria-hidden="true" className={turn} />
          </button>
        )}
        {onUp !== undefined && (
          <IconButton
            icon={ArrowUp}
            label={`${t('actions.moveUp')}: ${name}`}
            disabled={!onUp}
            onClick={() => onUp?.()}
          />
        )}
        {onDown !== undefined && (
          <IconButton
            icon={ArrowDown}
            label={`${t('actions.moveDown')}: ${name}`}
            disabled={!onDown}
            onClick={() => onDown?.()}
          />
        )}
        {onRemove && (
          <IconButton
            icon={Trash2}
            danger
            label={`${t('actions.removeThis')}: ${name}`}
            onClick={onRemove}
          />
        )}
      </div>
      {open && children && (
        <div id={id} className="animate-fade-in space-y-3 border-t border-line px-3 py-3">
          {children}
        </div>
      )}
    </li>
  )
}
