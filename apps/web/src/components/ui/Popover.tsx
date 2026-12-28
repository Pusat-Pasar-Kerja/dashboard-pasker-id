import type { LucideIcon } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useExitRef } from './exit'

export interface TriggerProps {
  'aria-expanded': boolean
  'aria-controls': string | undefined
  'data-popover-trigger': ''
  onClick: () => void
}

/**
 * A panel under its button: filter choices, menus. Closes on a click elsewhere and on
 * Escape, gives the focus back, and opens to the side that has room.
 */
export function Popover({
  trigger,
  children,
  label,
  className = 'w-72',
  align = 'start',
  block = false,
  rootClass = '',
}: {
  trigger: (props: TriggerProps, open: boolean) => ReactNode
  children: (close: () => void) => ReactNode
  label: string
  /** Size of the panel. */
  className?: string
  align?: 'start' | 'end'
  /** The button fills its parent. */
  block?: boolean
  /** Classes of the box around button and panel, for its place in a row. */
  rootClass?: string
}) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const id = useId()
  const close = useCallback(
    (focusBack = true) => {
      setOpen(false)
      if (focusBack) document.querySelector<HTMLElement>(`[aria-controls="${id}"]`)?.focus()
    },
    [id],
  )

  useEffect(() => {
    if (!open) return
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) close(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      close()
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey, true)
    }
  }, [open, close])

  return (
    <div ref={root} className={`relative ${block ? 'w-full' : 'inline-flex'} ${rootClass}`}>
      {trigger(
        {
          'aria-expanded': open,
          'aria-controls': open ? id : undefined,
          'data-popover-trigger': '',
          onClick: () => setOpen((now) => !now),
        },
        open,
      )}
      {open && (
        <Panel id={id} label={label} align={align} className={className}>
          {children(close)}
        </Panel>
      )}
    </div>
  )
}

function Panel({
  id,
  label,
  align,
  className,
  children,
}: {
  id: string
  label: string
  align: 'start' | 'end'
  className: string
  children: ReactNode
}) {
  const exitRef = useExitRef<HTMLDivElement>()
  const inner = useRef<HTMLDivElement>(null)
  const [side, setSide] = useState(align)
  const [shift, setShift] = useState(0)
  useLayoutEffect(() => {
    const panel = inner.current?.parentElement
    const anchor = panel?.parentElement?.getBoundingClientRect()
    if (!panel || !anchor) return
    const room = document.documentElement.clientWidth
    const width = panel.offsetWidth
    const next =
      align === 'start' && anchor.left + width > room - 4
        ? 'end'
        : align === 'end' && anchor.right - width < 4
          ? 'start'
          : align
    // A small button in the middle of a phone has room on neither side: the panel slides
    // until all of it is on the screen.
    const left = next === 'start' ? anchor.left : anchor.right - width
    const over = left < 8 ? 8 - left : left + width > room - 8 ? room - 8 - (left + width) : 0
    setSide(next)
    setShift(Math.round(over))
  }, [align])
  return (
    <div
      ref={exitRef}
      id={id}
      role="group"
      aria-label={label}
      data-popover=""
      // Never narrower than the button that opened it, so both edges of a list line up.
      className={`absolute top-full z-40 mt-1.5 min-w-full max-w-[calc(100vw-1.5rem)] animate-pop-in rounded-xl border border-line-strong bg-surface p-1.5 text-left shadow-lg ${
        side === 'end' ? 'right-0 origin-top-right' : 'left-0 origin-top-left'
      } ${className}`}
      style={shift === 0 ? undefined : { translate: `${shift}px 0` }}
    >
      <div ref={inner}>{children}</div>
    </div>
  )
}

export interface MenuAction {
  label: string
  icon?: LucideIcon
  onSelect: () => void
  danger?: boolean
  disabled?: boolean
  /** Why it cannot be chosen, under it; written at full strength, unlike the dimmed action. */
  note?: string
  /** A thin line above, to group actions. */
  separated?: boolean
}

/** A short list of actions behind one button. */
export function ActionMenu({
  label,
  trigger,
  actions,
  align = 'end',
  className = 'w-60',
  rootClass,
}: {
  label: string
  trigger: (props: TriggerProps, open: boolean) => ReactNode
  actions: MenuAction[]
  align?: 'start' | 'end'
  className?: string
  rootClass?: string
}) {
  const noteId = useId()
  return (
    <Popover
      label={label}
      trigger={trigger}
      align={align}
      className={className}
      rootClass={rootClass}
    >
      {(close) => (
        <ul
          onKeyDown={(event) => {
            if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
            event.preventDefault()
            const items = [
              ...event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled)'),
            ]
            const at = items.indexOf(document.activeElement as HTMLElement)
            const step = event.key === 'ArrowDown' ? 1 : -1
            items[(at + step + items.length) % items.length]?.focus()
          }}
        >
          {actions.map(
            ({ label: text, icon: Icon, onSelect, danger, disabled, note, separated }, index) => (
              <li key={text} className={separated ? 'mt-1 border-t border-line pt-1' : ''}>
                <button
                  type="button"
                  disabled={disabled}
                  aria-describedby={note ? `${noteId}-${index}` : undefined}
                  onClick={() => {
                    close()
                    onSelect()
                  }}
                  className={`flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm disabled:opacity-45 ${
                    danger ? 'text-danger hover:bg-danger-soft' : 'text-ink hover:bg-brand-50'
                  }`}
                >
                  {Icon && <Icon aria-hidden="true" className="size-4 shrink-0" />}
                  <span className="min-w-0 break-words">{text}</span>
                </button>
                {note && (
                  <p
                    id={`${noteId}-${index}`}
                    className={`-mt-1.5 pr-3 pb-2 text-xs break-words text-ink-muted ${
                      Icon ? 'pl-[2.375rem]' : 'pl-3'
                    }`}
                  >
                    {note}
                  </p>
                )}
              </li>
            ),
          )}
        </ul>
      )}
    </Popover>
  )
}
