import {
  CONTENT_FILE_LIMITS,
  formatWib,
  isJsonFileName,
  parseContentFileText,
  type ContentFileProblem,
  type DatasetListItem,
  type ImportDatasetMatch,
  type ImportPreview,
} from '@dashboard/shared'
import { skipToken, useMutation, useQuery } from '@tanstack/react-query'
import {
  CircleCheck,
  CircleX,
  Copy,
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
import { Button } from '../components/ui/Button'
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
import { fitText, problemsText } from './problem-text'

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
function errorText(t: TFunction, error: unknown, updating = false): string {
  // Saved by someone else after the summary: the summary is fetched again, so it can be read
  // before pressing again.
  const newer =
    updating && error instanceof ApiClientError && error.status === 409
      ? error.details.find((detail) => detail.field === 'base_version')
      : undefined
  if (newer) {
    const name = /^NEWER\|(.+)$/.exec(newer.message)?.[1]
    return name
      ? t('board.transfer.updateConflictBy', { name })
      : t('board.transfer.updateConflict')
  }
  const known =
    error instanceof ApiClientError
      ? error.details.flatMap((detail) => serverText(t, detail.message) ?? [])
      : []
  return known.length > 0 ? known.join(' ') : apiErrorText(t, error)
}

/**
 * "Impor dari Berkas": a file made with "Unduh Berkas", by hand or by an assistant. The server
 * reads it, finds the datasets by name, and names every column that is missing here. Everything
 * is made as a draft. With a target it is "Perbarui dari Berkas": the file's dashboard becomes
 * the newest draft of that dashboard, which keeps its links and embed codes.
 */
export function ImportDialog({
  open,
  code,
  target = null,
  onClose,
}: {
  open: boolean
  code: string
  /** The dashboard that is updated; null = everything is made new. */
  target?: { id: string; title: string } | null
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
  // What this browser found wrong in the file; the server is not asked then.
  const [problems, setProblems] = useState<ContentFileProblem[] | null>(null)
  const [tried, setTried] = useState(false)
  const [over, setOver] = useState(false)
  const datasets = useDatasets(code, open)

  const request = file && { file_name: file.name, text: file.text, datasets: chosen }
  const preview = useQuery({
    queryKey: ['import-preview', code, target?.id ?? null, file?.serial ?? 0, chosen],
    queryFn:
      open && request && !problems
        ? () =>
            target ? ds.previewUpdate(code, target.id, request) : ds.previewImport(code, request)
        : skipToken,
    // Another dataset was picked: keep showing the last answer until the new one is there.
    placeholderData: (last, query) => (query?.queryKey[3] === file?.serial ? last : undefined),
    // The file can be large; nothing of it is kept once the dialog is closed.
    gcTime: 0,
    retry: false,
  })
  const importing = useMutation({
    mutationFn: () => {
      const body = request ?? { file_name: '', text: '' }
      if (!target) return ds.importContent(code, body)
      // The version the preview was made for: a save in between is not overwritten unseen.
      const base = preview.data?.update?.target.version
      return ds.updateFromFile(code, target.id, { ...body, base_version: base })
    },
    onSuccess: (result) => {
      changed(code)
      show(
        t(target ? 'board.transfer.updated' : 'board.transfer.imported', { title: result.title }),
      )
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
    setProblems(null)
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
      setProblems(null)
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
      const reading = parseContentFileText(text)
      setRefused(null)
      setChosen({})
      setProblems(reading.ok ? null : reading.problems)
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
    if (problems) return t('board.transfer.problemsAlert')
    if (!data || data.refusals.length === 0) return null
    const reasons = data.refusals.map((refusal) => serverText(t, refusal) ?? '').filter(Boolean)
    return [t('board.transfer.notReady'), ...reasons].join(' ')
  }
  const message =
    refused ??
    (file && preview.isError ? errorText(t, preview.error) : null) ??
    (importing.isError ? errorText(t, importing.error, Boolean(target)) : null) ??
    (tried ? notReady() : null)

  return (
    <FormDialog
      open={open}
      title={
        target
          ? t('board.transfer.updateTitle', { title: target.title })
          : t('board.transfer.import')
      }
      description={target ? t('board.transfer.updateIntro') : t('board.transfer.intro')}
      submitLabel={target ? t('board.transfer.updateSubmit') : t('board.transfer.submit')}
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
      {file && problems && <ProblemsPart problems={problems} />}
      {file && !problems && preview.isPending && !preview.isError && (
        <p role="status" className="animate-soft-pulse text-sm text-ink-muted">
          {t('board.transfer.reading')}
        </p>
      )}
      {data && !problems && (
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

/** Copies a text and says so; a browser that refuses gets a plain message instead. */
function CopyButton({ text }: { text: string }) {
  const { t } = useTranslation()
  const { show } = useToast()
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      show(t('board.transfer.copied'))
    } catch {
      show(t('board.transfer.copyFailed'), 'error')
    }
  }
  return (
    <Button type="button" variant="secondary" icon={Copy} onClick={() => void copy()}>
      {t('board.transfer.copyMessage')}
    </Button>
  )
}

/** What is wrong in the file, where, in the words of the check; and how to have it repaired. */
function ProblemsPart({ problems }: { problems: ContentFileProblem[] }) {
  const { t } = useTranslation()
  return (
    <section
      role="region"
      aria-label={t('board.transfer.problemsTitle')}
      tabIndex={0}
      className="-mx-1.5 max-h-[min(24rem,40vh)] animate-fade-in space-y-3 overflow-y-auto rounded-xl px-1.5 py-1"
    >
      <div className="rounded-xl border border-danger/30 bg-danger-soft p-3">
        <h3 className="font-semibold text-danger">{t('board.transfer.problemsTitle')}</h3>
        <p className="mt-1 text-sm">{t('board.transfer.problemsIntro')}</p>
      </div>
      <ol className="list-decimal space-y-2 pl-6 text-sm">
        {problems.map((problem, index) => (
          <li key={`${index}-${problem.where}`} className="break-words">
            {/* What to repair, in the words of the copied message, not where the file came from. */}
            <span className="font-semibold">
              {problem.code === 'IMPORT_BROKEN'
                ? problem.where
                : t(`board.transfer.fix.${problem.code}`)}
            </span>
            {problem.code === 'IMPORT_BROKEN' && (
              <code className="mt-0.5 block text-xs text-ink-muted">{problem.message}</code>
            )}
          </li>
        ))}
      </ol>
      <CopyButton text={problemsText(t, problems)} />
    </section>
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
  const plan = data.update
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
      {plan && <UpdatePart plan={plan} />}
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
      {data.refusals.length > 0 && datasets && (
        <CopyButton text={fitText(t, data, datasets, locale)} />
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
        <li>{t(plan ? 'board.transfer.updateNote' : 'board.transfer.draftNote')}</li>
      </ul>
    </div>
  )
}

/** "Perbarui dari Berkas": what happens to the dashboard's charts. */
function UpdatePart({ plan }: { plan: NonNullable<ImportPreview['update']> }) {
  const { t } = useTranslation()
  const lines = plan.charts
    ? (['same', 'changed', 'created'] as const)
        .filter((way) => plan.charts && plan.charts[way] > 0)
        .map((way) => t(`board.transfer.charts.${way}`, { count: plan.charts?.[way] ?? 0 }))
    : [t('board.transfer.charts.unknown')]
  return (
    <section className="space-y-2 rounded-xl border border-line p-3 text-sm">
      <h3 className="font-semibold">{t('board.transfer.updateWhat')}</h3>
      <ul className="list-disc space-y-1 pl-5">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
        {plan.unused.length > 0 && (
          <li>
            {t('board.transfer.unusedNote', {
              titles: plan.unused.map((title) => `“${title}”`).join(', '),
            })}
          </li>
        )}
        {plan.also_new.length > 0 && (
          <li>
            {t('board.transfer.alsoNewNote', {
              titles: plan.also_new.map((part) => `“${part.title}”`).join(', '),
            })}
          </li>
        )}
      </ul>
    </section>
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
