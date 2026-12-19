import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/** The cross in the corner of a dialog, level with its title. */
export function CloseButton({
  onClick,
  disabled,
  first = true,
}: {
  onClick: () => void
  disabled?: boolean
  /** Gets the focus when the dialog opens; false where a search box does. */
  first?: boolean
}) {
  const { t } = useTranslation()
  return (
    <button
      type="button"
      data-autofocus={first || undefined}
      onClick={onClick}
      disabled={disabled}
      className="-mt-2 -mr-2 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-neutral-soft disabled:opacity-50"
    >
      <X aria-hidden="true" className="size-5" />
      <span className="sr-only">{t('actions.close')}</span>
    </button>
  )
}
