import { LOCALES, passwordSchema, type CurrentUser, type Locale } from '@dashboard/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ChevronRight,
  FolderKanban,
  KeyRound,
  LogOut,
  Monitor,
  Save,
  Smartphone,
} from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { ConfirmDialog } from '../components/ui/Dialog'
import { FormAlert, SelectField, TextField } from '../components/ui/Form'
import { PageHeader } from '../components/ui/PageHeader'
import { Section } from '../components/ui/Section'
import { TwoFactorSection } from '../components/two-factor/TwoFactorSection'
import { ErrorState, LoadingState } from '../components/ui/States'
import { useToast } from '../components/ui/toast-context'
import { useCurrentUser } from '../hooks/queries'
import { useHashScroll } from '../hooks/use-hash-scroll'
import { storeLocale } from '../i18n'
import { useLocale } from '../i18n/use-locale'
import { apiErrorText, apiFieldErrors, serverText } from '../lib/api-errors'
import { formatDateTime, formatShortDateTime } from '../lib/format'
import { spacePath } from '../lib/home'
import { describeUserAgent } from '../lib/user-agent'
import { useDataSource } from '../services/use-data-source'

function AccountForm({ user }: { user: CurrentUser }) {
  const { t, i18n } = useTranslation()
  const ds = useDataSource()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [name, setName] = useState(user.display_name)
  const [locale, setLocale] = useState<Locale>(user.preferred_locale)

  const changes = {
    ...(name.trim() !== user.display_name && { display_name: name.trim() }),
    ...(locale !== user.preferred_locale && { preferred_locale: locale }),
  }
  const dirty = Object.keys(changes).length > 0

  const save = useMutation({
    mutationFn: () => ds.updateProfile(changes),
    onSuccess: async (saved) => {
      queryClient.setQueryData(['me'], saved)
      await i18n.changeLanguage(saved.preferred_locale)
      storeLocale(saved.preferred_locale)
      toast.show(t('pages.profile.saved'))
    },
  })

  return (
    <form
      onSubmit={(event: FormEvent) => {
        event.preventDefault()
        if (name.trim() && dirty) save.mutate()
      }}
      noValidate
      className="space-y-5"
    >
      <TextField
        label={t('fields.displayName')}
        required
        maxLength={200}
        autoComplete="name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        error={name.trim() ? undefined : t('form.required')}
      />
      <SelectField
        label={t('fields.language')}
        required
        value={locale}
        onChange={(e) => setLocale(e.target.value as Locale)}
        options={LOCALES.map((l) => ({ value: l, label: t(`language.${l}`) }))}
      />
      <FormAlert message={save.isError ? apiErrorText(t, save.error) : null} />
      <Button type="submit" icon={Save} loading={save.isPending} disabled={!dirty}>
        {t('actions.save')}
      </Button>
    </form>
  )
}

function PasswordForm() {
  const { t } = useTranslation()
  const ds = useDataSource()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<{ current?: string; next?: string; confirm?: string }>({})

  const change = useMutation({
    mutationFn: () => ds.changePassword(current, next),
    onSuccess: async () => {
      setCurrent('')
      setNext('')
      setConfirm('')
      toast.show(t('pages.profile.passwordChanged'))
      await queryClient.invalidateQueries({ queryKey: ['my-sessions'] })
    },
    onError: (error) => {
      const fields = apiFieldErrors(error)
      const text = (message: string | undefined) =>
        message === undefined ? undefined : (serverText(t, message) ?? t('form.invalid'))
      setErrors({ current: text(fields.current_password), next: text(fields.new_password) })
    },
  })

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    const found = {
      current: current ? undefined : t('form.required'),
      next: passwordSchema.safeParse(next).success ? undefined : t('form.tooShort', { min: 8 }),
      confirm: confirm === next ? undefined : t('pages.profile.mismatch'),
    }
    setErrors(found)
    if (!found.current && !found.next && !found.confirm) change.mutate()
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      <TextField
        label={t('pages.profile.currentPassword')}
        type="password"
        autoComplete="current-password"
        required
        value={current}
        onChange={(e) => setCurrent(e.target.value)}
        error={errors.current}
      />
      <TextField
        label={t('pages.profile.newPassword')}
        type="password"
        autoComplete="new-password"
        required
        value={next}
        onChange={(e) => setNext(e.target.value)}
        hint={t('pages.profile.passwordHint')}
        error={errors.next}
      />
      <TextField
        label={t('pages.profile.confirmPassword')}
        type="password"
        autoComplete="new-password"
        required
        value={confirm}
        onChange={(e) => setConfirm(e.target.value)}
        error={errors.confirm}
      />
      <FormAlert
        message={
          change.isError && !errors.current && !errors.next ? apiErrorText(t, change.error) : null
        }
      />
      <Button type="submit" icon={KeyRound} loading={change.isPending}>
        {t('pages.profile.passwordTitle')}
      </Button>
    </form>
  )
}

