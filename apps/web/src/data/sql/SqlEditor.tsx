import { useId, useRef, type ReactNode, type RefObject } from 'react'

/**
 * A plain text box with line numbers. Tab keeps moving the focus, as people with a keyboard
 * expect; Ctrl+Enter (or Cmd+Enter) runs the statement.
 */
export function SqlEditor({
  label,
  value,
  onChange,
  onRun,
  textRef,
  hint,
  rows = 12,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  onRun?: () => void
  /** For buttons that put a name where the cursor is. */
  textRef?: RefObject<HTMLTextAreaElement | null>
  hint?: ReactNode
  rows?: number
}) {
  const id = useId()
  const numbers = useRef<HTMLDivElement>(null)
  const lines = value.split('\n').length
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      <div className="flex overflow-hidden rounded-lg border border-line-strong bg-surface font-mono text-[0.8125rem] leading-6 focus-within:border-brand-500 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand-500">
        {/* Outside the flow: a long statement must not make the box taller. */}
        <div aria-hidden="true" className="relative w-11 shrink-0 border-r border-line bg-canvas">
          <div
            ref={numbers}
            className="absolute inset-0 overflow-hidden py-2 pr-2 text-right text-ink-muted select-none"
          >
            {Array.from({ length: lines }, (_, i) => (
              <div key={i}>{i + 1}</div>
            ))}
          </div>
        </div>
        <textarea
          ref={textRef}
          id={id}
          rows={rows}
          wrap="off"
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          aria-describedby={hint ? `${id}-hint` : undefined}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onScroll={(event) => {
            if (numbers.current) numbers.current.scrollTop = event.currentTarget.scrollTop
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
              event.preventDefault()
              onRun?.()
            }
          }}
          className="min-w-0 flex-1 resize-y bg-transparent px-3 py-2 text-ink outline-none"
        />
      </div>
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-xs text-ink-muted">
          {hint}
        </p>
      )}
    </div>
  )
}
