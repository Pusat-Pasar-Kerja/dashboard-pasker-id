import {
  COLOR_MODES,
  FIT_CODES,
  LOCALES,
  SIZING_CODES,
  TOOLBAR_BUTTONS,
  type ColorMode,
  type Locale,
  type ShareLinkDto,
} from '@dashboard/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Download, ExternalLink, Save, TriangleAlert } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { CopyField } from '../../board/BoardShareDialog'
import { usePublicSettings } from '../../hooks/queries'
import { apiErrorText, apiFieldErrors, serverText } from '../../lib/api-errors'
import { saveFile, siteBase } from '../../lib/download'
import { embedCode, embedUrl, sizingOf } from '../../lib/embed-code'
import { qrPng } from '../../lib/qr-file'
import { shortUrl, useShortBase } from '../../lib/short-link'
import { useDataSource } from '../../services/use-data-source'
import { Switch } from '../a11y/Switch'
import { QrCode } from '../QrCode'
import { Button } from '../ui/Button'
import { CheckboxField, FormAlert, SelectField, TextArea, TextField } from '../ui/Form'
import { Tabs } from '../ui/Tabs'
import { useToast } from '../ui/toast-context'
import { PanelDialog } from './PanelDialog'
import { RadioCards } from './RadioCards'
import { refreshLinks } from './refresh'
import {
  changesOf,
  draftOf,
  problemsOf,
  stateOf,
  TAB_OF,
  todayInJakarta,
  wrongSite,
  type ShareDraft,
  type ShareField,
} from './share-form'

/** Server field -> field of the dialog. */
const FIELD_OF: Record<string, ShareField> = {
  ratio_width: 'ratio',
  ratio_height: 'ratio',
  height_px: 'height',
  min_height_px: 'min',
  max_height_px: 'max',
  slug: 'slug',
  allowed_origins: 'sites',
  expires_at: 'expires',
}

interface TabProps {
  draft: ShareDraft
  set: (changes: Partial<ShareDraft>) => void
  errors: Partial<Record<ShareField, string>>
}

/** A page of the website itself, opened beside this one. */
function OpenPage({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-brand-700 hover:underline"
    >
      <ExternalLink aria-hidden="true" className="size-4" />
      {children}
    </a>
  )
}

/** Why the link shows nothing at the moment, if so. */
function NotShowing({ share }: { share: ShareLinkDto }) {
  const { t } = useTranslation()
  const siteOff = usePublicSettings().data?.['public.enabled'] === false
  const state = stateOf(share)
  if (state === 'ON' && !siteOff) return null
  return (
    <p className="flex items-start gap-2 rounded-xl bg-warning-soft p-3 text-sm text-warning">
      <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      {t(siteOff ? 'admin.share.siteOff' : `admin.share.notShowing.${state as 'OFF' | 'EXPIRED'}`)}
    </p>
  )
}

function LinkTab({ share }: { share: ShareLinkDto }) {
  const { t } = useTranslation()
  const toast = useToast()
  const base = useShortBase()
  const address = `${siteBase()}lihat/${share.slug}`
  const short = share.short_code ? shortUrl(base, share.short_code) : null
  return (
    <div className="space-y-5">
      <NotShowing share={share} />
      <CopyField label={t('board.share.link')} value={address} hint={t('admin.share.linkHint')} />
      {short && (
        <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
          <QrCode
            value={short}
            size={148}
            label={t('board.share.qr', { title: share.content.title })}
            className="shrink-0 rounded-lg border border-line"
          />
          <div className="w-full min-w-0 flex-1 space-y-3">
            <CopyField
              label={t('board.share.short')}
              value={short}
              hint={t('board.share.shortHint')}
            />
            <Button
              variant="secondary"
              icon={Download}
              onClick={() =>
                void qrPng(short).then(
                  (file) => saveFile(file, `qr-${share.slug}.png`),
                  () => toast.show(t('errors.INTERNAL_ERROR'), 'error'),
                )
              }
            >
              {t('admin.share.qrDownload')}
            </Button>
          </div>
        </div>
      )}
      <OpenPage href={address}>{t('admin.share.openPage')}</OpenPage>
    </div>
  )
}

