import {
  connectionCreateSchema,
  connectionUpdateSchema,
  type ConnectionDto,
  type MariadbConfig,
} from '@dashboard/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Eye, EyeOff, KeyRound, Pencil, PlugZap, RotateCcw, Trash2 } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useWorkspaces } from '../../hooks/queries'
import { useLocale } from '../../i18n/use-locale'
import { apiErrorText, apiFieldErrors, serverText } from '../../lib/api-errors'
import { formatDateTime } from '../../lib/format'
import { useDataSource } from '../../services/use-data-source'
import { Button } from '../ui/Button'
import { CheckboxField, FormAlert, SelectField, TextField } from '../ui/Form'
import { useToast } from '../ui/toast-context'
import { PanelDialog } from './PanelDialog'
import { refreshConnections } from './refresh'

const FIELDS = ['name', 'host', 'port', 'database', 'user', 'password', 'timeout_seconds'] as const
type Field = (typeof FIELDS)[number]
const isField = (value: string): value is Field => (FIELDS as readonly string[]).includes(value)

/**
 * Where the password comes from while the form is open: typed here, typed before and kept
 * encrypted on the server, about to be removed, or the older way, a setting on the server.
 */
type PasswordMode = 'type' | 'stored' | 'remove' | 'server'

function firstMode(connection: ConnectionDto | null): PasswordMode {
  if (connection?.has_password) return 'stored'
  if (connection?.secret_name && connection.secret_ready) return 'server'
  return 'type'
}

/** The settings a stored password belongs to; the server asks for it again when they change. */
const bindingOf = (draft: { host: string; port: string; database: string; user: string }) =>
  JSON.stringify([
    draft.host.trim().toLowerCase(),
    Number(draft.port),
    draft.database.trim(),
    draft.user.trim(),
  ])

/**
 * A source database, filled in the way Tableau asks for one: server, port, database, username
 * and password. The password is stored encrypted on the server and never comes back here.
 * Saving also tries the connection, so a mistake shows while the form is still in mind.
 */
