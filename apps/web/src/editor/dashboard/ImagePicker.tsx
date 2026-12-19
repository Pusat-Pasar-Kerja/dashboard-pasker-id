import type { FileDto } from '@dashboard/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ImageUp, X } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Overlay } from '../../board/Overlay'
import { Button } from '../../components/ui/Button'
import { FormAlert, TextField } from '../../components/ui/Form'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { useSpace } from '../../hooks/use-space'
import { apiErrorText } from '../../lib/api-errors'
import { useDataSource } from '../../services/use-data-source'

/** Choose a picture of this workspace or add one; every picture says what it shows. */
export function ImagePicker({
  kind,
  onClose,
  onPick,
}: {
  kind: 'BANNER' | 'IMAGE'
  onClose: () => void
  onPick: (file: FileDto) => void
}) {
  const { t } = useTranslation()
  const ds = useDataSource()
  const { code } = useSpace()
  const client = useQueryClient()
  const inputId = useId()
  const files = useQuery({ queryKey: ['files', code], queryFn: () => ds.listFiles(code) })
  const [chosen, setChosen] = useState<File | null>(null)
  const [alt, setAlt] = useState('')
  const upload = useMutation({
    mutationFn: (file: File) => ds.uploadImage(code, file, kind, alt.trim()),
    onSuccess: (file) => {
      void client.invalidateQueries({ queryKey: ['files', code] })
      onPick(file)
    },
  })
  const pictures = (files.data ?? []).filter((file) =>
    kind === 'BANNER'
      ? file.file_kind === 'BANNER'
      : file.file_kind === 'IMAGE' || file.file_kind === 'LOGO',
  )
  return (
    <Overlay
      label={t('editor.pickImage.title')}
      onClose={onClose}
      className="flex max-h-full max-w-3xl flex-col p-5 sm:p-6"
    >
      <header className="flex shrink-0 items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">{t('editor.pickImage.title')}</h2>
          <p className="text-sm text-ink-muted">
            {kind === 'BANNER' ? t('editor.pickImage.bannerLead') : t('editor.pickImage.lead')}
          </p>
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
      <div className="mt-4 min-h-0 flex-1 space-y-5 overflow-y-auto p-0.5">
        <form
          className="space-y-3 rounded-xl border border-line p-4"
          onSubmit={(event) => {
            event.preventDefault()
            if (chosen && (kind === 'BANNER' || alt.trim())) upload.mutate(chosen)
          }}
        >
          {upload.isError && <FormAlert message={apiErrorText(t, upload.error)} />}
          <div>
            <label htmlFor={inputId} className="mb-1 block text-sm font-medium">
              {t('editor.pickImage.file')}
            </label>
            <input
              id={inputId}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(event) => setChosen(event.target.files?.[0] ?? null)}
              className="w-full rounded-lg border border-line-strong text-sm file:mr-3 file:min-h-11 file:border-0 file:bg-brand-50 file:px-4 file:font-semibold file:text-brand-700"
            />
            <p className="mt-1 text-xs text-ink-muted">{t('editor.pickImage.rules')}</p>
          </div>
          {kind === 'IMAGE' && (
            <TextField
              label={t('editor.image.alt')}
              hint={t('editor.image.altHint')}
              required
              maxLength={300}
              value={alt}
              onChange={(event) => setAlt(event.target.value)}
            />
          )}
          <Button
            type="submit"
            icon={ImageUp}
            loading={upload.isPending}
            disabled={!chosen || (kind === 'IMAGE' && !alt.trim())}
          >
            {t('editor.pickImage.upload')}
          </Button>
        </form>
        {files.isPending ? (
          <LoadingState rows={2} />
        ) : files.isError ? (
          <ErrorState error={files.error} onRetry={() => void files.refetch()} />
        ) : (
          pictures.length > 0 && (
            <div>
              <h3 className="mb-2 text-sm font-semibold">{t('editor.pickImage.existing')}</h3>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {pictures.map((file) => (
                  <li key={file.id}>
                    <button
                      type="button"
                      onClick={() => onPick(file)}
                      className="flex h-full w-full flex-col overflow-hidden rounded-xl border-2 border-line text-left hover:border-brand-600"
                    >
                      <img
                        src={ds.fileUrl(code, file.id)}
                        alt=""
                        loading="lazy"
                        className="h-28 w-full bg-canvas object-contain"
                      />
                      <span className="block w-full p-2 text-xs break-words text-ink-muted">
                        {file.alt_text || file.original_filename}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )
        )}
      </div>
    </Overlay>
  )
}
