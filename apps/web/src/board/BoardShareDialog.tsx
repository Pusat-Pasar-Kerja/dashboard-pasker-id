import { Check, Copy, X } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { QrCode } from '../components/QrCode'
import { Overlay } from './Overlay'
import type { ShareInfo } from './Toolbar'

/** A value to copy, with the button beside it. */
export function CopyField({
  label,
  value,
  hint,
  rows = 1,
}: {
  label: string
  value: string
  hint?: string
  rows?: number
}) {
  const { t } = useTranslation()
  const id = useId()
  const [copied, setCopied] = useState(false)
  const field = useRef<HTMLTextAreaElement & HTMLInputElement>(null)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
    } catch {
      // Without permission (an iframe, an old browser) the marked text can still be copied.
      field.current?.select()
      document.execCommand('copy')
    }
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2000)
  }
  const look =
    'w-full min-w-0 flex-1 rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink'
  const shared = {
    id,
    ref: field,
    readOnly: true,
    value,
    onFocus: () => field.current?.select(),
  }
  return (
    <div>
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <div className="mt-1 flex items-start gap-2">
        {rows > 1 ? (
          <textarea {...shared} rows={rows} className={`${look} py-2 font-mono text-xs`} />
        ) : (
          <input {...shared} className={`${look} h-11`} />
        )}
        <button
          type="button"
          onClick={() => void copy()}
          className="inline-flex h-11 shrink-0 items-center gap-2 rounded-lg bg-brand-700 px-3 text-sm font-semibold text-white hover:bg-brand-800"
        >
          {copied ? (
            <Check aria-hidden="true" className="size-4" />
          ) : (
            <Copy aria-hidden="true" className="size-4" />
          )}
          <span aria-live="polite">{copied ? t('actions.copied') : t('actions.copy')}</span>
        </button>
      </div>
      {hint && <p className="mt-1 text-xs text-ink-muted">{hint}</p>}
    </div>
  )
}

export function BoardShareDialog({
  share,
  open,
  onClose,
}: {
  share: ShareInfo
  open: boolean
  onClose: () => void
}) {
  const { t } = useTranslation()
  if (!open) return null
  return (
    <Overlay
      label={t('board.share.title')}
      onClose={onClose}
      className="max-h-full max-w-xl space-y-5 overflow-y-auto p-6"
    >
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">{t('board.share.title')}</h2>
          <p className="text-sm break-words text-ink-muted">{share.title}</p>
        </div>
        <button
          type="button"
          data-autofocus
          onClick={onClose}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-neutral-soft"
        >
          <X aria-hidden="true" className="size-5" />
          <span className="sr-only">{t('actions.close')}</span>
        </button>
      </header>
      <CopyField label={t('board.share.link')} value={share.url} hint={t('board.share.linkHint')} />
      {share.shortUrl && (
        <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
          <QrCode
            value={share.shortUrl}
            size={132}
            label={t('board.share.qr', { title: share.title })}
            className="shrink-0 rounded-lg border border-line"
          />
          <div className="w-full min-w-0 flex-1">
            <CopyField
              label={t('board.share.short')}
              value={share.shortUrl}
              hint={t('board.share.shortHint')}
            />
          </div>
        </div>
      )}
      {share.embedCode && (
        <CopyField
          label={t('board.share.embed')}
          value={share.embedCode}
          hint={t('board.share.embedHint')}
          rows={5}
        />
      )}
    </Overlay>
  )
}
