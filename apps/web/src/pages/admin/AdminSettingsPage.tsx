import {
  LOCALES,
  siteSettingsUpdateSchema,
  type SiteSettingKey,
  type SiteSettingsDto,
} from '@dashboard/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Save } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Switch } from '../../components/a11y/Switch'
import { stateOf, wrongSite } from '../../components/admin/share-form'
import {
  changedSettings,
  draftOfSettings,
  isNumberSetting,
  limitsOf,
  rebase,
  SETTING_TEXT,
  type NumberSetting,
} from '../../components/admin/site-settings'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/Dialog'
import { FormAlert, SelectField, TextArea, TextField } from '../../components/ui/Form'
import { PageHeader } from '../../components/ui/PageHeader'
import { Section } from '../../components/ui/Section'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { useToast } from '../../components/ui/toast-context'
import { LeaveGuard } from '../../data/guard'
import { useShares, useSiteSettings } from '../../hooks/queries'
import { useHashScroll } from '../../hooks/use-hash-scroll'
import { useLocale } from '../../i18n/use-locale'
import { apiErrorText, apiFieldErrors } from '../../lib/api-errors'
import { siteBase } from '../../lib/download'
import { formatShortDateTime } from '../../lib/format'
import { ADMIN_HOME } from '../../lib/home'
import { useDataSource } from '../../services/use-data-source'

const SECURITY: NumberSetting[] = [
  'auth.session_hours',
  'auth.idle_minutes',
  'auth.remember_days',
  'recovery.link_hours',
]
const RETENTION: NumberSetting[] = [
  'retention.trash_days',
  'retention.revision_count',
  'retention.snapshot_count',
]

