import { formatDay } from '@dashboard/shared'
import { useMutation } from '@tanstack/react-query'
import { ChartColumn, CircleCheck, CircleX, Plus, RotateCcw, ShieldCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button, ButtonLink } from '../../components/ui/Button'
import { FormAlert } from '../../components/ui/Form'
import { Section } from '../../components/ui/Section'
import { useLocale } from '../../i18n/use-locale'
import { apiErrorText, serverText } from '../../lib/api-errors'
import { formatNumber } from '../../lib/format'
import { spacePath } from '../../lib/home'
import { useDataSource } from '../../services/use-data-source'
import type { Created } from '../create'

/** What became of the new data, in plain words, and the way on. */
export function CreateResult({
  code,
  made,
  left,
  onAnother,
  onRetry,
}: {
  code: string
  made: Created
  /** Columns that stayed in the source because they are personal or were not wanted. */
  left: string[]
  onAnother: () => void
  /** The unusable dataset is gone; go back and correct the source. */
  onRetry: () => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const ds = useDataSource()
  const { snapshot } = made
  const failed = snapshot.status_code === 'FAILED'
  const data = spacePath(code, `data/${made.id}`)
  const discard = useMutation({
    mutationFn: () => ds.deleteDataset(code, made.id),
    onSuccess: onRetry,
  })
  const Icon = failed ? CircleX : CircleCheck
  return (
    <Section>
      <div className="flex flex-col items-center gap-4 py-4 text-center">
        <span
          className={`inline-flex size-14 items-center justify-center rounded-2xl ${
            failed ? 'bg-danger-soft text-danger' : 'bg-success-soft text-success'
          }`}
        >
          <Icon aria-hidden="true" className="size-7" />
        </span>
        <div role="status" className="max-w-xl space-y-1">
          <h2 className="text-xl font-bold text-brand-800">
            {failed ? t('data.new.failedTitle') : t('data.new.doneTitle')}
          </h2>
          <p className="text-sm text-ink-muted">
            {failed
              ? (serverText(t, snapshot.error_message) ?? t('errors.INTERNAL_ERROR'))
              : t('data.new.doneBody', {
                  rows: formatNumber(snapshot.row_count ?? 0, locale),
                  asOf: snapshot.data_as_of
                    ? t('data.asOf', { date: formatDay(snapshot.data_as_of, locale, true) })
                    : t('data.asOfUnknown'),
                })}
          </p>
          {failed && <p className="text-sm text-ink-muted">{t('data.new.failedHint')}</p>}
        </div>

        {!failed && left.length > 0 && (
          <p className="flex w-full max-w-xl items-start gap-3 rounded-xl bg-success-soft p-4 text-left text-sm text-success">
            <ShieldCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
            <span className="min-w-0 break-words">
              {t('data.new.leftOut', { names: left.join(', ') })}
            </span>
          </p>
        )}
        {made.problem !== null && (
          <div className="w-full max-w-xl text-left">
            <FormAlert
              message={t('data.new.settingsProblem', { reason: apiErrorText(t, made.problem) })}
            />
          </div>
        )}
        <FormAlert message={discard.isError ? apiErrorText(t, discard.error) : null} />

        <div className="flex flex-wrap justify-center gap-2 pt-2">
          {failed ? (
            <>
              <Button icon={RotateCcw} loading={discard.isPending} onClick={() => discard.mutate()}>
                {t('data.new.correct')}
              </Button>
              <ButtonLink to={data} variant="secondary">
                {t('data.new.open')}
              </ButtonLink>
            </>
          ) : (
            <>
              <ButtonLink to={spacePath(code, `worksheet/baru?data=${made.id}`)} icon={ChartColumn}>
                {t('data.new.makeChart')}
              </ButtonLink>
              <ButtonLink to={data} variant="secondary">
                {t('data.new.open')}
              </ButtonLink>
              <Button variant="ghost" icon={Plus} onClick={onAnother}>
                {t('data.new.another')}
              </Button>
            </>
          )}
        </div>
      </div>
    </Section>
  )
}
