import type { QueryFilter, RowLevel, RowRequestDto } from '@dashboard/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Inbox } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ButtonLink } from '../../components/ui/Button'
import { CheckboxField, FormAlert, TextArea } from '../../components/ui/Form'
import { FormDialog } from '../../components/ui/FormDialog'
import { DescriptionList } from '../../components/ui/Section'
import { useCurrentUser } from '../../hooks/queries'
import { useLocale } from '../../i18n/use-locale'
import { apiErrorText } from '../../lib/api-errors'
import { formatNumber } from '../../lib/format'
import { useDataSource } from '../../services/use-data-source'
import type { RowColumn } from './cell'
import { useFilterText } from './use-filter-text'
import { MY_REQUESTS, refreshRowRequests } from './use-row-requests'

/** The server's rule for the purpose. */
const PURPOSE = { min: 10, max: 300 }

/**
 * "Ajukan Unduhan": a file of detail rows is only made after an administrator says yes. The
 * request keeps the filters in use, so the file holds what was on screen.
 */
export function RowRequestDialog({
  open,
  onClose,
  code,
  datasetId,
  name,
  filters,
  columns,
  rows,
  level,
  people,
  identity,
  inSource,
  origin,
}: {
  open: boolean
  onClose: () => void
  code: string
  datasetId: string
  /** Name of the data, in the reader's language. */
  name: string
  filters: QueryFilter[]
  /** The columns the filters refer to, for their names. */
  columns: RowColumn[]
  /** How many rows the file would hold now. */
  rows: number
  level: RowLevel
  people: boolean
  /** The rows hold NIK or names, which stay out of the file unless an administrator allows them. */
  identity: boolean
  /**
   * The server says the rows are read straight from a source table with NIK or name columns:
   * only then can a file include them.
   */
  inSource: boolean
  /** Where the request comes from, such as the title of a dashboard. */
  origin?: string
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const ds = useDataSource()
  const client = useQueryClient()
  const filterText = useFilterText()
  const isAdmin = Boolean(useCurrentUser().data?.is_admin)
  // Where approving can include real NIK and names: level 2 on data about people, read from a
  // source table that holds them. The server checks again.
  const approvable = level === 'FULL' && people && inSource
  // An administrator's own request is approved at once, so they choose it here.
  const canReveal = isAdmin && approvable
  const [purpose, setPurpose] = useState('')
  const [real, setReal] = useState(false)
  const [tried, setTried] = useState(false)
  const [sent, setSent] = useState<RowRequestDto | null>(null)
  const ask = useMutation({
    mutationFn: () =>
      ds.requestRows(code, datasetId, {
        filters,
        purpose: purpose.trim(),
        ...(origin && { origin: origin.slice(0, 200) }),
        ...(canReveal && { real_identity: real }),
      }),
    onSuccess: (request) => {
      setSent(request)
      refreshRowRequests(client)
    },
  })
  const close = () => {
    if (ask.isPending) return
    ask.reset()
    setPurpose('')
    setReal(false)
    setTried(false)
    setSent(null)
    onClose()
  }
  const short = purpose.trim().length < PURPOSE.min

  if (sent) {
    return (
      <FormDialog
        open={open}
        title={t('data.rowRequest.sentTitle')}
        submitLabel={t('actions.done')}
        hideCancel
        onSubmit={close}
        onCancel={close}
      >
        <p className="text-sm">
          {t(sent.status === 'WAITING' ? 'data.rowRequest.sent' : 'data.rowRequest.sentAdmin')}
        </p>
        {/* Leaving the page closes the dialog with it. */}
        <ButtonLink to={MY_REQUESTS} variant="secondary" icon={Inbox}>
          {t('data.rowRequest.openMine')}
        </ButtonLink>
      </FormDialog>
    )
  }

  // What stays out of the file, said only where there is something to leave out, and not
  // where the tick below says it. "Unless an administrator allows them" only where one can.
  const leftOut =
    level === 'MASKED' && people
      ? t('data.rowRequest.maskedFile')
      : canReveal
        ? null
        : identity || people
          ? t(approvable ? 'data.rowRequest.identityLeftOut' : 'data.rowRequest.identityStaysOut')
          : null
  return (
    <FormDialog
      open={open}
      title={t('data.rowRequest.askTitle', { name })}
      description={t(isAdmin ? 'data.rowRequest.askBodyAdmin' : 'data.rowRequest.askBody')}
      submitLabel={t('data.rowRequest.send')}
      busy={ask.isPending}
      onSubmit={() => {
        setTried(true)
        if (!short) ask.mutate()
      }}
      onCancel={close}
    >
      <DescriptionList
        items={[
          {
            label: t('data.rowRequest.filters'),
            value:
              filters.length > 0 ? (
                <ul className="space-y-0.5">
                  {filters.map((filter, i) => (
                    <li key={i}>{filterText(filter, columns)}</li>
                  ))}
                </ul>
              ) : (
                t('data.rowRequest.allRows')
              ),
            wide: true,
          },
          {
            label: t('data.rowRequest.rows'),
            value: t('data.rows', { count: rows, rows: formatNumber(rows, locale) }),
          },
        ]}
      />
      {leftOut && <p className="rounded-xl bg-info-soft p-3 text-sm text-info">{leftOut}</p>}
      {canReveal && (
        <CheckboxField
          label={t('admin.rowRequests.realIdentity')}
          hint={t('data.rowRequest.includeIdentityHint')}
          checked={real}
          onChange={(event) => setReal(event.target.checked)}
        />
      )}
      <TextArea
        label={t('data.rowRequest.purpose')}
        hint={t('data.rowRequest.purposeHint')}
        required
        rows={3}
        maxLength={PURPOSE.max}
        value={purpose}
        error={tried && short ? t('form.tooShort', { min: PURPOSE.min }) : undefined}
        onChange={(event) => setPurpose(event.target.value)}
      />
      <FormAlert message={ask.isError ? apiErrorText(t, ask.error) : null} />
    </FormDialog>
  )
}
