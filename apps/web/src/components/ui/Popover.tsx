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

/** Where the animation of an opening panel starts: at its button. */
const ORIGIN = {
  up: { start: 'origin-bottom-left', end: 'origin-bottom-right' },
  down: { start: 'origin-top-left', end: 'origin-top-right' },
}

/** How high a panel may reach: to the top of what scrolls around it, or the bar of the page. */
function ceilingOf(panel: HTMLElement): number {
  const scrolls = /auto|scroll|hidden|clip/
  let box = panel.parentElement
  while (box && !scrolls.test(getComputedStyle(box).overflowY)) box = box.parentElement
  return Math.max(72, box?.getBoundingClientRect().top ?? 0)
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
  const [{ side, shift, up }, setPlace] = useState({ side: align, shift: 0, up: false })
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
    // Low in the window its last choices would lie below the edge: it opens upwards. The page
    // gives the height: a phone reports a taller window while a panel sticks out at its side.
    const height = panel.offsetHeight + 14
    const low = document.documentElement.clientHeight - anchor.bottom < height
    setPlace({
      side: next,
      shift: Math.round(over),
      up: low && anchor.top - ceilingOf(panel) > height,
    })
  }, [align])
  return (
    <div
      ref={exitRef}
      id={id}
      role="group"
      aria-label={label}
      data-popover=""
      // Never narrower than the button that opened it, so both edges of a list line up.
      className={`absolute z-40 min-w-full max-w-[calc(100vw-1.5rem)] animate-pop-in rounded-xl border border-line-strong bg-surface p-1.5 text-left shadow-lg ${
        up ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
      } ${side === 'end' ? 'right-0' : 'left-0'} ${ORIGIN[up ? 'up' : 'down'][side]} ${className}`}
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

/** Something to set for the actions under it; it leaves the menu open. */
export interface MenuSetting {
  key: string
  content: ReactNode
  separated?: boolean
}

const SEPARATED = 'mt-1 border-t border-line pt-1'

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
  actions: (MenuAction | MenuSetting)[]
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
              ...event.currentTarget.querySelectorAll<HTMLElement>(
                'button:not(:disabled), input:checked',
              ),
            ]
            const at = items.indexOf(document.activeElement as HTMLElement)
            const step = event.key === 'ArrowDown' ? 1 : -1
            items[(at + step + items.length) % items.length]?.focus()
          }}
        >
          {actions.map((action, index) => {
            if ('content' in action) {
              return (
                <li key={action.key} className={action.separated ? SEPARATED : ''}>
                  {action.content}
                </li>
              )
            }
            const { label: text, icon: Icon, onSelect, danger, disabled, note, separated } = action
            return (
              <li key={text} className={separated ? SEPARATED : ''}>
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
            )
          })}
        </ul>
      )}
    </Popover>
  )
}
