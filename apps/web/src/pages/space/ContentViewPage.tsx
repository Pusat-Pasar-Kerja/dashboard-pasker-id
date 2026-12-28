import {
  formatWib,
  TOOLBAR_BUTTONS,
  type ContentDetail,
  type ContentKind,
  type DashboardState,
  type ToolbarButton,
} from '@dashboard/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bookmark, History, PencilLine, Plus, Star, Trash2, Upload } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams, useSearchParams } from 'react-router'
import { BundleView } from '../../board/BundleView'
import { contentSource, draftSource } from '../../board/source'
import type { BoardControls } from '../../board/use-board-state'
import { Button, ButtonLink } from '../../components/ui/Button'
import { CheckboxField, FormAlert, TextField } from '../../components/ui/Form'
import { FormDialog } from '../../components/ui/FormDialog'
import { Popover } from '../../components/ui/Popover'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { useToast } from '../../components/ui/toast-context'
import { KIND_PATH, kindOfPath, useContentItem } from '../../hooks/content'
import { usePublicSettings } from '../../hooks/queries'
import { useSpace } from '../../hooks/use-space'
import { useLocale } from '../../i18n/use-locale'
import { apiErrorText } from '../../lib/api-errors'
import { siteBase } from '../../lib/download'
import { embedCode } from '../../lib/embed-code'
import { spacePath } from '../../lib/home'
import { PublishDialog } from '../../publish/PublishDialog'
import { StatusBadges } from '../../publish/StatusBadges'
import { ApiClientError } from '../../services/api-client'
import { useDataSource } from '../../services/use-data-source'
import { NotFoundPage } from '../NotFoundPage'
import { bundleTitle } from '../share'

/** Something of a workspace, opened for reading: internal dashboards, charts and stories. */
export function ContentViewPage() {
  const params = useParams()
  const kind = kindOfPath(params.kind)
  const id = params.id ?? ''
  return kind && /^\d+$/.test(id) ? (
    <OpenContent key={`${kind}:${id}`} kind={kind} id={id} />
  ) : (
    <NotFoundPage />
  )
}

function OpenContent({ kind, id }: { kind: ContentKind; id: string }) {
  const { code } = useSpace()
  const [params] = useSearchParams()
  const asked = params.get('versi')
  const version = asked && /^\d{1,9}$/.test(asked) ? Number(asked) : undefined
  const item = useContentItem(code, kind, id, version)
  const ds = useDataSource()
  const marks = useQuery({
    queryKey: ['bookmarks', code, kind, id],
    queryFn: () => ds.listBookmarks(code, kind, id),
    enabled: kind !== 'STORY',
  })
  if (item.isPending || (kind !== 'STORY' && marks.isPending)) return <LoadingState rows={8} />
  if (item.isError) {
    return item.error instanceof ApiClientError && item.error.status === 404 ? (
      <NotFoundPage reason="item" />
    ) : (
      <ErrorState error={item.error} onRetry={() => void item.refetch()} />
    )
  }
  return (
    <ContentView
      detail={item.data}
      version={version}
      start={marks.data?.find((mark) => mark.is_default)?.state}
    />
  )
}

function ContentView({
  detail,
  version,
  start,
}: {
  detail: ContentDetail
  version?: number
  start?: DashboardState
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const ds = useDataSource()
  const { code, isAdmin, canEdit } = useSpace()
  const [publishing, setPublishing] = useState(false)
  const { kind, id, share } = detail
  const title = bundleTitle(detail.bundle, locale)
  const siteName = usePublicSettings().data?.['site.name'] ?? 'DashBoard oleh Pasker ID'
  useEffect(() => {
    document.title = `${title} · ${siteName}`
  }, [title, siteName])
  const path = `${spacePath(code)}/${KIND_PATH[kind]}/${id}`
  const sourceFor = useCallback(
    (slide?: string) =>
      // One exact version is answered from its own questions; otherwise the server decides.
      version ? draftSource(ds, code) : contentSource(ds, code, kind, id, slide),
    [ds, code, kind, id, version],
  )
  const shareFor = useCallback(
    (search: string) => {
      const query = search ? `?${search}` : ''
      const open = detail.visibility_code === 'PUBLIC' && share?.is_active ? share : null
      return open
        ? {
            title,
            url: `${siteBase()}lihat/${open.slug}${query}`,
            shortUrl: `${siteBase()}${open.short_code}`,
            embedCode: embedCode({
              siteUrl: siteBase(),
              slug: open.slug,
              title,
              sizing: {
                code: open.sizing_code,
                ratio:
                  open.ratio_width && open.ratio_height
                    ? [open.ratio_width, open.ratio_height]
                    : null,
                height: open.height_px,
                min: open.min_height_px,
                max: open.max_height_px,
                fit: open.fit_code,
              },
            }),
          }
        : {
            title,
            url: `${window.location.origin}${import.meta.env.BASE_URL.replace(/\/$/, '')}${path}${query}`,
          }
    },
    [detail.visibility_code, share, title, path],
  )
  const toolbar = useMemo(
    (): readonly ToolbarButton[] =>
      detail.bundle.kind === 'DASHBOARD' && detail.bundle.interaction.play_filter
        ? TOOLBAR_BUTTONS
        : TOOLBAR_BUTTONS.filter((button) => button !== 'PLAY'),
    [detail.bundle],
  )
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadges state={detail} editor={canEdit} />
          <span className="text-xs text-ink-muted">
            {t('board.list.updated', { time: formatWib(detail.updated_at, locale) })}
          </span>
        </div>
        {canEdit && !version && (
          <div className="flex flex-wrap gap-2">
            <ButtonLink to={`${path}/ubah`} variant="secondary" icon={PencilLine}>
              {t('actions.edit')}
            </ButtonLink>
            <Button icon={Upload} onClick={() => setPublishing(true)}>
              {t('board.publish.open')}
            </Button>
          </div>
        )}
      </div>
      {version && (
        <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-info-soft px-4 py-2.5 text-sm text-info">
          <History aria-hidden="true" className="size-4 shrink-0" />
          <span className="min-w-0 flex-1">{t('board.view.version', { version })}</span>
          <ButtonLink to={path} variant="ghost">
            {t('board.view.newest')}
          </ButtonLink>
        </div>
      )}
      <BundleView
        bundle={detail.bundle}
        stamps={detail.stamps}
        sourceFor={sourceFor}
        toolbar={toolbar}
        downloads
        shareFor={shareFor}
        start={start}
        actions={(board) =>
          board && !version ? (
            <Bookmarks
              code={code}
              kind={kind}
              id={id}
              state={board.state}
              onOpen={board.controls.replace}
            />
          ) : null
        }
      />
      {canEdit && (
        <PublishDialog
          code={code}
          detail={detail}
          isAdmin={isAdmin}
          open={publishing}
          onClose={() => setPublishing(false)}
        />
      )}
    </>
  )
}

