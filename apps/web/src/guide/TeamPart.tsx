import type {
  ConnectionDto,
  CurrentUser,
  DatabaseMapDataset,
  DatasetDetail,
  DatasetListItem,
} from '@dashboard/shared'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { TFunction } from 'i18next'
import {
  CircleAlert,
  CircleCheck,
  CircleDashed,
  CircleOff,
  Copy,
  Database,
  FileArchive,
  FileDown,
  FileText,
  type LucideIcon,
} from 'lucide-react'
import { createContext, useContext, useId, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge, type Tone } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { SelectField } from '../components/ui/Form'
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States'
import { useToast } from '../components/ui/toast-context'
import { useContentList } from '../hooks/queries'
import { inLocale, useLocale } from '../i18n/use-locale'
import { saveFile } from '../lib/download'
import { formatDateTime, formatShortDateTime } from '../lib/format'
import { useDataSource } from '../services/use-data-source'
import { saveContentFile } from '../transfer/save-content-file'

/**
 * "Untuk Tim Data" in the guide: what someone who builds dashboards (with an assistant) needs,
 * for members who may edit somewhere. The list of databases is for administrators only.
 */

type Workspace = CurrentUser['workspaces'][number]

interface Team {
  workspaces: Workspace[]
  workspace: Workspace | null
  pick: (code: string) => void
  admin: boolean
}

const TeamContext = createContext<Team | null>(null)

function useTeam(): Team {
  const team = useContext(TeamContext)
  if (!team) throw new Error('useTeam outside TeamProvider')
  return team
}

export function TeamProvider({
  workspaces,
  admin,
  children,
}: {
  workspaces: Workspace[]
  admin: boolean
  children: ReactNode
}) {
  const [code, setCode] = useState<string | null>(null)
  const workspace =
    workspaces.find((space) => space.workspace_code === code) ?? workspaces[0] ?? null
  return (
    <TeamContext.Provider value={{ workspaces, workspace, pick: setCode, admin }}>
      {children}
    </TeamContext.Provider>
  )
}

/** One choice for the kit and the starting files; a single workspace is simply named. */
export function WorkspacePicker() {
  const { t } = useTranslation()
  const { workspaces, workspace, pick } = useTeam()
  if (!workspace) return null
  if (workspaces.length === 1) {
    return (
      <p className="mt-4 rounded-xl bg-brand-50 px-4 py-3 text-sm">
        <span className="font-semibold">{t('guide.team.workspace')}:</span> {workspace.name}.{' '}
        <span className="text-ink-muted">{t('guide.team.workspaceHint')}</span>
      </p>
    )
  }
  return (
    <SelectField
      className="mt-4 max-w-md"
      label={t('guide.team.workspace')}
      hint={t('guide.team.workspaceHint')}
      value={workspace.workspace_code}
      onChange={(event) => pick(event.target.value)}
      options={workspaces.map((space) => ({ value: space.workspace_code, label: space.name }))}
    />
  )
}

// ---------------------------------------------------------------------------- the kit

/** Details of the ready datasets, a few at a time, from the cache where it has them. */
async function readyDetails(
  load: (id: string) => Promise<DatasetDetail>,
  list: readonly DatasetListItem[],
): Promise<DatasetDetail[]> {
  const ready = list.filter((dataset) => dataset.status_code === 'READY')
  const out: DatasetDetail[] = []
  for (let start = 0; start < ready.length; start += 3) {
    out.push(...(await Promise.all(ready.slice(start, start + 3).map((one) => load(one.id)))))
  }
  return out
}

function CopyText({ text, label, done }: { text: string; label: string; done: string }) {
  const { t } = useTranslation()
  const toast = useToast()
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      toast.show(done)
    } catch {
      toast.show(t('guide.team.copyFailed'), 'error')
    }
  }
  return (
    <Button type="button" variant="secondary" icon={Copy} onClick={() => void copy()}>
      {label}
    </Button>
  )
}