function FrameTab({
  share,
  draft,
  set,
  errors,
  unsaved,
}: TabProps & { share: ShareLinkDto; unsaved: boolean }) {
  const { t } = useTranslation()
  const field = (
    key: 'ratioWidth' | 'ratioHeight' | 'height' | 'min' | 'max',
    label: string,
    limits: { min: number; max: number },
    more: { hint?: string; error?: string; required?: boolean } = {},
  ) => (
    <TextField
      label={label}
      type="number"
      inputMode="numeric"
      {...limits}
      required={more.required ?? true}
      hint={more.hint}
      error={more.error}
      value={draft[key]}
      onChange={(event) => set({ [key]: event.target.value })}
    />
  )
  return (
    <div className="space-y-5">
      <RadioCards
        legend={t('admin.share.sizing.legend')}
        value={draft.sizing}
        onChange={(sizing) => set({ sizing })}
        options={SIZING_CODES.map((code) => ({
          value: code,
          label: t(`admin.share.sizing.${code}`),
          hint: t(`admin.share.sizingHelp.${code}`),
        }))}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        {draft.sizing === 'AUTO' && (
          <>
            {field(
              'min',
              t('admin.share.minHeight'),
              { min: 120, max: 10_000 },
              { hint: t('admin.share.minHeightHint'), error: errors.min },
            )}
            {field(
              'max',
              t('admin.share.maxHeight'),
              { min: 120, max: 20_000 },
              { hint: t('admin.share.maxHeightHint'), error: errors.max, required: false },
            )}
          </>
        )}
        {draft.sizing === 'RATIO' && (
          <>
            {field(
              'ratioWidth',
              t('admin.share.ratioWidth'),
              { min: 1, max: 100 },
              { error: errors.ratio },
            )}
            {field('ratioHeight', t('admin.share.ratioHeight'), { min: 1, max: 100 })}
          </>
        )}
        {draft.sizing === 'FIXED' &&
          field(
            'height',
            t('admin.share.height'),
            { min: 120, max: 10_000 },
            { error: errors.height },
          )}
      </div>
      {/* Kept with the link, so frames already on other websites follow without new code. */}
      <RadioCards
        legend={t('admin.share.fit.legend')}
        value={draft.fit}
        onChange={(fit) => set({ fit })}
        options={FIT_CODES.map((code) => ({
          value: code,
          label: t(`admin.share.fit.${code}`),
          hint: t(`admin.share.fitHelp.${code}`),
        }))}
      />
      {draft.sizing === 'AUTO' && draft.fit === 'FIT' && (
        <p className="text-xs leading-snug text-ink-muted">{t('admin.share.fitAutoNote')}</p>
      )}
      {unsaved ? (
        <p role="status" className="rounded-xl bg-info-soft p-3 text-sm text-info">
          {t('admin.share.saveFirst')}
        </p>
      ) : (
        <CopyField
          label={t('board.share.embed')}
          value={embedCode({
            siteUrl: siteBase(),
            slug: share.slug,
            title: share.content.title,
            sizing: sizingOf(share),
          })}
          hint={t('admin.share.codeHint')}
          rows={6}
        />
      )}
      <OpenPage href={embedUrl(siteBase(), share.slug)}>{t('admin.share.openFrame')}</OpenPage>
    </div>
  )
}

