import type { UploadPreview } from '@dashboard/shared'
import { UPLOAD_LIMITS } from '@dashboard/shared'
import { useMutation } from '@tanstack/react-query'
import { FileSpreadsheet, UploadCloud } from 'lucide-react'
import { useId, useState, type DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { FormAlert } from '../components/ui/Form'
import { useLocale } from '../i18n/use-locale'
import { apiErrorText } from '../lib/api-errors'
import { formatBytes, formatNumber, formatPercent } from '../lib/format'
import { useDataSource } from '../services/use-data-source'
import { ACCEPTED, fileProblem } from './file-check'

/** Pick or drop one CSV or Excel file, watch it travel, and hand over what the server saw. */
export function FileDrop({
  code,
  current,
  onPreview,
}: {
  code: string
  /** The file that was already read, so the box can say which one is in use. */
  current: UploadPreview | null
  onPreview: (preview: UploadPreview) => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const ds = useDataSource()
  const id = useId()
  const [over, setOver] = useState(false)
  const [progress, setProgress] = useState(0)
  const [refused, setRefused] = useState<string | null>(null)

  const upload = useMutation({
    mutationFn: (file: File) => ds.uploadData(code, file, setProgress),
    onSuccess: onPreview,
  })

  const take = (file: File | undefined) => {
    if (!file || upload.isPending) return
    const problem = fileProblem(file)
    setRefused(
      problem &&
        t(`data.file.refused.${problem.code}`, { limit: formatBytes(problem.limit, locale) }),
    )
    if (problem) return
    setProgress(0)
    upload.mutate(file)
  }
  const drop = (event: DragEvent) => {
    event.preventDefault()
    setOver(false)
    take(event.dataTransfer.files[0])
  }

  const percent = Math.round(progress * 100)
  return (
    <div className="space-y-3">
      <div
        onDragOver={(event) => {
          event.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
        className={`flex min-h-44 flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-5 text-center transition-colors ${
          over ? 'border-brand-600 bg-brand-50' : 'border-line-strong bg-canvas/60'
        }`}
      >
        {upload.isPending ? (
          <div role="status" className="w-full max-w-sm space-y-2">
            <p className="text-sm font-semibold break-words">
              {percent < 100 ? t('data.file.sending') : t('data.file.reading')}
            </p>
            <div
              role="progressbar"
              aria-label={t('data.file.sending')}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
              className="h-2 overflow-hidden rounded-full bg-neutral-soft"
            >
              <div
                className={`h-full rounded-full bg-brand-600 transition-[width] duration-300 ${
                  percent >= 100 ? 'animate-soft-pulse' : ''
                }`}
                style={{ width: `${percent}%` }}
              />
            </div>
            <p className="text-xs text-ink-muted tabular-nums">
              {formatPercent(percent, locale, 0)}
            </p>
          </div>
        ) : (
          <>
            <span
              className={`inline-flex size-12 items-center justify-center rounded-xl ${
                current ? 'bg-success-soft text-success' : 'chip-gradient'
              }`}
            >
              {current ? (
                <FileSpreadsheet aria-hidden="true" className="size-6" />
              ) : (
                <UploadCloud aria-hidden="true" className="size-6" />
              )}
            </span>
            {current ? (
              <p className="max-w-full text-sm">
                <span className="block font-semibold break-words">{current.filename}</span>
                <span className="text-ink-muted">
                  {t('data.file.found', {
                    rows: formatNumber(current.row_count, locale),
                    columns: formatNumber(current.columns.length + current.personal.length, locale),
                  })}
                </span>
              </p>
            ) : (
              <p className="text-sm font-semibold">{t('data.file.drop')}</p>
            )}
            <label
              htmlFor={id}
              className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-line-strong bg-surface px-4 text-sm font-semibold text-ink focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand-500 hover:bg-neutral-soft"
            >
              {current ? t('data.file.other') : t('data.file.pick')}
              <input
                id={id}
                type="file"
                accept={ACCEPTED}
                className="sr-only"
                onChange={(event) => {
                  take(event.target.files?.[0])
                  // The same file can be picked again after it was corrected.
                  event.target.value = ''
                }}
              />
            </label>
            <p className="max-w-md text-xs text-ink-muted">
              {t('data.file.limits', {
                csv: formatBytes(UPLOAD_LIMITS.csvBytes, locale),
                xlsx: formatBytes(UPLOAD_LIMITS.xlsxBytes, locale),
                rows: formatNumber(UPLOAD_LIMITS.rows, locale),
                columns: formatNumber(UPLOAD_LIMITS.columns, locale),
              })}
            </p>
          </>
        )}
      </div>
      <FormAlert message={refused ?? (upload.isError ? apiErrorText(t, upload.error) : null)} />
    </div>
  )
}
