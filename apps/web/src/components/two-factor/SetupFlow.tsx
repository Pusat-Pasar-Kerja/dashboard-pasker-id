import type { TwoFactorCodes } from '@dashboard/shared'
import { useQuery } from '@tanstack/react-query'
import { RotateCcw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { apiErrorText } from '../../lib/api-errors'
import { useDataSource } from '../../services/use-data-source'
import { Button } from '../ui/Button'
import { FormAlert } from '../ui/Form'
import { LoadingState } from '../ui/States'
import { KeyPanel } from './KeyPanel'
import { SETUP_KEY } from './setup-key'

/** Asks the server for a key to scan, then shows it with the field for the first code. */
export function SetupFlow({
  onConfirmed,
  onCancel,
}: {
  onConfirmed: (answer: TwoFactorCodes) => void
  onCancel?: () => void
}) {
  const { t } = useTranslation()
  const ds = useDataSource()
  // A reload asks again and gets the same key, so a code scanned before still fits.
  const setup = useQuery({
    queryKey: SETUP_KEY,
    queryFn: () => ds.startTwoFactor(),
    staleTime: Infinity,
    retry: false,
  })

  if (setup.isPending) return <LoadingState rows={3} />
  if (setup.isError) {
    return (
      <div className="space-y-3">
        <FormAlert message={apiErrorText(t, setup.error)} />
        <div className="flex flex-wrap gap-2">
          {onCancel && (
            <Button variant="secondary" onClick={onCancel}>
              {t('actions.cancel')}
            </Button>
          )}
          <Button variant="secondary" icon={RotateCcw} onClick={() => void setup.refetch()}>
            {t('actions.retry')}
          </Button>
        </div>
      </div>
    )
  }
  return <KeyPanel setup={setup.data} onConfirmed={onConfirmed} onCancel={onCancel} />
}