/** "Tampilan Saya": filters someone wants back with one click, or every time. */
function Bookmarks({
  code,
  kind,
  id,
  state,
  onOpen,
}: {
  code: string
  kind: ContentKind
  id: string
  state: DashboardState
  onOpen: BoardControls['replace']
}) {
  const { t } = useTranslation()
  const ds = useDataSource()
  const { show } = useToast()
  const client = useQueryClient()
  const key = ['bookmarks', code, kind, id]
  const marks = useQuery({ queryKey: key, queryFn: () => ds.listBookmarks(code, kind, id) })
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [standard, setStandard] = useState(false)
  const add = useMutation({
    mutationFn: () =>
      ds.addBookmark(code, kind, id, { name: name.trim(), state, is_default: standard }),
    onSuccess: (list) => {
      client.setQueryData(key, list)
      setAdding(false)
      show(t('board.view.saved'))
    },
  })
  const remove = useMutation({
    mutationFn: (bookmark: string) => ds.removeBookmark(code, kind, id, bookmark),
    onSuccess: (list) => client.setQueryData(key, list),
    onError: (error) => show(apiErrorText(t, error), 'error'),
  })
  const list = marks.data ?? []
  return (
    <>
      <Popover
        label={t('board.view.mine')}
        align="end"
        className="w-80"
        trigger={(props) => (
          <button
            type="button"
            {...props}
            className="inline-flex h-11 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-semibold text-brand-700 shadow-xs hover:bg-brand-50"
          >
            <Bookmark aria-hidden="true" className="size-4" />
            {t('board.view.mine')}
          </button>
        )}
      >
        {(close) => (
          <>
            {list.length === 0 && (
              <p className="px-3 py-2 text-sm text-ink-muted">{t('board.view.none')}</p>
            )}
            <ul>
              {list.map((mark) => (
                <li key={mark.id} className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      close()
                      onOpen(mark.state)
                    }}
                    className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg px-3 text-left text-sm hover:bg-brand-50"
                  >
                    {mark.is_default ? (
                      <Star
                        aria-hidden="true"
                        className="size-4 shrink-0 fill-current text-teal-600"
                      />
                    ) : (
                      <Bookmark aria-hidden="true" className="size-4 shrink-0 text-ink-muted" />
                    )}
                    <span className="min-w-0 break-words">
                      {mark.name}
                      {mark.is_default && (
                        <span className="block text-xs text-ink-muted">
                          {t('board.view.default')}
                        </span>
                      )}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={remove.isPending}
                    onClick={() => remove.mutate(mark.id)}
                    aria-label={t('board.view.remove', { name: mark.name })}
                    className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-danger-soft hover:text-danger"
                  >
                    <Trash2 aria-hidden="true" className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => {
                close()
                add.reset()
                setName('')
                setStandard(false)
                setAdding(true)
              }}
              className="mt-1 flex min-h-11 w-full items-center gap-2 rounded-lg border-t border-line px-3 text-sm font-semibold text-brand-700 hover:bg-brand-50"
            >
              <Plus aria-hidden="true" className="size-4" />
              {t('board.view.add')}
            </button>
          </>
        )}
      </Popover>
      <FormDialog
        open={adding}
        title={t('board.view.add')}
        description={t('board.view.addBody')}
        submitLabel={t('actions.save')}
        busy={add.isPending}
        onCancel={() => setAdding(false)}
        onSubmit={() => {
          if (name.trim()) add.mutate()
        }}
      >
        {add.isError && <FormAlert message={apiErrorText(t, add.error)} />}
        <TextField
          label={t('board.view.name')}
          required
          maxLength={120}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <CheckboxField
          label={t('board.view.always')}
          checked={standard}
          onChange={(event) => setStandard(event.target.checked)}
        />
      </FormDialog>
    </>
  )
}
