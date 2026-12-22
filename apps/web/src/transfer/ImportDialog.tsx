import {
  CONTENT_FILE_LIMITS,
  formatWib,
  isJsonFileName,
  type DatasetListItem,
  type ImportDatasetMatch,
  type ImportPreview,
} from '@dashboard/shared'
import { skipToken, useMutation, useQuery } from '@tanstack/react-query'
import {
  CircleCheck,
  CircleX,
  FileJson,
  TriangleAlert,
  Unlink,
  UploadCloud,
  type LucideIcon,
} from 'lucide-react'
import type { TFunction } from 'i18next'
import { useId, useRef, useState, type DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { Badge, type Tone } from '../components/ui/Badge'
import { FormAlert, SelectField } from '../components/ui/Form'
import { FormDialog } from '../components/ui/FormDialog'
import { useToast } from '../components/ui/toast-context'
import { KIND_PATH, useContentChanged } from '../hooks/content'
import { useDatasets } from '../hooks/queries'
import { inLocale, useLocale } from '../i18n/use-locale'
import { apiErrorText, serverText } from '../lib/api-errors'
import { formatBytes } from '../lib/format'
import { spacePath } from '../lib/home'
import { ApiClientError } from '../services/api-client'
import { useDataSource } from '../services/use-data-source'
import { readText } from './read-text'

/** The file as it was read in this browser; the server reads it again every time. */
interface PickedFile {
  name: string
  size: number
  text: string
  /** Tells two picks apart, also of the same file. */
  serial: number
}

const COUNTED = ['worksheets', 'dashboards', 'stories', 'pictures'] as const

type MatchState = 'ok' | 'missing' | 'unlinked' | 'none'
const STATE: Record<MatchState, { tone: Tone; icon: LucideIcon }> = {
  ok: { tone: 'success', icon: CircleCheck },
  missing: { tone: 'warning', icon: TriangleAlert },
  unlinked: { tone: 'warning', icon: Unlink },
  none: { tone: 'danger', icon: CircleX },
}

const stateOf = (match: ImportDatasetMatch): MatchState => {
  if (!match.chosen) return 'none'
  if (match.fields.some((field) => !field.found)) return 'missing'
  return match.unlinked.length > 0 ? 'unlinked' : 'ok'
}

/** Every message of a failed request in plain words; the first one alone when none is known. */
function errorText(t: TFunction, error: unknown): string {
  const known =
    error instanceof ApiClientError
      ? error.details.flatMap((detail) => serverText(t, detail.message) ?? [])
      : []
  return known.length > 0 ? known.join(' ') : apiErrorText(t, error)
}

/**
 * "Impor dari Berkas": a file made with "Unduh Berkas" in another workspace. The server reads
 * it, finds the datasets by name, and names every column that is missing here. Everything is
 * made as a draft.
 */
export function ImportDialog({
  open,
  code,
  onClose,
}: {
  open: boolean
  code: string
  onClose: () => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const ds = useDataSource()
  const navigate = useNavigate()
  const changed = useContentChanged()
  const { show } = useToast()
  const inputId = useId()
  const serial = useRef(0)
  const [file, setFile] = useState<PickedFile | null>(null)
  const [chosen, setChosen] = useState<Record<string, string>>({})
  const [refused, setRefused] = useState<string | null>(null)
  const [tried, setTried] = useState(false)
  const [over, setOver] = useState(false)
  const datasets = useDatasets(code, open)

  const request = file && { file_name: file.name, text: file.text, datasets: chosen }
  const preview = useQuery({
    queryKey: ['import-preview', code, file?.serial ?? 0, chosen],
    queryFn: open && request ? () => ds.previewImport(code, request) : skipToken,
    // Another dataset was picked: keep showing the last answer until the new one is there.
    placeholderData: (last, query) => (query?.queryKey[2] === file?.serial ? last : undefined),
    // The file can be large; nothing of it is kept once the dialog is closed.
    gcTime: 0,
    retry: false,
  })
  const importing = useMutation({
    mutationFn: () => ds.importContent(code, request ?? { file_name: '', text: '' }),
    onSuccess: (result) => {
      changed(code)
      show(t('board.transfer.imported', { title: result.title }))
      close()
      void navigate(spacePath(code, `${KIND_PATH[result.kind]}/${result.id}`))
    },
    // The workspace may have changed since the preview: show how it stands now.
    onError: () => void preview.refetch(),
  })

  function close() {
    setFile(null)
    setChosen({})
    setRefused(null)
    setTried(false)
    importing.reset()
    onClose()
  }

  async function take(picked: File | undefined) {
    if (!picked || importing.isPending) return
    setTried(false)
    importing.reset()
    const refuse = (message: string) => {
      setRefused(message)
      setFile(null)
    }
    if (!isJsonFileName(picked.name)) return refuse(t('board.transfer.refused.type'))
    if (picked.size > CONTENT_FILE_LIMITS.bytes) {
      const limit = formatBytes(CONTENT_FILE_LIMITS.bytes, locale)
      return refuse(t('board.transfer.refused.size', { limit }))
    }
    try {
      const text = await readText(picked)
      serial.current += 1
      setRefused(null)
      setChosen({})
      setFile({ name: picked.name, size: picked.size, text, serial: serial.current })
    } catch {
      refuse(t('board.transfer.refused.unreadable'))
    }
  }

  const drop = (event: DragEvent) => {
    event.preventDefault()
    setOver(false)
    void take(event.dataTransfer.files[0])
  }

  const data = file ? preview.data : undefined
  const ready = !!data && data.refusals.length === 0 && !preview.isFetching
  const submit = () => {
    setTried(true)
    if (ready) importing.mutate()
  }
  const notReady = () => {
    if (!file) return t('board.transfer.needFile')
    if (!data || data.refusals.length === 0) return null
    const reasons = data.refusals.map((refusal) => serverText(t, refusal) ?? '').filter(Boolean)
    return [t('board.transfer.notReady'), ...reasons].join(' ')
  }
  const message =
    refused ??
    (file && preview.isError ? errorText(t, preview.error) : null) ??
    (importing.isError ? errorText(t, importing.error) : null) ??
    (tried ? notReady() : null)

  return (
    <FormDialog
      open={open}
      title={t('board.transfer.import')}
      description={t('board.transfer.intro')}
      submitLabel={t('board.transfer.submit')}
      busy={importing.isPending}
      onSubmit={submit}
      onCancel={close}
    >
      <div
        onDragOver={(event) => {
          event.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
        // Once a file is read, the drop area shrinks to one row and leaves room for the preview.
        className={`flex gap-3 rounded-xl border-2 border-dashed transition-colors ${
          file
            ? 'flex-wrap items-center p-3'
            : 'flex-col items-center justify-center p-4 text-center'
        } ${over ? 'border-brand-600 bg-brand-50' : 'border-line-strong bg-canvas/60'}`}
      >
        <span
          className={`inline-flex size-10 shrink-0 items-center justify-center rounded-xl ${
            file ? 'bg-success-soft text-success' : 'chip-gradient'
          }`}
        >
          {file ? (
            <FileJson aria-hidden="true" className="size-5" />
          ) : (
            <UploadCloud aria-hidden="true" className="size-5" />
          )}
        </span>
        {file ? (
          <p className="min-w-0 flex-1 text-sm">
            <span className="block font-semibold break-words">{file.name}</span>
            <span className="text-ink-muted">{formatBytes(file.size, locale)}</span>
          </p>
        ) : (
          <p className="text-sm font-semibold">{t('board.transfer.drop')}</p>
        )}
        <label
          htmlFor={inputId}
          className="inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-line-strong bg-surface px-4 text-sm font-semibold text-ink focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand-500 hover:bg-neutral-soft"
        >
          {file ? t('board.transfer.other') : t('board.transfer.pick')}
          <input
            id={inputId}
            type="file"
            accept=".json,application/json"
            className="sr-only"
            onChange={(event) => {
              void take(event.target.files?.[0])
              // The same file can be picked again after it was corrected.
              event.target.value = ''
            }}
          />
        </label>
        {!file && (
          <p className="max-w-md text-xs text-ink-muted">
            {t('board.transfer.limits', { size: formatBytes(CONTENT_FILE_LIMITS.bytes, locale) })}
          </p>
        )}
      </div>
      {file && preview.isPending && !preview.isError && (
        <p role="status" className="animate-soft-pulse text-sm text-ink-muted">
          {t('board.transfer.reading')}
        </p>
      )}
      {data && (
        <PreviewPart
          data={data}
          datasets={datasets.data}
          busy={preview.isFetching}
          onChoose={(ref, id) => {
            setTried(false)
            setChosen((now) => ({ ...now, [ref]: id }))
          }}
        />
      )}
      <FormAlert message={message} />
    </FormDialog>
  )
}

function PreviewPart({
  data,
  datasets,
  busy,
  onChoose,
}: {
  data: ImportPreview
  /** Not there yet while the list loads. */
  datasets: DatasetListItem[] | undefined
  busy: boolean
  onChoose: (ref: string, id: string) => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const counts = COUNTED.filter((part) => data.counts[part] > 0).map((part) =>
    t(`board.transfer.count.${part}`, { count: data.counts[part] }),
  )
  // Names are not unique: two datasets of the same name also say when they last changed.
  const list = datasets ?? []
  const names = list.map((dataset) => dataset.name)
  const options = list.map((dataset) => ({
    value: dataset.id,
    label:
      names.indexOf(dataset.name) === names.lastIndexOf(dataset.name)
        ? inLocale(locale, dataset.name, dataset.name_en)
        : `${inLocale(locale, dataset.name, dataset.name_en)} · ${formatWib(dataset.updated_at, locale, false)}`,
  }))
  const nameOf = (ref: string) => {
    const match = data.datasets.find((dataset) => dataset.ref === ref)
    return match ? inLocale(locale, match.name, match.name_en) : ref
  }
  return (
    // Scrolls on its own, so the dialog and its buttons stay on a laptop screen.
    // The side room keeps the focus rings of the fields visible.
    <div
      role="region"
      aria-label={t('board.transfer.contents')}
      aria-busy={busy || undefined}
      tabIndex={0}
      className={`-mx-1.5 max-h-[min(24rem,40vh)] animate-fade-in space-y-4 overflow-y-auto rounded-xl px-1.5 py-1 transition-opacity ${
        busy ? 'opacity-60' : ''
      }`}
    >
      <section className="rounded-xl bg-canvas p-3">
        <h3 className="text-xs font-semibold text-ink-muted">
          {t(`board.transfer.kind.${data.kind}`)}
        </h3>
        <p className="mt-1 font-semibold break-words text-brand-800">
          {inLocale(locale, data.title, data.title_en)}
        </p>
        {counts.length > 0 && <p className="text-sm text-ink-muted">{counts.join(', ')}</p>}
        {data.exported_at && (
          <p className="text-xs text-ink-muted">
            {t('board.transfer.exportedAt', { time: formatWib(data.exported_at, locale) })}
          </p>
        )}
      </section>
      {data.datasets.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm font-semibold">{t('board.transfer.datasets')}</h3>
          <ul className="space-y-3">
            {data.datasets.map((match) => (
              <DatasetMatch
                key={match.ref}
                match={match}
                options={options}
                noData={datasets?.length === 0}
                nameOf={nameOf}
                onChoose={onChoose}
              />
            ))}
          </ul>
        </section>
      )}
      <ul className="space-y-1.5 rounded-xl border border-line p-3 text-sm text-ink-muted">
        {data.same_title.length > 0 && (
          <li>
            {t('board.transfer.sameTitleNote', {
              titles: data.same_title.map((part) => `“${part.title}”`).join(', '),
            })}
          </li>
        )}
        {data.left_out.length > 0 && (
          <li>{t('board.transfer.leftOutNote', { names: data.left_out.join(', ') })}</li>
        )}
        <li>{t('board.transfer.draftNote')}</li>
      </ul>
    </div>
  )
}

function DatasetMatch({
  match,
  options,
  noData,
  nameOf,
  onChoose,
}: {
  match: ImportDatasetMatch
  options: { value: string; label: string }[]
  /** The workspace has no dataset at all. */
  noData: boolean
  nameOf: (ref: string) => string
  onChoose: (ref: string, id: string) => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const state = stateOf(match)
  const missing = match.fields.filter((field) => !field.found)
  const how = noData
    ? t('board.transfer.how.EMPTY')
    : match.match === 'NAME' && match.same_name > 1
      ? t('board.transfer.how.NAME_SEVERAL', { count: match.same_name })
      : t(`board.transfer.how.${match.match ?? 'NONE'}`, { table: match.table ?? '' })
  return (
    <li className="space-y-2 rounded-xl border border-line p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="min-w-0 font-semibold break-words">
          {inLocale(locale, match.name, match.name_en)}
        </p>
        <Badge
          tone={STATE[state].tone}
          icon={STATE[state].icon}
          label={t(`board.transfer.state.${state}`)}
        />
      </div>
      <p className="text-xs text-ink-muted">{how}</p>
      <SelectField
        label={t('board.transfer.useDataset')}
        required
        value={match.chosen ?? ''}
        options={[
          ...(match.chosen ? [] : [{ value: '', label: t('board.transfer.chooseDataset') }]),
          ...options,
        ]}
        onChange={(event) => {
          if (event.target.value) onChoose(match.ref, event.target.value)
        }}
      />
      {state === 'ok' && (
        <p className="text-sm text-success">
          {t('board.transfer.allFields', { count: match.fields.length })}
        </p>
      )}
      {match.chosen && missing.length > 0 && (
        <div className="text-sm">
          <p>{t('board.transfer.missingIntro', { count: missing.length })}</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {missing.map((field) => (
              <li key={field.key} className="break-words">
                {inLocale(locale, field.label, field.label_en)}{' '}
                <span className="text-ink-muted">({field.key})</span>
                {field.formula && (
                  <span className="block text-xs text-ink-muted">
                    {t('board.transfer.formulaNote', { formula: field.formula })}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {match.unlinked.map((ref) => (
        <p key={ref} className="text-sm">
          {t('board.transfer.unlinkedNote', { name: nameOf(ref) })}
        </p>
      ))}
    </li>
  )
}
