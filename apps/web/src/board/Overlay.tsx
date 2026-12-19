import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useExitRef } from '../components/ui/exit'
import { useFocusTrap } from '../hooks/use-focus-trap'

/**
 * The part of this page that can be seen. In an iframe as high as its content, "the middle of
 * the window" may lie far outside the screen; only the browser knows what is visible there.
 */
function useVisibleArea() {
  const [area, setArea] = useState<{ top: number; height: number } | null>(null)
  useLayoutEffect(() => {
    if (window.parent === window || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver((entries) => {
      const seen = entries[0]?.intersectionRect
      if (seen && seen.height > 120 && seen.height < window.innerHeight - 1) {
        setArea({ top: seen.top, height: seen.height })
      }
      observer.disconnect()
    })
    observer.observe(document.documentElement)
    return () => observer.disconnect()
  }, [])
  return area
}

/** A window over the dashboard: dimmed page, focus kept inside, Escape and a click close it. */
export function Overlay({
  label,
  className,
  onClose,
  children,
}: {
  label: string
  /** Size and layout of the panel. */
  className: string
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const exitRef = useExitRef<HTMLDivElement>()
  const area = useVisibleArea()
  useFocusTrap(true, ref, onClose, '[data-autofocus]')
  return createPortal(
    <div ref={exitRef} className="fixed inset-0 z-50">
      <div
        aria-hidden="true"
        className="absolute inset-0 animate-fade-in bg-brand-900/45 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div
        className="pointer-events-none absolute inset-x-0 flex items-center justify-center p-3 sm:p-6"
        style={area ?? { top: 0, height: '100%' }}
      >
        <div
          ref={ref}
          role="dialog"
          aria-modal="true"
          aria-label={label}
          className={`pointer-events-auto relative w-full animate-pop-in rounded-2xl bg-surface shadow-lg ${className}`}
        >
          {children}
        </div>
      </div>
    </div>,
    document.body,
  )
}