export function ConnectionDialog({
  connection,
  onClose,
}: {
  connection: ConnectionDto | null
  onClose: () => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const ds = useDataSource()
  const toast = useToast()
  const queryClient = useQueryClient()
  const spaces = useWorkspaces()
  const config = connection?.config
  const [draft, setDraft] = useState({
    name: connection?.name ?? '',
    space: connection?.workspace_id ?? '',
    host: config?.host ?? '',
    port: String(config?.port ?? 3306),
    database: config?.database ?? '',
    user: config?.user ?? '',
    tls: config?.tls ?? false,
    allowSql: config?.allow_sql ?? false,
    timeout: String(config?.timeout_seconds ?? 60),
  })
  const [first] = useState(draft)
  const [initial] = useState(() => firstMode(connection))
  const [mode, setMode] = useState(initial)
  const [password, setPassword] = useState('')
  const [shown, setShown] = useState(false)
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({})
  const set = (part: Partial<typeof draft>) => setDraft((before) => ({ ...before, ...part }))

  // A stored password only opens the server and account it was typed for.
  const retype = mode === 'stored' && bindingOf(draft) !== bindingOf(first)
  const typing = mode === 'type' || retype
  const dirty = JSON.stringify(draft) !== JSON.stringify(first) || mode !== initial || !!password

  const settings: MariadbConfig = {
    host: draft.host.trim(),
    port: Number(draft.port),
    database: draft.database.trim(),
    user: draft.user.trim(),
    tls: draft.tls,
    allow_sql: draft.allowSql,
    timeout_seconds: Number(draft.timeout),
  }
  const base = { name: draft.name.trim(), workspace_id: draft.space || null, config: settings }
  // Empty keeps the stored password, so it is only sent when one was typed.
  const changes = {
    ...base,
    ...(typing && password ? { password } : {}),
    ...(mode === 'remove' ? { clear_password: true } : {}),
  }

  const save = useMutation({
    mutationFn: async () => {
      const saved = connection
        ? await ds.updateConnection(connection.id, changes)
        : await ds.createConnection({ ...base, password })
      // Saved is saved, also when the first try does not get through.
      return saved.is_active ? ds.checkConnection(saved.id).catch(() => saved) : saved
    },
    onSuccess: (saved) => {
      if (saved.last_check_status === 'FAILED') {
        toast.show(
          t('admin.connections.savedFailed', {
            name: saved.name,
            reason: serverText(t, saved.last_check_message) ?? t('admin.connections.unknownReason'),
          }),
          'error',
        )
      } else {
        toast.show(
          t(
            saved.last_check_status === 'OK'
              ? 'admin.connections.savedOk'
              : 'admin.connections.saved',
            { name: saved.name },
          ),
        )
      }
      onClose()
    },
    onError: (error) => {
      const found: typeof errors = {}
      for (const [path, message] of Object.entries(apiFieldErrors(error))) {
        const field = path.split('.').at(-1) ?? ''
        if (isField(field)) found[field] = serverText(t, message) ?? t('form.invalid')
      }
      setErrors(found)
    },
    onSettled: () => refreshConnections(queryClient),
  })

  const submit = () => {
    const parsed = connection
      ? connectionUpdateSchema.safeParse(changes)
      : connectionCreateSchema.safeParse({ ...base, password })
    const typed: Record<Field, string> = {
      name: draft.name.trim(),
      host: draft.host.trim(),
      port: draft.port.trim(),
      database: draft.database.trim(),
      user: draft.user.trim(),
      // Spaces belong to a password.
      password,
      timeout_seconds: draft.timeout.trim(),
    }
    const found: typeof errors = {}
    for (const issue of parsed.error?.issues ?? []) {
      const field = String(issue.path.at(-1) ?? '')
      if (!isField(field) || found[field]) continue
      found[field] = typed[field] ? t(`admin.connections.invalid.${field}`) : t('form.required')
    }
    // An open password field is filled; a stored one is kept by not opening it.
    if (typing && !password && !found.password) found.password = t('form.required')
    setErrors(found)
    if (parsed.success && Object.keys(found).length === 0) save.mutate()
  }

  const open = (spaces.data ?? []).filter(
    (space) => !space.is_archived || space.id === connection?.workspace_id,
  )
  const label = t('admin.connections.password')
  const backTo = (to: PasswordMode) => {
    setMode(to)
    setPassword('')
    setErrors(({ password: _gone, ...rest }) => rest)
  }

  const passwordPart = typing ? (
    <div className="animate-fade-in">
      <div className="relative">
        <TextField
          label={label}
          type={shown ? 'text' : 'password'}
          name="connection-password"
          autoComplete="new-password"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          maxLength={200}
          hint={retype ? t('admin.connections.passwordAgain') : t('admin.connections.passwordHint')}
          value={password}
          onChange={(event) => {
            setPassword(event.target.value)
            // Typed is typed: putting the address back keeps what was typed.
            if (mode === 'stored') setMode('type')
          }}
          error={errors.password}
          className="[&_input]:pr-12"
        />
        <button
          type="button"
          onClick={() => setShown((before) => !before)}
          aria-pressed={shown}
          className="absolute top-6 right-0 inline-flex size-11 items-center justify-center rounded-lg text-ink-muted hover:text-brand-700"
        >
          {shown ? (
            <EyeOff aria-hidden="true" className="size-4.5" />
          ) : (
            <Eye aria-hidden="true" className="size-4.5" />
          )}
          <span className="sr-only">{t('signIn.showPassword')}</span>
        </button>
      </div>
      {mode === 'type' && initial !== 'type' && (
        <Button
          variant="ghost"
          icon={RotateCcw}
          className="mt-2 -ml-2"
          onClick={() => backTo(initial)}
        >
          {initial === 'stored'
            ? t('admin.connections.keepStored')
            : t('admin.connections.keepServer')}
        </Button>
      )}
    </div>
  ) : mode === 'stored' ? (
    <PasswordBox
      label={label}
      title={t('admin.connections.passwordStored')}
      note={
        connection?.password_set_at
          ? t('admin.connections.passwordStoredAt', {
              time: formatDateTime(connection.password_set_at, locale),
            })
          : null
      }
      hint={t('admin.connections.passwordStoredHint')}
    >
      {/* Short on the screen; the full name says what is changed or removed. */}
      <Button
        variant="secondary"
        icon={Pencil}
        aria-label={t('admin.connections.replacePasswordFull')}
        onClick={() => backTo('type')}
      >
        {t('admin.connections.replacePassword')}
      </Button>
      <Button
        variant="secondary"
        icon={Trash2}
        aria-label={t('admin.connections.removePasswordFull')}
        onClick={() => backTo('remove')}
      >
        {t('admin.connections.removePassword')}
      </Button>
    </PasswordBox>
  ) : mode === 'remove' ? (
    <PasswordBox label={label} title={t('admin.connections.passwordRemovedNote')} tone="warning">
      <Button variant="secondary" icon={RotateCcw} onClick={() => backTo('stored')}>
        {t('admin.connections.keepStored')}
      </Button>
    </PasswordBox>
  ) : (
    <PasswordBox
      label={label}
      title={t('admin.connections.passwordFromServer')}
      note={t('admin.connections.passwordFromServerNote', { name: connection?.secret_name ?? '' })}
    >
      <Button variant="secondary" icon={Pencil} onClick={() => backTo('type')}>
        {t('admin.connections.typePassword')}
      </Button>
    </PasswordBox>
  )

  return (
    <PanelDialog
      title={
        connection
          ? t('admin.connections.editTitle', { name: connection.name })
          : t('admin.connections.create')
      }
      subtitle={t('admin.connections.formIntro')}
      busy={save.isPending}
      dirty={dirty}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={save.isPending}>
            {t('actions.cancel')}
          </Button>
          <Button type="submit" icon={PlugZap} loading={save.isPending}>
            {save.isPending ? t('admin.connections.checking') : t('admin.connections.saveAndCheck')}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={t('admin.connections.name')}
          hint={t('admin.connections.nameHint')}
          required
          maxLength={150}
          value={draft.name}
          onChange={(event) => set({ name: event.target.value })}
          error={errors.name}
        />
        <SelectField
          label={t('admin.connections.space')}
          hint={t('admin.connections.spaceHint')}
          required
          value={draft.space}
          onChange={(event) => set({ space: event.target.value })}
          options={[
            { value: '', label: t('nav.allSpaces') },
            ...open.map((space) => ({ value: space.id, label: space.name })),
          ]}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_8rem]">
        <TextField
          label={t('admin.connections.host')}
          required
          maxLength={253}
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          placeholder="db.contoh.id"
          value={draft.host}
          onChange={(event) => set({ host: event.target.value })}
          error={errors.host}
        />
        <TextField
          label={t('admin.connections.port')}
          type="number"
          inputMode="numeric"
          min={1}
          max={65535}
          required
          value={draft.port}
          onChange={(event) => set({ port: event.target.value })}
          error={errors.port}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={t('admin.connections.database')}
          required
          maxLength={64}
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          value={draft.database}
          onChange={(event) => set({ database: event.target.value })}
          error={errors.database}
        />
        <TextField
          label={t('admin.connections.user')}
          hint={t('admin.connections.userHint')}
          required
          maxLength={80}
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          value={draft.user}
          onChange={(event) => set({ user: event.target.value })}
          error={errors.user}
        />
      </div>
      {passwordPart}
      <CheckboxField
        label={t('admin.connections.tls')}
        hint={t('admin.connections.tlsHint')}
        checked={draft.tls}
        onChange={(event) => set({ tls: event.target.checked })}
      />
      <div className="space-y-4 rounded-xl border border-line p-4">
        <CheckboxField
          label={t('admin.connections.allowSql')}
          hint={t('admin.connections.allowSqlHint')}
          checked={draft.allowSql}
          onChange={(event) => set({ allowSql: event.target.checked })}
        />
        <TextField
          label={t('admin.connections.timeout')}
          type="number"
          inputMode="numeric"
          min={5}
          max={600}
          required
          hint={t('admin.connections.timeoutHint')}
          className="sm:max-w-64"
          value={draft.timeout}
          onChange={(event) => set({ timeout: event.target.value })}
          error={errors.timeout_seconds}
        />
      </div>
      <FormAlert
        message={
          save.isError && Object.keys(errors).length === 0 ? apiErrorText(t, save.error) : null
        }
      />
    </PanelDialog>
  )
}