function LookTab({ draft, set }: TabProps) {
  const { t } = useTranslation()
  return (
    <div className="space-y-5">
      <fieldset className="min-w-0">
        <legend className="text-sm font-medium">{t('admin.share.toolbar')}</legend>
        <p className="mt-0.5 mb-3 text-xs text-ink-muted">{t('admin.share.toolbarHint')}</p>
        <div className="grid grid-cols-1 gap-x-4 gap-y-3 min-[420px]:grid-cols-2 sm:grid-cols-4">
          {TOOLBAR_BUTTONS.map((button) => (
            <CheckboxField
              key={button}
              label={t(`board.toolbar.${button}`)}
              checked={draft.toolbar.includes(button)}
              onChange={(event) =>
                set({
                  // Always in the order in which the buttons stand on the page.
                  toolbar: TOOLBAR_BUTTONS.filter((known) =>
                    known === button ? event.target.checked : draft.toolbar.includes(known),
                  ),
                })
              }
            />
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label={t('admin.share.locale')}
          required
          value={draft.locale}
          onChange={(event) => set({ locale: event.target.value as Locale | '' })}
          options={[
            { value: '', label: t('admin.share.localeVisitor') },
            ...LOCALES.map((code) => ({ value: code, label: t(`language.${code}`) })),
          ]}
        />
        <SelectField
          label={t('admin.share.color')}
          required
          value={draft.color}
          onChange={(event) => set({ color: event.target.value as ColorMode })}
          options={COLOR_MODES.map((code) => ({
            value: code,
            label: t(`admin.share.colorMode.${code}`),
          }))}
        />
      </div>
    </div>
  )
}

function AccessTab({ draft, set, errors }: TabProps) {
  const { t } = useTranslation()
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <Switch
          checked={draft.active}
          onChange={(active) => set({ active })}
          label={t('admin.share.active')}
          hint={t('admin.share.activeHint')}
        />
        <Switch
          checked={draft.listed}
          onChange={(listed) => set({ listed })}
          label={t('admin.share.listed')}
          hint={t('admin.share.listedHint')}
        />
      </div>
      <TextField
        label={t('admin.share.expires')}
        type="date"
        min={todayInJakarta()}
        hint={t('admin.share.expiresHint')}
        value={draft.expires}
        onChange={(event) => set({ expires: event.target.value })}
        error={errors.expires}
        className="sm:max-w-64"
      />
      <TextField
        label={t('admin.share.slug')}
        required
        autoCapitalize="none"
        autoComplete="off"
        spellCheck={false}
        maxLength={120}
        hint={t('admin.share.slugHint')}
        value={draft.slug}
        onChange={(event) => set({ slug: event.target.value })}
        error={errors.slug}
      />
      <RadioCards
        legend={t('admin.share.sites.legend')}
        value={draft.ownSites ? 'OWN' : 'SITE'}
        onChange={(value) => set({ ownSites: value === 'OWN' })}
        columns="sm:grid-cols-2"
        options={(['SITE', 'OWN'] as const).map((value) => ({
          value,
          label: t(`admin.share.sites.${value}`),
          hint: t(`admin.share.sitesHelp.${value}`),
        }))}
      />
      {draft.ownSites && (
        <TextArea
          label={t('admin.share.sites.list')}
          required
          rows={3}
          spellCheck={false}
          autoCapitalize="none"
          placeholder="https://contoh.go.id"
          hint={t('admin.share.sites.listHint')}
          value={draft.sites}
          onChange={(event) => set({ sites: event.target.value })}
          error={errors.sites}
        />
      )}
    </div>
  )
}

function ShareForm({
  share,
  asAdmin,
  workspaceCode,
  onClose,
  onSaved,
}: {
  share: ShareLinkDto
  asAdmin: boolean
  workspaceCode: string
  onClose: () => void
  onSaved?: (share: ShareLinkDto) => void
}) {
  const { t } = useTranslation()
  const ds = useDataSource()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [saved, setSaved] = useState(share)
  const [draft, setDraft] = useState(() => draftOf(share))
  const [errors, setErrors] = useState<Partial<Record<ShareField, string>>>({})
  const [tab, setTab] = useState('link')

  const changes = changesOf(saved, draft, asAdmin)
  const dirty = Object.keys(changes).length > 0
  const set = (part: Partial<ShareDraft>) => setDraft((before) => ({ ...before, ...part }))

  const save = useMutation({
    mutationFn: () =>
      asAdmin
        ? ds.updateShare(saved.id, changes)
        : ds.updateOwnShare(workspaceCode, saved.content.kind, saved.content.id, changes),
    onSuccess: (result) => {
      setSaved(result)
      setDraft(draftOf(result))
      queryClient.setQueryData<ShareLinkDto[]>(['shares'], (list) =>
        list?.map((item) => (item.id === result.id ? result : item)),
      )
      refreshLinks(queryClient)
      toast.show(t('admin.share.saved', { title: result.content.title }))
      onSaved?.(result)
    },
    onError: (error) => {
      const found: typeof errors = {}
      for (const [name, message] of Object.entries(apiFieldErrors(error))) {
        const field = FIELD_OF[name]
        if (field) found[field] = serverText(t, message) ?? t('form.invalid')
      }
      show(found)
    },
  })

  /** Shows what is wrong, on the tab where it can be put right. */
  function show(found: typeof errors) {
    setErrors(found)
    const [first] = Object.keys(found) as ShareField[]
    if (first) setTab(TAB_OF[first])
  }

  const submit = () => {
    const problems = problemsOf(saved, draft, asAdmin)
    if (problems.length > 0) {
      show(
        Object.fromEntries(
          problems.map((field) => [
            field,
            field === 'sites'
              ? wrongSite(draft.sites)
                ? t('admin.share.invalid.site', { site: wrongSite(draft.sites) })
                : t('form.required')
              : t(`admin.share.invalid.${field}`),
          ]),
        ),
      )
      return
    }
    setErrors({})
    if (dirty) save.mutate()
  }

  const props = { draft, set, errors }
  const frameKeys = ['sizing_code', 'ratio_width', 'ratio_height', 'height_px'] as const
  const unsaved = [
    ...frameKeys,
    'min_height_px' as const,
    'max_height_px' as const,
    'slug' as const,
  ].some((key) => key in changes)

  return (
    <PanelDialog
      title={t('admin.share.title')}
      subtitle={saved.content.title}
      focusField={false}
      busy={save.isPending}
      dirty={dirty}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={save.isPending}>
            {dirty ? t('actions.cancel') : t('actions.close')}
          </Button>
          <Button type="submit" icon={Save} loading={save.isPending} disabled={!dirty}>
            {t('actions.save')}
          </Button>
        </>
      }
    >
      <Tabs
        label={t('admin.share.title')}
        active={tab}
        onChange={setTab}
        tabs={[
          { id: 'link', label: t('admin.share.tab.link'), content: <LinkTab share={saved} /> },
          {
            id: 'frame',
            label: t('admin.share.tab.frame'),
            content: <FrameTab share={saved} unsaved={unsaved} {...props} />,
          },
          { id: 'look', label: t('admin.share.tab.look'), content: <LookTab {...props} /> },
          ...(asAdmin
            ? [
                {
                  id: 'access',
                  label: t('admin.share.tab.access'),
                  content: <AccessTab {...props} />,
                },
              ]
            : []),
        ]}
      />
      {!asAdmin && <p className="text-xs text-ink-muted">{t('admin.share.adminPart')}</p>}
      <FormAlert
        message={
          save.isError && Object.keys(errors).length === 0 ? apiErrorText(t, save.error) : null
        }
      />
    </PanelDialog>
  )
}

/**
 * Everything about one public link: the address, the code for other websites, how it looks,
 * and (administrators only) who may see it. Editors get the same dialog for their own work,
 * without the parts that decide what is public.
 */
export function ShareDialog({
  open,
  ...props
}: {
  share: ShareLinkDto
  asAdmin: boolean
  workspaceCode: string
  open: boolean
  onClose: () => void
  /** Called with the new settings after each save. */
  onSaved?: (share: ShareLinkDto) => void
}) {
  return open ? <ShareForm key={props.share.id} {...props} /> : null
}
