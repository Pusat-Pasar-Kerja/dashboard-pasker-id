import { connectionCreateSchema, type ConnectionDto, type MariadbConfig } from '@dashboard/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { PlugZap } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useWorkspaces } from '../../hooks/queries'
import { apiErrorText, apiFieldErrors, serverText } from '../../lib/api-errors'
import { useDataSource } from '../../services/use-data-source'
import { Button } from '../ui/Button'
import { CheckboxField, FormAlert, SelectField, TextField } from '../ui/Form'
import { useToast } from '../ui/toast-context'
import { PanelDialog } from './PanelDialog'
import { refreshConnections } from './refresh'

const PREFIX = 'SOURCE_'
const FIELDS = [
  'name',
  'host',
  'port',
  'database',
  'user',
  'secret_name',
  'timeout_seconds',
] as const
type Field = (typeof FIELDS)[number]
const isField = (value: string): value is Field => (FIELDS as readonly string[]).includes(value)

/**
 * A source database: where it is and under which name the server keeps its password. The
 * password itself has no field here on purpose; it never passes through a browser.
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
    secret: connection?.secret_name ?? PREFIX,
    tls: config?.tls ?? false,
    allowSql: config?.allow_sql ?? false,
    timeout: String(config?.timeout_seconds ?? 60),
  })
  const [first] = useState(draft)
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({})
  const set = (part: Partial<typeof draft>) => setDraft((before) => ({ ...before, ...part }))
  const dirty = JSON.stringify(draft) !== JSON.stringify(first)

  const settings: MariadbConfig = {
    host: draft.host.trim(),
    port: Number(draft.port),
    database: draft.database.trim(),
    user: draft.user.trim(),
    tls: draft.tls,
    allow_sql: draft.allowSql,
    timeout_seconds: Number(draft.timeout),
  }
  const input = {
    name: draft.name.trim(),
    workspace_id: draft.space || null,
    config: settings,
    secret_name: draft.secret.trim().toUpperCase(),
  }

  const save = useMutation({
    mutationFn: async () => {
      const saved = connection
        ? await ds.updateConnection(connection.id, input)
        : await ds.createConnection(input)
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
    const parsed = connectionCreateSchema.safeParse(input)
    const found: typeof errors = {}
    for (const issue of parsed.error?.issues ?? []) {
      const field = String(issue.path.at(-1) ?? '')
      if (!isField(field) || found[field]) continue
      const typed = {
        name: draft.name,
        host: draft.host,
        port: draft.port,
        database: draft.database,
        user: draft.user,
        secret_name: draft.secret === PREFIX ? '' : draft.secret,
        timeout_seconds: draft.timeout,
      }[field]
      found[field] = typed.trim() ? t(`admin.connections.invalid.${field}`) : t('form.required')
    }
    setErrors(found)
    if (parsed.success) save.mutate()
  }

  const open = (spaces.data ?? []).filter(
    (space) => !space.is_archived || space.id === connection?.workspace_id,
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
      <TextField
        label={t('admin.connections.secret')}
        hint={t('admin.connections.secretHint')}
        required
        maxLength={57}
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck={false}
        value={draft.secret}
        onChange={(event) => set({ secret: event.target.value.toUpperCase() })}
        error={errors.secret_name}
      />
      <div className="space-y-4 rounded-xl border border-line p-4">
        <CheckboxField
          label={t('admin.connections.allowSql')}
          hint={t('admin.connections.allowSqlHint')}
          checked={draft.allowSql}
          onChange={(event) => set({ allowSql: event.target.checked })}
        />
        <CheckboxField
          label={t('admin.connections.tls')}
          hint={t('admin.connections.tlsHint')}
          checked={draft.tls}
          onChange={(event) => set({ tls: event.target.checked })}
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