function SettingsForm({ data }: { data: SiteSettingsDto }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const ds = useDataSource()
  const toast = useToast()
  const queryClient = useQueryClient()
  const shares = useShares()
  const formRef = useRef<HTMLFormElement>(null)
  const [base, setBase] = useState(data.values)
  const [draft, setDraft] = useState(() => draftOfSettings(data.values))
  const [errors, setErrors] = useState<Partial<Record<SiteSettingKey, string>>>({})
  const [confirming, setConfirming] = useState(false)
  useHashScroll()
  if (base !== data.values) {
    setBase(data.values)
    setDraft(rebase(draft, base, data.values))
  }

  const changes = changedSettings(draft, data.values)
  const count = Object.keys(changes).length

  const problem = (key: SiteSettingKey): string => {
    if (isNumberSetting(key)) return t('admin.settings.invalid.number', limitsOf(key))
    if (key === 'site.name') return t('form.required')
    if (key === 'site.short_link_base') return t('admin.settings.invalid.address')
    if (key === 'embed.allowed_origins') {
      const site = wrongSite(draft[key])
      return site ? t('admin.share.invalid.site', { site }) : t('admin.settings.invalid.tooMany')
    }
    return t('form.invalid')
  }
  const show = (keys: string[]) =>
    setErrors(
      Object.fromEntries(
        keys
          .filter((key) => key in SETTING_TEXT)
          .map((key) => [key, problem(key as SiteSettingKey)]),
      ),
    )
  // The mistake may be far above the button that was pressed.
  useEffect(() => {
    if (Object.keys(errors).length > 0) {
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
    }
  }, [errors])

  const save = useMutation({
    mutationFn: () => ds.updateSiteSettings(changes),
    onSuccess: (saved) => {
      setDraft(draftOfSettings(saved.values))
      queryClient.setQueryData(['site-settings'], saved)
      for (const key of ['public-settings', 'public']) {
        void queryClient.invalidateQueries({ queryKey: [key] })
      }
      toast.show(t('pages.adminSettings.saved'))
    },
    onError: (error) => show(Object.keys(apiFieldErrors(error))),
    onSettled: () => setConfirming(false),
  })

  const submit = () => {
    const parsed = siteSettingsUpdateSchema.safeParse(changes)
    if (!parsed.success) {
      show(parsed.error.issues.map((issue) => String(issue.path[0])))
      return
    }
    setErrors({})
    if (changes['public.enabled'] === false) setConfirming(true)
    else save.mutate()
  }

  const set = (key: SiteSettingKey, value: string) =>
    setDraft((before) => ({ ...before, [key]: value }))
  /** What the setting does, then who changed it last (nobody: it is as delivered). */
  const hint = (key: SiteSettingKey, text: string) => {
    const changed = data.changed[key]
    if (!changed) return text
    const last = t('pages.adminSettings.lastChanged', {
      date: formatShortDateTime(changed.at, locale),
      name: changed.by?.display_name ?? t('admin.deletedAccount'),
    })
    return `${text} ${last}`
  }
  const field = (key: SiteSettingKey) => ({
    label: t(`pages.adminSettings.${SETTING_TEXT[key]}`),
    value: draft[key],
    onChange: (event: { target: { value: string } }) => set(key, event.target.value),
    error: errors[key],
  })
  const number = (key: NumberSetting) => {
    const { min, max } = limitsOf(key)
    return (
      <TextField
        key={key}
        {...field(key)}
        hint={hint(key, t(`pages.adminSettings.${SETTING_TEXT[key]}Hint` as const))}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        required
      />
    )
  }
  const live = (shares.data ?? []).filter((share) => stateOf(share) === 'ON').length
  const failed = save.isError && Object.keys(errors).length === 0

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
      className="space-y-6"
    >
      <Section title={t('pages.adminSettings.general')}>
        <div className="grid grid-cols-1 gap-x-6 gap-y-5 md:grid-cols-2">
          <TextField
            {...field('site.name')}
            hint={hint('site.name', t('pages.adminSettings.siteNameHint'))}
            required
            maxLength={80}
          />
          <SelectField
            {...field('site.default_locale')}
            hint={hint('site.default_locale', t('pages.adminSettings.defaultLocaleHint'))}
            required
            options={LOCALES.map((code) => ({ value: code, label: t(`language.${code}`) }))}
          />
          <TextArea
            {...field('site.announcement')}
            hint={hint('site.announcement', t('pages.adminSettings.announcementHint'))}
            rows={3}
            maxLength={500}
          />
          <TextArea
            {...field('site.support_contact')}
            hint={hint('site.support_contact', t('pages.adminSettings.supportContactHint'))}
            rows={3}
            maxLength={300}
          />
          <TextField
            {...field('site.short_link_base')}
            className="md:col-span-2"
            hint={hint('site.short_link_base', t('pages.adminSettings.shortLinkBaseHint'))}
            type="url"
            inputMode="url"
            maxLength={200}
            placeholder={siteBase()}
          />
        </div>
      </Section>

      <div id="publik" className="scroll-mt-24">
        <Section title={t('pages.adminSettings.public')}>
          <div className="space-y-5">
            <Switch
              checked={draft['public.enabled'] === 'true'}
              onChange={(on) => set('public.enabled', String(on))}
              label={t('pages.adminSettings.publicEnabled')}
              hint={hint('public.enabled', t('pages.adminSettings.publicEnabledHint'))}
            />
            <div className="grid grid-cols-1 gap-x-6 gap-y-5 md:grid-cols-2">
              <TextField
                {...field('public.title')}
                hint={hint('public.title', t('pages.adminSettings.emptyDefault'))}
                maxLength={120}
              />
              <TextField
                {...field('public.title_en')}
                hint={hint('public.title_en', t('pages.adminSettings.emptyDefault'))}
                lang="en"
                maxLength={120}
              />
              <TextArea
                {...field('public.intro')}
                hint={hint('public.intro', t('pages.adminSettings.emptyDefault'))}
                rows={3}
                maxLength={400}
              />
              <TextArea
                {...field('public.intro_en')}
                hint={hint('public.intro_en', t('pages.adminSettings.emptyDefault'))}
                lang="en"
                rows={3}
                maxLength={400}
              />
              <TextArea
                {...field('embed.allowed_origins')}
                className="md:col-span-2"
                hint={hint('embed.allowed_origins', t('pages.adminSettings.originsHint'))}
                rows={4}
                spellCheck={false}
                autoCapitalize="none"
              />
            </div>
          </div>
        </Section>
      </div>

      <Section title={t('pages.adminSettings.security')}>
        <div className="grid grid-cols-1 gap-x-6 gap-y-5 md:grid-cols-2">
          {SECURITY.map(number)}
        </div>
      </Section>

      <Section title={t('pages.adminSettings.retention')}>
        <div className="grid grid-cols-1 gap-x-6 gap-y-5 md:grid-cols-2">
          {RETENTION.map(number)}
        </div>
      </Section>

      <FormAlert message={failed ? apiErrorText(t, save.error) : null} />
      <div className="sticky bottom-3 z-20 flex flex-col gap-3 rounded-2xl border border-line bg-surface p-3 shadow-lg sm:flex-row sm:items-center sm:pl-5">
        <p role="status" className="text-sm text-ink-muted sm:mr-auto">
          {count > 0 ? t('admin.settings.unsaved', { count }) : t('pages.adminSettings.noChanges')}
        </p>
        {count > 0 && (
          <Button
            variant="ghost"
            disabled={save.isPending}
            onClick={() => {
              setDraft(draftOfSettings(data.values))
              setErrors({})
            }}
          >
            {t('admin.settings.discard')}
          </Button>
        )}
        <Button type="submit" icon={Save} loading={save.isPending} disabled={count === 0}>
          {t('pages.adminSettings.save')}
        </Button>
      </div>
      <ConfirmDialog
        open={confirming}
        title={t('admin.settings.offTitle')}
        body={t('admin.settings.offBody', { count: live })}
        confirmLabel={t('admin.settings.off')}
        busy={save.isPending}
        onConfirm={() => save.mutate()}
        onCancel={() => setConfirming(false)}
      />
      <LeaveGuard dirty={count > 0} />
    </form>
  )
}

/** "Pengaturan Situs": what holds for the whole website. */
export function AdminSettingsPage() {
  const { t } = useTranslation()
  const settings = useSiteSettings()
  return (
    <>
      <PageHeader
        title={t('pages.adminSettings.title')}
        subtitle={t('pages.adminSettings.subtitle')}
        crumbs={[
          { label: t('nav.adminSection'), to: ADMIN_HOME },
          { label: t('pages.adminSettings.title') },
        ]}
      />
      {settings.isPending ? (
        <LoadingState rows={6} />
      ) : settings.isError ? (
        <ErrorState error={settings.error} onRetry={() => void settings.refetch()} />
      ) : (
        <SettingsForm data={settings.data} />
      )}
    </>
  )
}
