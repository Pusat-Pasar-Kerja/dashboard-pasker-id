import type { UploadPreview } from '@dashboard/shared'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../components/ui/Button'
import { FormAlert, SelectField, TextField } from '../components/ui/Form'
import { useLocale } from '../i18n/use-locale'
import { apiErrorText } from '../lib/api-errors'
import { formatNumber } from '../lib/format'
import { useDataSource } from '../services/use-data-source'

const LAST_HEADER_ROW = 50

/**
 * Official tables often have several sheets, and a title above the column names. The server
 * guesses both; here a person corrects the guess.
 */
export function SheetPicker({
  code,
  preview,
  onPreview,
}: {
  code: string
  preview: UploadPreview
  onPreview: (preview: UploadPreview) => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const ds = useDataSource()
  const [row, setRow] = useState(String(preview.header_row))
  // Another file or sheet brings its own heading row.
  const [seen, setSeen] = useState(preview)
  if (seen !== preview) {
    setSeen(preview)
    setRow(String(preview.header_row))
  }
  const again = useMutation({
    mutationFn: (input: { sheet?: string; header_row?: number }) =>
      ds.previewUpload(code, preview.upload_id, input),
    onSuccess: onPreview,
  })
  const number = Number(row)
  const valid = Number.isInteger(number) && number >= 1 && number <= LAST_HEADER_ROW
  const sheet = preview.sheet ?? undefined

  return (
    <div className="space-y-3">
      <div className="grid items-start gap-4 sm:grid-cols-2">
        {preview.sheets.length > 1 && (
          <SelectField
            label={t('data.file.sheet')}
            required
            value={preview.sheet ?? ''}
            disabled={again.isPending}
            onChange={(event) => again.mutate({ sheet: event.target.value })}
            options={preview.sheets.map((s) => ({
              value: s.name,
              label: t('data.file.sheetOption', {
                name: s.name,
                rows: formatNumber(s.rows, locale),
              }),
            }))}
          />
        )}
        <form
          className="flex items-start gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            if (valid) again.mutate({ sheet, header_row: number })
          }}
        >
          <TextField
            className="min-w-0 flex-1"
            label={t('data.file.headerRow')}
            hint={t('data.file.headerRowHint')}
            error={valid ? undefined : t('data.file.headerRowInvalid', { max: LAST_HEADER_ROW })}
            required
            type="number"
            inputMode="numeric"
            min={1}
            max={LAST_HEADER_ROW}
            value={row}
            onChange={(event) => setRow(event.target.value)}
          />
          <Button
            type="submit"
            variant="secondary"
            className="mt-6"
            loading={again.isPending}
            disabled={!valid || number === preview.header_row}
          >
            {t('actions.apply')}
          </Button>
        </form>
      </div>
      <FormAlert message={again.isError ? apiErrorText(t, again.error) : null} />
    </div>
  )
}
