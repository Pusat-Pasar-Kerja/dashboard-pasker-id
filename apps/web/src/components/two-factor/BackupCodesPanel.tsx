import { CircleCheck, Copy, Download, Printer } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useBlocker } from 'react-router'
import { useLocale } from '../../i18n/use-locale'
import { saveFile } from '../../lib/download'
import { formatDateTime } from '../../lib/format'
import { Button } from '../ui/Button'
import { ConfirmDialog } from '../ui/Dialog'
import { CheckboxField } from '../ui/Form'
import { useToast } from '../ui/toast-context'
import { printSheet, sheetFileName, sheetText, type CodeSheet } from './backup-file'

/**
 * Ten new backup codes, shown once. The panel stays until the person ticks that the codes are
 * saved; leaving the page before that asks first, because the codes never come back.
 */
export function BackupCodesPanel({
  codes,
  account,
  onDone,
}: {
  codes: string[]
  /** The e-mail of the account, written on the saved and printed sheet. */
  account: string
  onDone: () => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const toast = useToast()
  const titleId = useId()
  const [saved, setSaved] = useState(false)
  const [madeAt] = useState(() => new Date().toISOString())

  const blocker = useBlocker(
    ({ currentLocation: now, nextLocation: next }) =>
      !saved && (now.pathname !== next.pathname || now.search !== next.search),
  )
  useEffect(() => {
    if (saved) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [saved])

  const sheet: CodeSheet = {
    title: t('twoFactor.codes.fileTitle'),
    account: t('twoFactor.codes.fileAccountNote', { email: account }),
    made: t('twoFactor.codes.fileMadeNote', { date: formatDateTime(madeAt, locale) }),
    rule: t('twoFactor.codes.fileRuleNote'),
    codes,
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(codes.join('\n'))
      toast.show(t('twoFactor.codes.copied'))
    } catch {
      toast.show(t('twoFactor.codes.copyError'), 'error')
    }
  }

  return (
    <section aria-labelledby={titleId} className="animate-fade-in space-y-4">
      <div className="space-y-1">
        <h3 id={titleId} className="text-base font-semibold">
          {t('twoFactor.codes.title')}
        </h3>
        <p className="text-sm text-ink-muted">{t('twoFactor.codes.intro')}</p>
      </div>
      <ol
        aria-label={t('twoFactor.codes.list')}
        className="grid grid-cols-1 gap-2 rounded-xl border border-line bg-canvas p-4 min-[420px]:grid-cols-2"
      >
        {codes.map((code, index) => (
          <li key={code} className="flex items-baseline gap-3">
            <span aria-hidden="true" className="w-5 text-right text-xs text-ink-muted tabular-nums">
              {index + 1}.
            </span>
            <code className="font-mono text-base font-semibold tracking-wider break-all text-ink">
              {code}
            </code>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" icon={Copy} onClick={() => void copy()}>
          {t('actions.copy')}
        </Button>
        <Button
          variant="secondary"
          icon={Download}
          onClick={() =>
            saveFile(
              new Blob([sheetText(sheet)], { type: 'text/plain;charset=utf-8' }),
              sheetFileName(t('twoFactor.codes.fileName')),
            )
          }
        >
          {t('twoFactor.codes.download')}
        </Button>
        <Button variant="secondary" icon={Printer} onClick={() => printSheet(sheet)}>
          {t('twoFactor.codes.print')}
        </Button>
      </div>
      <CheckboxField
        label={t('twoFactor.codes.saved')}
        hint={t('twoFactor.codes.savedHint')}
        checked={saved}
        onChange={(event) => setSaved(event.target.checked)}
      />
      <Button icon={CircleCheck} disabled={!saved} onClick={onDone}>
        {t('actions.done')}
      </Button>
      <ConfirmDialog
        open={blocker.state === 'blocked'}
        title={t('twoFactor.codes.leaveTitle')}
        body={t('twoFactor.codes.leaveBody')}
        confirmLabel={t('form.leave')}
        onConfirm={() => blocker.proceed?.()}
        onCancel={() => blocker.reset?.()}
      />
    </section>
  )
}