/** Where this person works and as what, each a link to the workspace. */
function SpacesSection({ user }: { user: CurrentUser }) {
  const { t } = useTranslation()
  return (
    <Section title={t('pages.profile.spaces')} className="h-full">
      {user.workspaces.length === 0 ? (
        <p className="text-sm text-ink-muted">{t('pages.profile.noSpaces')}</p>
      ) : (
        <ul className="divide-y divide-line">
          {user.workspaces.map((space) => (
            <li key={space.id}>
              <Link
                to={spacePath(space.workspace_code)}
                className="flex min-h-14 items-center gap-3 rounded-lg py-2 hover:bg-brand-50"
              >
                <FolderKanban aria-hidden="true" className="size-5 shrink-0 text-brand-700" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold break-words">{space.name}</span>
                  <span className="block text-xs text-ink-muted">
                    {t(`codes.role.${space.role_code}`)}
                  </span>
                </span>
                <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-ink-muted" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Section>
  )
}

/** The devices that are signed in, with one button that signs all the others out. */
function DevicesSection() {
  const { t } = useTranslation()
  const locale = useLocale()
  const ds = useDataSource()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [confirm, setConfirm] = useState(false)
  const devices = useQuery({ queryKey: ['my-sessions'], queryFn: () => ds.listMySessions() })
  const revoke = useMutation({
    mutationFn: () => ds.revokeOtherSessions(),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['my-sessions'] })
      toast.show(t('pages.profile.devices.revoked'))
    },
    onError: (error) => toast.show(apiErrorText(t, error), 'error'),
    onSettled: () => setConfirm(false),
  })
  const others = (devices.data ?? []).filter((d) => !d.current).length

  return (
    <Section title={t('pages.profile.devices.title')} className="h-full">
      <p className="mb-3 text-sm text-ink-muted">{t('pages.profile.devices.subtitle')}</p>
      {devices.isPending && <LoadingState rows={2} />}
      {devices.isError && (
        <ErrorState error={devices.error} onRetry={() => void devices.refetch()} />
      )}
      {devices.isSuccess && (
        <ul className="divide-y divide-line">
          {devices.data.map((device) => {
            const label = describeUserAgent(device.user_agent)
            const Icon = label.mobile ? Smartphone : Monitor
            const name =
              [label.browser, label.os].filter(Boolean).join(' · ') ||
              t('pages.profile.devices.unknown')
            return (
              <li key={device.key} className="flex items-start gap-3 py-3 text-sm">
                <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-ink-muted" />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium">
                    {name}
                    {device.current && (
                      <Badge tone="success" label={t('pages.profile.devices.current')} />
                    )}
                  </p>
                  <p
                    className="text-xs text-ink-muted"
                    title={formatDateTime(device.last_seen_at, locale)}
                  >
                    {t('pages.profile.devices.lastSeen', {
                      date: formatShortDateTime(device.last_seen_at, locale),
                    })}
                    {' · '}
                    {device.remembered
                      ? t('pages.profile.devices.rememberedUntil', {
                          date: formatShortDateTime(device.expires_at, locale),
                        })
                      : t('pages.profile.devices.notRemembered')}
                    {device.ip_address && (
                      <>
                        {' · '}
                        <span className="break-words">
                          {t('pages.profile.devices.address', { address: device.ip_address })}
                        </span>
                      </>
                    )}
                  </p>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {others > 0 && (
        <div className="mt-4">
          <Button variant="secondary" icon={LogOut} onClick={() => setConfirm(true)}>
            {t('pages.profile.devices.revokeOthers')}
          </Button>
        </div>
      )}
      <ConfirmDialog
        open={confirm}
        title={t('pages.profile.devices.revokeTitle')}
        body={t('pages.profile.devices.revokeBody', { count: others })}
        confirmLabel={t('pages.profile.devices.revokeOthers')}
        busy={revoke.isPending}
        onConfirm={() => revoke.mutate()}
        onCancel={() => setConfirm(false)}
      />
    </Section>
  )
}

export function ProfilePage() {
  const { t } = useTranslation()
  const me = useCurrentUser()
  // The reminder for two-step verification opens this page at its section.
  useHashScroll()
  if (!me.data) return <LoadingState rows={4} />
  return (
    <>
      <PageHeader
        title={t('pages.profile.title')}
        subtitle={me.data.email}
        // The account opens on this page: its name needs no link back to it.
        crumbs={[{ label: t('nav.account') }, { label: t('pages.profile.title') }]}
        badges={
          me.data.system_role ? (
            <Badge tone="brand" label={t(`codes.systemRole.${me.data.system_role}`)} />
          ) : undefined
        }
      />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Section title={t('pages.profile.account')} className="h-full">
          <AccountForm key={me.data.id} user={me.data} />
        </Section>
        <Section title={t('pages.profile.passwordTitle')} className="h-full">
          <PasswordForm />
        </Section>
        <TwoFactorSection user={me.data} />
        <SpacesSection user={me.data} />
        <DevicesSection />
      </div>
    </>
  )
}
