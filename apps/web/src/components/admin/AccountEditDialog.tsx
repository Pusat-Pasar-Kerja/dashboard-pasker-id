import { emailSchema, type AdminUserDto } from '@dashboard/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Save } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { apiErrorText, apiFieldErrors, serverText } from '../../lib/api-errors'
import type { SystemRoleChoice } from '../../services/data-source'
import { useDataSource } from '../../services/use-data-source'
import { Button } from '../ui/Button'
import { FormAlert, TextField } from '../ui/Form'
import { useToast } from '../ui/toast-context'
import { PanelDialog } from './PanelDialog'
import { RadioCards } from './RadioCards'

const ROLES: SystemRoleChoice[] = ['NONE', 'ADMIN', 'SUPER_ADMIN']

/** Name, e-mail and (for the Admin Utama) the role of one account; only changes are sent. */
export function AccountEditDialog({
  account,
  canGrant,
  onClose,
}: {
  account: AdminUserDto
  /** May this person change the role of this account? */
  canGrant: boolean
  onClose: () => void
}) {
  const { t } = useTranslation()
  const ds = useDataSource()
  const toast = useToast()
  const queryClient = useQueryClient()
  const before: SystemRoleChoice = account.system_role ?? 'NONE'
  const [name, setName] = useState(account.display_name)
  const [email, setEmail] = useState(account.email)
  const [role, setRole] = useState(before)
  const [errors, setErrors] = useState<{ name?: string; email?: string }>({})

  const changes = {
    ...(name.trim() !== account.display_name && { display_name: name.trim() }),
    ...(email.trim().toLowerCase() !== account.email.toLowerCase() && { email: email.trim() }),
    ...(role !== before && { system_role: role }),
  }
  const dirty = Object.keys(changes).length > 0

  const save = useMutation({
    mutationFn: () => ds.updateUser(account.id, changes),
    onSuccess: (saved) => {
      // The own name and e-mail stand in the menu too.
      for (const key of ['admin-users', 'members', 'me', 'reset-links', 'recovery-requests']) {
        void queryClient.invalidateQueries({ queryKey: [key] })
      }
      toast.show(t('removal.account.saved', { name: saved.display_name }))
      onClose()
    },
    onError: (error) => {
      const fields = apiFieldErrors(error)
      if (fields.email) setErrors({ email: serverText(t, fields.email) ?? t('form.invalid') })
    },
  })

  const submit = () => {
    const found = {
      name: name.trim() ? undefined : t('form.required'),
      email: emailSchema.safeParse(email).success
        ? undefined
        : email.trim()
          ? t('recovery.request.invalidEmail')
          : t('form.required'),
    }
    setErrors(found)
    if (!found.name && !found.email && dirty) save.mutate()
  }

  return (
    <PanelDialog
      title={t('removal.account.editTitle', { name: account.display_name })}
      busy={save.isPending}
      dirty={dirty}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={save.isPending}>
            {t('actions.cancel')}
          </Button>
          <Button type="submit" icon={Save} loading={save.isPending} disabled={!dirty}>
            {t('actions.save')}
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
          disabled={account.is_permanent}
          hint={account.is_permanent ? t('removal.account.permanentEmail') : undefined}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={errors.email}
        />
      </div>
      {canGrant && (
        <RadioCards
          legend={t('pages.adminUsers.roleLegend')}
          value={role}
          onChange={setRole}
          options={ROLES.map((choice) => ({
            value: choice,
            label: t(`codes.systemRole.${choice}`),
            hint: t(`codes.systemRoleHelp.${choice}`),
          }))}
        />
      )}
      {role !== before && (
        <p
          role="status"
          className="animate-fade-in rounded-xl bg-warning-soft p-3 text-sm text-warning"
        >
          {t('admin.accounts.roleWillChange', {
            name: account.display_name,
            from: t(`codes.systemRole.${before}`),
            to: t(`codes.systemRole.${role}`),
          })}
        </p>
      )}
      <FormAlert message={save.isError && !errors.email ? apiErrorText(t, save.error) : null} />
    </PanelDialog>
  )
}
