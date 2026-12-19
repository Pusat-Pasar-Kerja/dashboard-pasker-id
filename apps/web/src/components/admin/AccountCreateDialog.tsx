import {
  adminUserCreateSchema,
  LOCALES,
  WORKSPACE_ROLES,
  type AdminUserDto,
  type Locale,
  type WorkspaceRole,
} from '@dashboard/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CircleCheck, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CopyField } from '../../board/BoardShareDialog'
import { useWorkspaces } from '../../hooks/queries'
import { useLocale } from '../../i18n/use-locale'
import { apiErrorText, apiFieldErrors, serverText } from '../../lib/api-errors'
import type { SystemRoleChoice } from '../../services/data-source'
import { useDataSource } from '../../services/use-data-source'
import { Button } from '../ui/Button'
import { FormAlert, SelectField, TextField } from '../ui/Form'
import { PanelDialog } from './PanelDialog'
import { RadioCards } from './RadioCards'

interface Created {
  user: AdminUserDto
  temporary_password: string | null
}

/** The password the server made up, shown this once. */
function CreatedAccount({ created, onClose }: { created: Created; onClose: () => void }) {
  const { t } = useTranslation()
  const { email } = created.user
  return (
    <PanelDialog
      title={created.user.display_name}
      subtitle={email}
      focusField={false}
      // Closing by a slip would lose the password for good.
      dirty
      onClose={onClose}
      onSubmit={onClose}
      footer={<Button type="submit">{t('actions.done')}</Button>}
    >
      <p
        role="status"
        className="flex items-start gap-2 rounded-xl bg-success-soft p-3 text-sm font-semibold text-success"
      >
        <CircleCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <span className="min-w-0 break-words">{t('pages.adminUsers.created', { email })}</span>
      </p>
      {created.temporary_password && (
        <CopyField
          label={t('pages.adminUsers.tempPasswordTitle', { email })}
          value={created.temporary_password}
          hint={t('pages.adminUsers.tempPasswordBody')}
        />
      )}
    </PanelDialog>
  )
}

/**
 * A new account, with its first workspace right away. Only the Admin Utama chooses a role for
 * the whole website; everyone else is made an ordinary user.
 */
export function AccountCreateDialog({
  canGrant,
  onClose,
}: {
  canGrant: boolean
  onClose: () => void
}) {
  const { t } = useTranslation()
  const ds = useDataSource()
  const queryClient = useQueryClient()
  const screenLocale = useLocale()
  const spaces = useWorkspaces()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [locale, setLocale] = useState<Locale>(screenLocale)
  const [role, setRole] = useState<SystemRoleChoice>('NONE')
  const [space, setSpace] = useState('')
  const [spaceRole, setSpaceRole] = useState<WorkspaceRole>('EDITOR')
  const [errors, setErrors] = useState<{ name?: string; email?: string }>({})
  const [created, setCreated] = useState<Created | null>(null)

  const input = {
    display_name: name.trim(),
    email: email.trim(),
    preferred_locale: locale,
    system_role: role,
    // Administrators may work in every workspace already.
    workspace_id: role === 'NONE' && space ? space : null,
    workspace_role: spaceRole,
  }
  const create = useMutation({
    mutationFn: () => ds.createUser(input),
    onSuccess: (result) => {
      setCreated(result)
      for (const key of ['admin-users', 'members', 'workspaces', 'workspace']) {
        void queryClient.invalidateQueries({ queryKey: [key] })
      }
    },
    onError: (error) => {
      const fields = apiFieldErrors(error)
      if (fields.email) setErrors({ email: serverText(t, fields.email) ?? t('form.invalid') })
    },
  })

  if (created) return <CreatedAccount created={created} onClose={onClose} />

  const submit = () => {
    const bad = new Set(
      adminUserCreateSchema.safeParse(input).error?.issues.map((issue) => issue.path[0]),
    )
    const found = {
      name: bad.has('display_name') ? t('form.required') : undefined,
      email: bad.has('email')
        ? email.trim()
          ? t('recovery.request.invalidEmail')
          : t('form.required')
        : undefined,
    }
    setErrors(found)
    if (!found.name && !found.email) create.mutate()
  }
  const choices: SystemRoleChoice[] = ['NONE', 'ADMIN', 'SUPER_ADMIN']
  const open = (spaces.data ?? []).filter((item) => !item.is_archived)

  return (
    <PanelDialog
      title={t('pages.adminUsers.create')}
      subtitle={t('admin.accounts.createIntro')}
      busy={create.isPending}
      dirty={Boolean(name || email)}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={create.isPending}>
            {t('actions.cancel')}
          </Button>
          <Button type="submit" icon={UserPlus} loading={create.isPending}>
            {t('pages.adminUsers.create')}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={t('fields.displayName')}
          required
          maxLength={200}
          autoComplete="off"
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={errors.name}
        />
        <TextField
          label={t('fields.email')}
          type="email"
          inputMode="email"
          autoCapitalize="none"
          autoComplete="off"
          required
          maxLength={254}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={errors.email}
        />
        <SelectField
          label={t('fields.language')}
          required
          value={locale}
          onChange={(event) => setLocale(event.target.value as Locale)}
          options={LOCALES.map((code) => ({ value: code, label: t(`language.${code}`) }))}
        />
      </div>
      {canGrant && (
        <RadioCards
          legend={t('pages.adminUsers.roleLegend')}
          value={role}
          onChange={setRole}
          options={choices.map((choice) => ({
            value: choice,
            label: t(`codes.systemRole.${choice}`),
            hint: t(`codes.systemRoleHelp.${choice}`),
          }))}
        />
      )}
      {role === 'NONE' && (
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label={t('pages.adminUsers.firstSpace')}
            value={space}
            onChange={(event) => setSpace(event.target.value)}
            options={[
              { value: '', label: t('pages.adminUsers.noSpace') },
              ...open.map((item) => ({ value: item.id, label: item.name })),
            ]}
          />
          {space && (
            <SelectField
              label={t('fields.role')}
              required
              value={spaceRole}
              onChange={(event) => setSpaceRole(event.target.value as WorkspaceRole)}
              options={WORKSPACE_ROLES.map((code) => ({
                value: code,
                label: t(`codes.role.${code}`),
              }))}
              hint={t(`codes.roleHelp.${spaceRole}`)}
            />
          )}
        </div>
      )}
      <FormAlert message={create.isError && !errors.email ? apiErrorText(t, create.error) : null} />
    </PanelDialog>
  )
}
