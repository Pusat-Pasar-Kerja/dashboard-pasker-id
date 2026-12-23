import {
  BACKUP_CODES_LOW,
  type CurrentUser,
  type TwoFactorCodes,
  type TwoFactorSetup,
} from '@dashboard/shared'
import { useQueryClient } from '@tanstack/react-query'
import { ListRestart, ShieldAlert, ShieldCheck, ShieldOff, Smartphone } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocale } from '../../i18n/use-locale'
import { formatDateTime } from '../../lib/format'
import { useDataSource } from '../../services/use-data-source'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Section } from '../ui/Section'
import { useToast } from '../ui/toast-context'
import { TWO_FACTOR_ANCHOR } from './anchor'
import { BackupCodesPanel } from './BackupCodesPanel'
import { CheckDialog } from './CheckDialog'
import { KeyPanel } from './KeyPanel'
import { SETUP_KEY } from './setup-key'
import { SetupFlow } from './SetupFlow'

type View =
  | { step: 'status' }
  | { step: 'setup' }
  | { step: 'move'; setup: TwoFactorSetup }
  | { step: 'codes'; codes: string[]; done: string }

type Check = 'codes' | 'move' | 'off'

/**
 * Two-step verification on the profile: whether it is on and since when, how many backup codes
 * are left, and every change to it. Administrators cannot switch it off.
 */
export function TwoFactorSection({ user }: { user: CurrentUser }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const ds = useDataSource()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [view, setView] = useState<View>({ step: 'status' })
  const [check, setCheck] = useState<Check | null>(null)
  const status = user.two_factor
  const left = status.backup_codes_left

  /** On, moved, or new codes: the account is up to date at once, the codes stay on screen. */
  const showCodes = (answer: TwoFactorCodes, done: string) => {
    queryClient.setQueryData(['me'], answer.user)
    queryClient.removeQueries({ queryKey: SETUP_KEY })
    setView({ step: 'codes', codes: answer.backup_codes, done })
  }

  const body = () => {
    if (view.step === 'setup') {
      return (
        <SetupFlow
          onConfirmed={(answer) => showCodes(answer, t('twoFactor.turnedOn'))}
          onCancel={() => setView({ step: 'status' })}
        />
      )
    }
    if (view.step === 'move') {
      return (
        <KeyPanel
          setup={view.setup}
          moving
          onConfirmed={(answer) => showCodes(answer, t('twoFactor.moved'))}
          onCancel={() => setView({ step: 'status' })}
        />
      )
    }
    if (view.step === 'codes') {
      return (
        <BackupCodesPanel
          codes={view.codes}
          account={user.email}
          onDone={() => {
            toast.show(view.done)
            setView({ step: 'status' })
          }}
        />
      )
    }
    return (
      <div className="space-y-4">
        <p className="max-w-prose text-sm text-ink-muted">{t('twoFactor.intro')}</p>
        {status.enabled && status.enabled_at && (
          <p className="text-sm">
            {t('twoFactor.sinceNote', { date: formatDateTime(status.enabled_at, locale) })}{' '}
            {left !== null && t('twoFactor.codesLeftNote', { count: left })}
          </p>
        )}
        {status.enabled && left !== null && left <= BACKUP_CODES_LOW && status.available && (
          <p className="flex items-start gap-2 rounded-lg bg-warning-soft p-3 text-sm text-ink">
            <ShieldAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning" />
            <span>{t('twoFactor.codesLowNote')}</span>
          </p>
        )}
        {!status.available && (
          <p className="text-sm text-ink-muted">{t('twoFactor.unavailableNote')}</p>
        )}
        {status.enabled && status.required && (
          <p className="text-sm text-ink-muted">{t('twoFactor.requiredNote')}</p>
        )}
        {status.available && (
          <div className="flex flex-wrap gap-2">
            {!status.enabled && (
              <Button icon={ShieldCheck} onClick={() => setView({ step: 'setup' })}>
                {t('twoFactor.setUp')}
              </Button>
            )}
            {status.enabled && (
              <>
                <Button variant="secondary" icon={ListRestart} onClick={() => setCheck('codes')}>
                  {t('twoFactor.newCodes')}
                </Button>
                <Button variant="secondary" icon={Smartphone} onClick={() => setCheck('move')}>
                  {t('twoFactor.move')}
                </Button>
                {!status.required && (
                  <Button variant="secondary" icon={ShieldOff} onClick={() => setCheck('off')}>
                    {t('twoFactor.turnOff')}
                  </Button>
                )}
              </>
            )}
          </div>
        )}
      </div>
    )
  }

  const close = () => setCheck(null)

  return (
    <div id={TWO_FACTOR_ANCHOR} className="scroll-mt-24 lg:col-span-2">
      <Section
        title={t('twoFactor.title')}
        action={
          <Badge
            tone={status.enabled ? 'success' : 'warning'}
            icon={status.enabled ? ShieldCheck : ShieldAlert}
            label={t(status.enabled ? 'twoFactor.on' : 'twoFactor.off')}
          />
        }
      >
        {body()}
      </Section>
      {check === 'codes' && (
        <CheckDialog
          title={t('twoFactor.newCodes')}
          body={t('twoFactor.check.newCodesBody')}
          submitLabel={t('twoFactor.check.newCodesSubmit')}
          run={(password, code) => ds.newBackupCodes(password, code)}
          onDone={(answer) => {
            close()
            showCodes(answer, t('twoFactor.codesMade'))
          }}
          onCancel={close}
        />
      )}
      {check === 'move' && (
        <CheckDialog
          title={t('twoFactor.move')}
          body={t('twoFactor.check.moveBody')}
          submitLabel={t('twoFactor.check.moveSubmit')}
          run={(password, code) => ds.moveTwoFactor(password, code)}
          onDone={(setup) => {
            close()
            setView({ step: 'move', setup })
          }}
          onCancel={close}
        />
      )}
      {check === 'off' && (
        <CheckDialog
          title={t('twoFactor.turnOff')}
          body={t('twoFactor.check.offBody')}
          submitLabel={t('twoFactor.check.offSubmit')}
          run={(password, code) => ds.turnOffTwoFactor(password, code)}
          onDone={(saved) => {
            close()
            queryClient.setQueryData(['me'], saved)
            toast.show(t('twoFactor.turnedOff'))
          }}
          onCancel={close}
        />
      )}
    </div>
  )
}
