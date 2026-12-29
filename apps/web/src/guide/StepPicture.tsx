import { ChevronLeft, ChevronRight, ZoomIn } from 'lucide-react'
import { useId, useRef, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { Rich } from '../components/Rich'
import { Button } from '../components/ui/Button'
import { CloseButton } from '../components/ui/CloseButton'
import { useExitRef } from '../components/ui/exit'
import { useFocusTrap } from '../hooks/use-focus-trap'
import { PICTURE_SIZE } from './pictures'

export interface StepPictureItem {
  src: string
  /** What the picture shows, for screen readers. */
  alt: string
  /** The step's own words, shown under the enlarged picture. */
  text: string
  /** "Langkah 2 dari 4"; empty for the one picture of a topic without steps. */
  counter: string
}

/** A small picture under a step; pressing it opens the large one. */
export function PictureButton({
  src,
  label,
  onOpen,
}: {
  src: string
  label: string
  onOpen: () => void
}) {
  const { t } = useTranslation()
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={label}
      className="group relative block w-full max-w-xl overflow-hidden rounded-xl border border-line bg-surface shadow-xs transition-shadow hover:shadow-md"
    >
      <img
        src={src}
        alt=""
        width={PICTURE_SIZE.width}
        height={PICTURE_SIZE.height}
        loading="lazy"
        decoding="async"
        className="block h-auto w-full"
      />
      <span
        aria-hidden="true"
        className="absolute right-2 bottom-2 inline-flex items-center gap-1.5 rounded-full bg-brand-900/85 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors group-hover:bg-brand-900"
      >
        <ZoomIn className="size-3.5" />
        {t('guide.picture.zoom')}
      </span>
    </button>
  )
}

/**
 * The enlarged picture of one step, with the step's words under it and buttons (or the arrow
 * keys) to the other pictures of the same topic.
 */
export function PictureViewer({
  title,
  items,
  index,
  onIndex,
  onClose,
}: {
  title: string
  items: readonly StepPictureItem[]
  index: number | null
  onIndex: (index: number) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const ref = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const textId = useId()
  useFocusTrap(index !== null, ref, onClose, '[data-autofocus]')
  const exitRef = useExitRef<HTMLDivElement>()
  const item = index === null ? undefined : items[index]
  if (index === null || !item) return null
  const last = items.length - 1

  function go(to: number) {
    if (to < 0 || to > last) return
    onIndex(to)
    // A button that turns off at either end would drop the focus; the other one takes it.
    const focused = document.activeElement
    const nav = (side: string) => ref.current?.querySelector<HTMLElement>(`[data-nav="${side}"]`)
    if (to === 0 && focused === nav('previous')) nav('next')?.focus()
    if (to === last && focused === nav('next')) nav('previous')?.focus()
  }
  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'ArrowLeft') go((index ?? 0) - 1)
    if (event.key === 'ArrowRight') go((index ?? 0) + 1)
  }

  // Portal to <body>, like the other dialogs: a moving page wrapper would carry it off-screen.
  return createPortal(
    <div ref={exitRef} className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4">
      <div
        aria-hidden="true"
        className="absolute inset-0 animate-fade-in bg-brand-900/60 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={textId}
        onKeyDown={onKeyDown}
        className="relative flex max-h-full w-full max-w-6xl animate-pop-in flex-col overflow-hidden rounded-2xl bg-surface shadow-lg"
      >
        <div className="flex items-start gap-3 border-b border-line px-4 py-3 sm:px-5">
          <div className="min-w-0 flex-1">
            {item.counter && <p className="text-xs font-semibold text-brand-700">{item.counter}</p>}
            <h2 id={titleId} className="text-base font-semibold break-words">
              {title}
            </h2>
          </div>
          <CloseButton onClick={onClose} />
        </div>
        <div className="min-h-0 flex-1 overflow-auto bg-neutral-soft p-2 sm:p-3">
          <img
            key={item.src}
            src={item.src}
            alt={item.alt}
            width={PICTURE_SIZE.width}
            height={PICTURE_SIZE.height}
            className="mx-auto block h-auto max-h-[calc(100dvh-12rem)] w-auto max-w-full animate-fade-in rounded-lg border border-line bg-surface"
          />
        </div>
        <div className="flex flex-col gap-3 border-t border-line px-4 py-3 sm:flex-row sm:items-center sm:px-5">
          <p id={textId} className="min-w-0 flex-1 text-sm break-words">
            <Rich text={item.text} />
          </p>
          {items.length > 1 && (
            <div className="grid shrink-0 grid-cols-2 gap-2 sm:flex">
              <Button
                variant="secondary"
                icon={ChevronLeft}
                data-nav="previous"
                disabled={index === 0}
                onClick={() => go(index - 1)}
              >
                {t('pagination.previous')}
              </Button>
              <Button
                variant="secondary"
                data-nav="next"
                disabled={index === last}
                onClick={() => go(index + 1)}
              >
                {t('pagination.next')}
                <ChevronRight aria-hidden="true" className="size-4" />
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