/** "Paket untuk AI": download the kit of the chosen workspace, and the words to go with it. */
export function KitTools() {
  const { t } = useTranslation()
  const locale = useLocale()
  const ds = useDataSource()
  const client = useQueryClient()
  const toast = useToast()
  const { workspace } = useTeam()
  const [busy, setBusy] = useState<'md' | 'zip' | null>(null)
  const promptId = useId()
  if (!workspace) return null
  const code = workspace.workspace_code

  async function download(kind: 'md' | 'zip') {
    if (!workspace) return
    setBusy(kind)
    try {
      const list = await client.fetchQuery({
        queryKey: ['datasets', code],
        queryFn: () => ds.listDatasets(code),
      })
      const details = await readyDetails(
        (id) =>
          client.fetchQuery({
            queryKey: ['dataset', code, id],
            queryFn: () => ds.getDataset(code, id),
          }),
        list,
      )
      // The builder and its fixed texts load only when someone asks for a kit.
      const [{ joinKit, kitFileName, makeKit }, { KIT_TEXTS }] = await Promise.all([
        import('./kit'),
        import('./kit-texts'),
      ])
      const files = makeKit(t as unknown as TFunction, KIT_TEXTS[locale], {
        locale,
        workspace: { code, name: workspace.name },
        datasets: details,
        made: new Date(),
        version: __APP_VERSION__,
      })
      const name = kitFileName(t('guide.team.kitFile'), code)
      if (kind === 'md') {
        saveFile(new Blob([joinKit(files)], { type: 'text/markdown;charset=utf-8' }), `${name}.md`)
      } else {
        const { default: JSZip } = await import('jszip')
        const zip = new JSZip()
        for (const file of files) zip.file(file.name, file.text)
        saveFile(await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' }), `${name}.zip`)
      }
      toast.show(
        details.length > 0
          ? t('guide.team.made', { name: workspace.name })
          : t('guide.team.noDatasets'),
      )
    } catch {
      toast.show(t('guide.team.makeFailed'), 'error')
    } finally {
      setBusy(null)
    }
  }

  const prompt = t('guide.team.promptText')
  return (
    <div className="space-y-4 rounded-xl border border-line bg-neutral-soft/40 p-4">
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          icon={FileText}
          loading={busy === 'md'}
          disabled={busy !== null}
          onClick={() => void download('md')}
        >
          {t('guide.team.downloadKit')}
        </Button>
        <Button
          type="button"
          variant="secondary"
          icon={FileArchive}
          loading={busy === 'zip'}
          disabled={busy !== null}
          onClick={() => void download('zip')}
        >
          {t('guide.team.downloadZip')}
        </Button>
      </div>
      <p role="status" className="text-sm text-ink-muted">
        {busy ? t('guide.team.making') : ''}
      </p>
      <figure>
        <figcaption id={promptId} className="text-sm font-semibold">
          {t('guide.team.prompt')}
        </figcaption>
        <p className="text-sm text-ink-muted">{t('guide.team.promptHint')}</p>
        <pre
          aria-labelledby={promptId}
          tabIndex={0}
          className="mt-2 max-h-80 overflow-y-auto rounded-xl border border-line bg-surface p-4 text-xs leading-relaxed break-words whitespace-pre-wrap"
        >
          {prompt}
        </pre>
        <div className="mt-2">
          <CopyText
            text={prompt}
            label={t('guide.team.copyPrompt')}
            done={t('guide.team.promptCopied')}
          />
        </div>
      </figure>
    </div>
  )
}

// ---------------------------------------------------------------------------- starting files

/** "Templat Awal per Bagian": any dashboard of the workspace as a light file for an assistant. */
export function TemplateList() {
  const { t } = useTranslation()
  const locale = useLocale()
  const ds = useDataSource()
  const toast = useToast()
  const { workspace } = useTeam()
  const code = workspace?.workspace_code ?? ''
  const list = useContentList(code, 'DASHBOARD', Boolean(workspace))
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const searchId = useId()
  if (!workspace) return null
  if (list.isPending) return <LoadingState rows={3} />
  if (list.isError) return <ErrorState error={list.error} onRetry={() => void list.refetch()} />
  const items = list.data
  if (items.length === 0) {
    return (
      <EmptyState title={t('guide.team.templates')} description={t('guide.team.templatesEmpty')} />
    )
  }
  const words = search.trim().toLowerCase()
  const shown = items
    .map((item) => ({ item, title: inLocale(locale, item.title, item.title_en) }))
    .filter(
      ({ item }) =>
        !words ||
        item.title.toLowerCase().includes(words) ||
        (item.title_en ?? '').toLowerCase().includes(words),
    )
    .sort((a, b) => a.title.localeCompare(b.title, locale))

  async function download(id: string, title: string) {
    setBusy(id)
    try {
      // Without the pictures: a file an assistant can read and write back in one go.
      const file = await ds.exportContent(code, 'DASHBOARD', id, false)
      saveContentFile(file, title)
      toast.show(t('guide.team.templateDownloaded', { title }))
    } catch {
      toast.show(t('guide.team.templateFailed'), 'error')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-3">
      <h4 className="text-sm font-semibold">{t('guide.team.templates')}</h4>
      {items.length > 6 && (
        <div className="max-w-md">
          <label htmlFor={searchId} className="mb-1 block text-sm font-medium">
            {t('guide.team.searchTemplates')}
          </label>
          <input
            id={searchId}
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="min-h-11 w-full rounded-lg border border-line-strong bg-surface px-3 text-sm"
          />
        </div>
      )}
      {shown.length === 0 ? (
        <p role="status" className="text-sm text-ink-muted">
          {t('guide.team.noMatch')}
        </p>
      ) : (
        <ul
          tabIndex={items.length > 6 ? 0 : undefined}
          aria-label={t('guide.team.templates')}
          className="max-h-[28rem] divide-y divide-line overflow-y-auto rounded-xl border border-line"
        >
          {shown.map(({ item, title }) => (
            <li key={item.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium break-words">{title}</p>
                <p className="text-xs text-ink-muted">
                  {t('guide.team.pages', { count: item.parts })} ·{' '}
                  <time dateTime={item.updated_at} title={formatDateTime(item.updated_at, locale)}>
                    {t('guide.team.templateUpdated', {
                      time: formatShortDateTime(item.updated_at, locale),
                    })}
                  </time>
                </p>
              </div>
              <Button
                type="button"
                variant="secondary"
                icon={FileDown}
                loading={busy === item.id}
                disabled={busy !== null}
                aria-label={t('guide.team.templateDownloadOf', { title })}
                onClick={() => void download(item.id, title)}
              >
                {t('guide.team.templateDownload')}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------- from Tableau

interface TableauRow {
  tableau: string
  here: string
  note: string
}

interface FormulaRow {
  tableauExample: string
  hereExample: string
}

const rowsOf = <T,>(t: TFunction, key: string): T[] => {
  const value: unknown = (t as unknown as (key: string, options: object) => unknown)(key, {
    returnObjects: true,
  })
  return Array.isArray(value) ? (value as T[]) : []
}

/** "Dari Tableau ke DashBoard": the same idea under the name used here. */
export function TableauMap() {
  const { t } = useTranslation()
  const say = t as unknown as TFunction
  const rows = rowsOf<TableauRow>(say, 'guide.team.tableau.rows')
  const formulas = rowsOf<FormulaRow>(say, 'guide.team.tableau.formulaRows')
  const head = 'px-3 py-2 text-left text-xs font-semibold tracking-wide text-ink-muted uppercase'
  return (
    <div className="space-y-6">
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">{t('guide.topic.tableau.title')}</caption>
        <thead className="hidden border-b border-line md:table-header-group">
          <tr>
            <th scope="col" className={`${head} w-48`}>
              {t('guide.team.tableau.tableau')}
            </th>
            <th scope="col" className={`${head} w-52`}>
              {t('guide.team.tableau.here')}
            </th>
            <th scope="col" className={head}>
              {t('guide.team.tableau.note')}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((row) => (
            <tr key={row.tableau} className="grid grid-cols-2 gap-x-3 gap-y-1 py-3 md:table-row">
              <td className="md:px-3 md:py-3 md:align-top">
                <span className="block text-xs text-ink-muted md:hidden">
                  {t('guide.team.tableau.tableau')}
                </span>
                {row.tableau}
              </td>
              <td className="font-semibold text-brand-800 md:px-3 md:py-3 md:align-top">
                <span className="block text-xs font-normal text-ink-muted md:hidden">
                  {t('guide.team.tableau.here')}
                </span>
                {row.here}
              </td>
              <td className="col-span-2 text-ink-muted md:px-3 md:py-3 md:align-top">{row.note}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div>
        <h4 className="text-sm font-semibold">{t('guide.team.tableau.formulas')}</h4>
        <table className="mt-2 w-full border-collapse text-sm">
          <caption className="sr-only">{t('guide.team.tableau.formulas')}</caption>
          <thead className="hidden border-b border-line md:table-header-group">
            <tr>
              <th scope="col" className={`${head} w-1/2`}>
                {t('guide.team.tableau.tableau')}
              </th>
              <th scope="col" className={head}>
                {t('guide.team.tableau.here')}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {formulas.map((row) => (
              <tr key={row.tableauExample} className="grid gap-1 py-3 md:table-row">
                <td className="md:px-3 md:py-3 md:align-top">
                  <span className="block text-xs text-ink-muted md:hidden">
                    {t('guide.team.tableau.tableau')}
                  </span>
                  <code className="break-words">{row.tableauExample}</code>
                </td>
                <td className="md:px-3 md:py-3 md:align-top">
                  <span className="block text-xs text-ink-muted md:hidden">
                    {t('guide.team.tableau.here')}
                  </span>
                  {/^[A-Z_]+\(/.test(row.hereExample) ? (
                    <code className="font-semibold break-words text-brand-800">
                      {row.hereExample}
                    </code>
                  ) : (
                    <span className="text-ink-muted">{row.hereExample}</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------- databases

const STATE: Record<'OK' | 'FAILED' | 'NEW' | 'OFF', { tone: Tone; icon: LucideIcon }> = {
  OK: { tone: 'success', icon: CircleCheck },
  FAILED: { tone: 'danger', icon: CircleAlert },
  NEW: { tone: 'neutral', icon: CircleDashed },
  OFF: { tone: 'muted', icon: CircleOff },
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-ink-muted">{label}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  )
}

function DatasetLines({ datasets, empty }: { datasets: DatabaseMapDataset[]; empty: string }) {
  const { t } = useTranslation()
  if (datasets.length === 0) return <p className="text-sm text-ink-muted">{empty}</p>
  return (
    <ul className="list-disc space-y-1 pl-5 text-sm marker:text-brand-600">
      {datasets.map((dataset) => (
        <li key={dataset.id} className="break-words">
          <span className="font-medium">{dataset.name}</span>{' '}
          <span className="text-ink-muted">
            ({dataset.workspace_name}
            {dataset.table
              ? `, ${t('guide.team.db.table', { table: dataset.table })}`
              : dataset.source_kind === 'SQL'
                ? `, ${t('guide.team.db.query')}`
                : ''}
            )
          </span>
        </li>
      ))}
    </ul>
  )
}

function passwordText(t: TFunction, connection: ConnectionDto, locale: 'id' | 'en'): string {
  if (connection.has_password) {
    return t('guide.team.db.passwordStored', {
      date: connection.password_set_at
        ? formatShortDateTime(connection.password_set_at, locale)
        : '–',
    })
  }
  if (connection.secret_name) {
    return connection.secret_ready
      ? t('guide.team.db.passwordFile', { name: connection.secret_name })
      : t('guide.team.db.passwordFileMissing', { name: connection.secret_name })
  }
  return t('guide.team.db.passwordNone')
}

/** "Database dan Akun", administrators only: every database in use and its account name. */
export function DatabaseMap() {
  const { t } = useTranslation()
  const say = t as unknown as TFunction
  const locale = useLocale()
  const ds = useDataSource()
  const { admin } = useTeam()
  const map = useQuery({
    queryKey: ['database-map'],
    queryFn: () => ds.getDatabaseMap(),
    enabled: admin,
  })
  if (!admin) return null
  if (map.isPending) return <LoadingState rows={3} />
  if (map.isError) return <ErrorState error={map.error} onRetry={() => void map.refetch()} />
  const { app, connections, files } = map.data
  const card = 'rounded-xl border border-line p-4'
  const grid = 'mt-3 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3'
  return (
    <div className="space-y-6">
      <section aria-labelledby="judul-db-aplikasi" className={card}>
        <h4 id="judul-db-aplikasi" className="flex items-center gap-2 font-semibold">
          <Database aria-hidden="true" className="size-4 text-brand-700" />
          {t('guide.team.db.app')}
        </h4>
        <p className="mt-1 text-sm text-ink-muted">{t('guide.team.db.appNote')}</p>
        {app ? (
          <dl className={grid}>
            <Fact label={t('guide.team.db.engine')}>{t('guide.team.db.kind.APP')}</Fact>
            <Fact label={t('guide.team.db.host')}>
              <span className="break-all">{app.host}</span>
            </Fact>
            <Fact label={t('guide.team.db.port')}>{app.port}</Fact>
            <Fact label={t('guide.team.db.database')}>
              <span className="break-all">{app.database}</span>
            </Fact>
            <Fact label={t('guide.team.db.user')}>
              <span className="break-all">{app.user}</span>
            </Fact>
            <Fact label={t('guide.team.db.password')}>{t('guide.team.db.passwordApp')}</Fact>
          </dl>
        ) : (
          <p className="mt-3 text-sm">{t('guide.team.db.appMissing')}</p>
        )}
      </section>

      <section aria-labelledby="judul-db-koneksi" className="space-y-3">
        <h4 id="judul-db-koneksi" className="font-semibold">
          {t('guide.team.db.connections')}
        </h4>
        {connections.length === 0 && (
          <p className="text-sm text-ink-muted">{t('guide.team.db.connectionsEmpty')}</p>
        )}
        {connections.map((connection) => {
          const state = !connection.is_active ? 'OFF' : (connection.last_check_status ?? 'NEW')
          const { tone, icon } = STATE[state]
          return (
            <article
              key={connection.id}
              aria-labelledby={`koneksi-${connection.id}`}
              className={card}
            >
              <div className="flex flex-wrap items-center gap-2">
                <h5 id={`koneksi-${connection.id}`} className="font-semibold break-words">
                  {connection.name}
                </h5>
                <Badge tone={tone} icon={icon} label={t(`admin.connections.state.${state}`)} />
              </div>
              <dl className={grid}>
                <Fact label={t('guide.team.db.engine')}>
                  {t(`guide.team.db.kind.${connection.connection_kind}`)}
                </Fact>
                {connection.config && (
                  <>
                    <Fact label={t('guide.team.db.host')}>
                      <span className="break-all">{connection.config.host}</span>
                    </Fact>
                    <Fact label={t('guide.team.db.port')}>{connection.config.port}</Fact>
                    <Fact label={t('guide.team.db.database')}>
                      <span className="break-all">{connection.config.database}</span>
                    </Fact>
                    <Fact label={t('guide.team.db.user')}>
                      <span className="break-all">{connection.config.user}</span>
                    </Fact>
                  </>
                )}
                <Fact label={t('guide.team.db.password')}>
                  {passwordText(say, connection, locale)}
                </Fact>
                <Fact label={t('guide.team.db.checked')}>
                  {connection.last_checked_at ? (
                    <time dateTime={connection.last_checked_at}>
                      {formatDateTime(connection.last_checked_at, locale)}
                    </time>
                  ) : (
                    t('guide.team.db.never')
                  )}
                </Fact>
              </dl>
              <div className="mt-3">
                <p className="text-xs text-ink-muted">{t('guide.team.db.datasets')}</p>
                <DatasetLines
                  datasets={connection.datasets}
                  empty={t('guide.team.db.noDatasets')}
                />
              </div>
            </article>
          )
        })}
      </section>

      {files.length > 0 && (
        <section aria-labelledby="judul-db-berkas" className={card}>
          <h4 id="judul-db-berkas" className="font-semibold">
            {t('guide.team.db.files')}
          </h4>
          <p className="mt-1 mb-2 text-sm text-ink-muted">{t('guide.team.db.filesNote')}</p>
          <DatasetLines datasets={files} empty="" />
        </section>
      )}
    </div>
  )
}
