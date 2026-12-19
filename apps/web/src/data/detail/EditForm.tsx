import type { DatasetDetail } from '@dashboard/shared'
import { Pencil } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/ui/Button'
import { FormAlert } from '../../components/ui/Form'
import { apiErrorText } from '../../lib/api-errors'
import { focusFirstError } from '../focus'
import { LeaveGuard } from '../guard'

/** What every editable part of the dataset page gets. One part is open at a time. */
export interface PartProps {
  code: string
  dataset: DatasetDetail
  isAdmin: boolean
  /** The part being edited, or null. */
  editing: string | null
  onEdit: (part: string | null) => void
}

/** "Ubah", gone while something is being edited so nothing typed can get lost. */
export function EditButton({
  editing,
  label,
  onClick,
}: {
  editing: string | null
  /** For people who listen: which part this button changes. */
  label: string
  onClick: () => void
}) {
  const { t } = useTranslation()
  if (editing !== null) return null
  return (
    <Button variant="secondary" icon={Pencil} onClick={onClick}>
      {t('actions.edit')}
      <span className="sr-only">: {label}</span>
    </Button>
  )
}

/**
 * A form that takes the place of what it changes. Saving without changes just closes it;
 * leaving with changes asks first.
 */
export function EditForm({
  dirty,
  valid = true,
  busy,
  error,
  submitLabel,
  onSubmit,
  onCancel,
  children,
}: {
  dirty: boolean
  valid?: boolean
  busy: boolean
  error: unknown
  submitLabel?: string
  onSubmit: () => void
  onCancel: () => void
  children: ReactNode
}) {
  const { t } = useTranslation()
  const form = useRef<HTMLFormElement>(null)
  useEffect(() => {
    form.current?.querySelector<HTMLElement>('input:not([type=radio]), textarea, select')?.focus()
  }, [])
  return (
    <form
      ref={form}
      noValidate
      className="animate-fade-in space-y-5"
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit()
        if (!valid) focusFirstError(event.currentTarget)
      }}
    >
      <LeaveGuard dirty={dirty && !busy} />
      <fieldset disabled={busy} className="min-w-0 space-y-5">
        {children}
      </fieldset>
      <FormAlert message={error ? apiErrorText(t, error) : null} />
      <div className="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:justify-end">
        <Button variant="secondary" disabled={busy} onClick={onCancel}>
          {t('actions.cancel')}
        </Button>
        <Button type="submit" loading={busy}>
          {submitLabel ?? t('actions.save')}
        </Button>
      </div>
    </form>
  )
}