/** In the place of the password field: what is there now, and what can be done with it. */
function PasswordBox({
  label,
  title,
  note,
  hint,
  tone = 'neutral',
  children,
}: {
  label: string
  title: string
  note?: string | null
  hint?: string
  tone?: 'neutral' | 'warning'
  children: ReactNode
}) {
  const id = useId()
  return (
    <div role="group" aria-labelledby={id} className="animate-fade-in">
      <p id={id} className="mb-1 block text-sm font-medium">
        {label}
      </p>
      <div
        className={`flex flex-wrap items-center gap-3 rounded-lg border px-3 py-2 ${
          tone === 'warning' ? 'border-warning/40 bg-warning-soft' : 'border-line-strong bg-surface'
        }`}
      >
        <KeyRound
          aria-hidden="true"
          className={`size-4.5 shrink-0 ${tone === 'warning' ? 'text-warning' : 'text-brand-700'}`}
        />
        <div className="min-w-0 flex-1 basis-48">
          <p className={`text-sm ${tone === 'warning' ? 'text-warning' : 'font-medium'}`}>
            {title}
          </p>
          {note && <p className="text-xs break-words text-ink-muted">{note}</p>}
        </div>
        <div className="flex flex-wrap gap-2">{children}</div>
      </div>
      {hint && <p className="mt-1 text-xs text-ink-muted">{hint}</p>}
    </div>
  )
}
