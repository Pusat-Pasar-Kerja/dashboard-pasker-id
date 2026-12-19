import { X } from 'lucide-react'
import { useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { useFocusTrap } from '../../hooks/use-focus-trap'
import { useExitRef } from '../ui/exit'

/**
 * Dialog for a longer form: the title and the buttons stay in view and only the middle
 * scrolls, so nothing is cut off on a small laptop or a phone. It is open for as long as it
 * is rendered.
 */
export function PanelDialog({
  title,
  subtitle,
  busy = false,
  dirty = false,
  focusField = true,
  onClose,
  onSubmit,
  footer,
  children,
}: {
  title: string
  subtitle?: ReactNode
  busy?: boolean
  /** Something was typed: a slip of the mouse outside the dialog must not throw it away. */
  dirty?: boolean
  /** Start in the first field; false for a dialog that is read before anything is typed. */
  focusField?: boolean
  onClose: () => void
  onSubmit?: () => void
  footer?: ReactNode
  children: ReactNode
}) {
  const { t } = useTranslation()
  const ref = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const exitRef = useExitRef<HTMLDivElement>()
  useFocusTrap(
    true,
    ref,
    busy ? () => undefined : onClose,
    focusField ? 'form input, form textarea, form select' : '[data-autofocus]',
  )
  return createPortal(
    <div
      ref={exitRef}
      className="fixed inset-0 z-50 flex items-end justify-center p-2 sm:items-center sm:p-4"
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 animate-fade-in bg-brand-900/45 backdrop-blur-[2px]"
        onClick={busy || dirty ? undefined : onClose}
      />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative flex max-h-full w-full max-w-2xl animate-pop-in flex-col overflow-hidden rounded-2xl bg-surface shadow-lg"
      >
        <header className="flex items-start justify-between gap-3 border-b border-line py-4 pr-3 pl-5 sm:pl-6">
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg font-semibold break-words">
              {title}
            </h2>
            {subtitle && <p className="mt-0.5 text-sm break-words text-ink-muted">{subtitle}</p>}
          </div>
          <button
            type="button"
            data-autofocus
            onClick={onClose}
            disabled={busy}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-neutral-soft disabled:opacity-50"
          >
            <X aria-hidden="true" className="size-5" />
            <span className="sr-only">{t('actions.close')}</span>
          </button>
        </header>
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            if (!busy) onSubmit?.()
          }}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
            {children}
          </div>
          {footer && (
            <div className="flex flex-col-reverse gap-2 border-t border-line px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
              {footer}
            </div>
          )}
        </form>
      </div>
    </div>,
    document.body,
  )
}
