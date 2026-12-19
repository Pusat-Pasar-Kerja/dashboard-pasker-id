import type { DatasetDetail, RefreshAnswer, UploadPreview } from '@dashboard/shared'
import { useMutation } from '@tanstack/react-query'
import { FileCheck, RotateCw } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/ui/Button'
import { FormAlert, TextField } from '../../components/ui/Form'
import { Section } from '../../components/ui/Section'
import { useToast } from '../../components/ui/toast-context'
import { inLocale, useLocale } from '../../i18n/use-locale'
import { apiErrorText } from '../../lib/api-errors'
import { useDataSource } from '../../services/use-data-source'
import { FileDrop } from '../FileDrop'
import { LeaveGuard } from '../guard'
import { RowNotes } from '../RowNotes'
import { SheetPicker } from '../SheetPicker'
import { useDataChanged } from '../use-data-changed'
import { Notice } from './ProtectionPart'

/** Say how it went; figures that are held or failed explain themselves on the page. */
function useUpdated() {
  const { t } = useTranslation()
  const toast = useToast()
  const changed = useDataChanged()
  return ({ snapshot }: RefreshAnswer) => {
    void changed()
    if (snapshot.status_code === 'FAILED') toast.show(t('data.update.failed'), 'error')
    else if (snapshot.status_code === 'READY') toast.show(t('data.update.done'))
    else if (snapshot.status_code === 'HELD') toast.show(t('data.update.held'), 'error')
    else toast.show(t('data.update.reading'))
  }
}

/** Ask the source for the newest figures, outside its schedule. */
export function RefreshBox({ code, dataset }: { code: string; dataset: DatasetDetail }) {
  const { t } = useTranslation()
  const ds = useDataSource()
  const updated = useUpdated()
  const [asOf, setAsOf] = useState('')
  const refresh = useMutation({
    mutationFn: () => ds.refreshDataset(code, dataset.id, asOf || null),
    onSuccess: (answer) => {
      setAsOf('')
      updated(answer)
    },
  })
  const reading = dataset.latest?.status_code === 'RUNNING'
  return (
    <Section title={t('data.update.refreshTitle')} description={t('data.update.refreshHint')}>
      <form
        className="flex flex-col gap-4 sm:flex-row sm:items-start"
        onSubmit={(event) => {
          event.preventDefault()
          refresh.mutate()
        }}
      >
        <AsOfField value={asOf} onChange={setAsOf} />
        <Button
          type="submit"
          icon={RotateCw}
          loading={refresh.isPending || reading}
          className="sm:mt-6"
        >
          {t('data.update.refresh')}
        </Button>
      </form>
      <div className="mt-4 empty:hidden">
        <FormAlert message={refresh.isError ? apiErrorText(t, refresh.error) : null} />
      </div>
    </Section>
  )
}

function AsOfField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { t } = useTranslation()
  return (
    <TextField
      className="sm:w-80"
      label={t('data.about.asOf')}
      hint={t('data.about.asOfHint')}
      type="date"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  )
}

/** A newer file for the same dataset: charts keep working as long as the columns stay. */
export function ReplaceFileBox({ code, dataset }: { code: string; dataset: DatasetDetail }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const ds = useDataSource()
  const updated = useUpdated()
  const [preview, setPreview] = useState<UploadPreview | null>(null)
  const [asOf, setAsOf] = useState('')
  const own = dataset.fields.filter((field) => !field.formula)
  const keys = new Set(preview?.columns.map((column) => column.key))
  const missing = preview ? own.filter((field) => !keys.has(field.field_key)) : []
  const known = new Set(own.map((field) => field.field_key))
  const added = (preview?.columns ?? []).filter((column) => !known.has(column.key))
  const empty = preview !== null && preview.row_count === 0
  const send = useMutation({
    mutationFn: (file: UploadPreview) =>
      ds.replaceFile(code, dataset.id, {
        upload_id: file.upload_id,
        source: { kind: 'FILE', sheet: file.sheet, header_row: file.header_row },
        data_as_of: asOf || null,
      }),
    onSuccess: (answer) => {
      setPreview(null)
      setAsOf('')
      updated(answer)
    },
  })
  return (
    <Section title={t('data.update.fileTitle')} description={t('data.update.fileHint')}>
      <LeaveGuard dirty={preview !== null && !send.isPending} />
      <div className="space-y-5">
        <FileDrop code={code} current={preview} onPreview={setPreview} />
        {preview && (
          <div className="animate-fade-in space-y-5">
            <SheetPicker code={code} preview={preview} onPreview={setPreview} />
            <RowNotes preview={preview} />
            {missing.length > 0 && (
              <FormAlert
                message={t('data.update.fileMissing', {
                  names: missing
                    .map((field) => inLocale(locale, field.label, field.label_en))
                    .join(', '),
                })}
              />
            )}
            {empty && <FormAlert message={t('data.new.emptyFile')} />}
            {missing.length === 0 && added.length > 0 && known.size > 0 && (
              <Notice
                text={t('data.update.fileAdded', {
                  names: added.map((column) => column.label).join(', '),
                })}
              />
            )}
            {preview.doubtful.length > 0 && (
              <Notice
                text={t('data.update.fileDoubtful', { names: preview.doubtful.join(', ') })}
              />
            )}
            <FormAlert message={send.isError ? apiErrorText(t, send.error) : null} />
            <div className="flex flex-col gap-4 border-t border-line pt-4 sm:flex-row sm:items-start sm:justify-between">
              <AsOfField value={asOf} onChange={setAsOf} />
              <div className="flex flex-col-reverse gap-2 sm:mt-6 sm:flex-row">
                <Button
                  variant="secondary"
                  disabled={send.isPending}
                  onClick={() => setPreview(null)}
                >
                  {t('actions.cancel')}
                </Button>
                <Button
                  icon={FileCheck}
                  loading={send.isPending}
                  disabled={missing.length > 0 || empty}
                  onClick={() => send.mutate(preview)}
                >
                  {t('data.update.useFile')}
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </Section>
  )
}
