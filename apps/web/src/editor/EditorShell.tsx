import type { ContentDetail, ContentKind } from '@dashboard/shared'
import { ArrowLeft, Eye, History, Redo2, Save, TriangleAlert, Undo2, Upload } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Button } from '../components/ui/Button'
import { LeaveGuard } from '../data/guard'
import { KIND_PATH } from '../hooks/content'
import { usePageTitle } from '../hooks/use-page-title'
import { useSpace } from '../hooks/use-space'
import { apiErrorText } from '../lib/api-errors'
import { spacePath } from '../lib/home'
import { PublishDialog } from '../publish/PublishDialog'
import { StatusBadges } from '../publish/StatusBadges'
import { IconButton } from './controls'
import { RevisionsDialog } from './RevisionsDialog'
import type { Editor } from './use-editor'

/** The bar over an editor: the title, steps back, versions, publishing and saving. */
export function EditorShell<Draft>({
  kind,
  detail,
  editor,
  title,
  suggestion,
  onTitle,
  canSave,
  missing,
  onReload,
  children,
}: {
  kind: ContentKind
  detail: ContentDetail | null
  editor: Editor<Draft>
  title: string
  /** The name it gets when nobody writes one. */
  suggestion?: string
  onTitle: (title: string) => void
  canSave: boolean
  /** What still has to be filled in before it can be saved. */
  missing: string | null
  /** Start again from what the server has now. */
  onReload: () => void
  children: ReactNode
}) {
  const { t } = useTranslation()
  const { code, isAdmin } = useSpace()
  const [versions, setVersions] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const list = `${spacePath(code)}/${KIND_PATH[kind]}`
  const view = detail ? `${list}/${detail.id}` : null
  const back = t(`editor.back.${kind}`)
  const name = title.trim() || suggestion || t(`editor.new.${kind}`)
  usePageTitle(detail ? `${t('actions.edit')}: ${name}` : name)
  return (
    <div className="space-y-4">
      <LeaveGuard dirty={editor.dirty} />
      <header className="sticky top-[calc(4.25rem+1px)] z-20 -mx-4 -mt-4 border-b border-line bg-surface px-4 py-2 shadow-xs lg:-mx-5 lg:px-5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <Link
            to={view ?? list}
            aria-label={back}
            title={back}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-brand-50 hover:text-brand-700"
          >
            <ArrowLeft aria-hidden="true" className="size-5" />
          </Link>
          <div className="min-w-48 flex-1">
            <h1 className="sr-only">{name}</h1>
            <input
              value={title}
              onChange={(event) => onTitle(event.target.value)}
              aria-label={t(`editor.titleOf.${kind}`)}
              aria-required={suggestion ? undefined : true}
              placeholder={suggestion || t(`editor.titleOf.${kind}`)}
              maxLength={200}
              className="min-h-11 w-full rounded-lg border border-transparent bg-transparent px-2 text-lg font-bold text-brand-800 placeholder:font-medium placeholder:text-ink-muted/80 hover:border-line-strong focus:border-brand-500 focus:bg-surface"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="flex flex-wrap gap-1.5">
              {detail && <StatusBadges state={detail} editor />}
            </span>
            <IconButton
              icon={Undo2}
              label={t('actions.undo')}
              className="size-11"
              disabled={!editor.canUndo}
              onClick={editor.undo}
            />
            <IconButton
              icon={Redo2}
              label={t('actions.redo')}
              className="size-11"
              disabled={!editor.canRedo}
              onClick={editor.redo}
            />
            {detail && (
              // Named in words on a wide screen: an icon alone was easy to miss (23 Dec 2026).
              <button
                type="button"
                title={t('editor.versions.title')}
                onClick={() => setVersions(true)}
                className="inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold text-ink-muted hover:bg-brand-50 hover:text-brand-700"
              >
                <History aria-hidden="true" className="size-4 shrink-0" />
                <span className="sr-only lg:not-sr-only">{t('editor.versions.title')}</span>
              </button>
            )}
            {view && (
              <Link
                to={view}
                aria-label={t('editor.viewNow')}
                title={t('editor.viewNow')}
                className="inline-flex size-11 items-center justify-center rounded-lg text-ink-muted hover:bg-brand-50 hover:text-brand-700"
              >
                <Eye aria-hidden="true" className="size-4" />
              </Link>
            )}
            {detail && (
              <Button
                variant="secondary"
                icon={Upload}
                disabled={editor.dirty || editor.saving}
                title={editor.dirty ? t('editor.saveFirst') : undefined}
                onClick={() => setPublishing(true)}
              >
                {t('board.publish.open')}
              </Button>
            )}
            <Button
              icon={Save}
              loading={editor.saving}
              disabled={!canSave}
              title={missing ?? undefined}
              onClick={() => editor.save()}
            >
              {t('actions.save')}
            </Button>
          </div>
        </div>
        {(editor.error !== null && editor.error !== undefined) || missing ? (
          <div
            role={editor.error ? 'alert' : 'status'}
            className={`mt-2 flex animate-fade-in flex-wrap items-center gap-x-3 gap-y-1 rounded-lg px-3 py-2 text-sm ${
              editor.error ? 'bg-danger-soft text-danger' : 'bg-neutral-soft text-ink-muted'
            }`}
          >
            <TriangleAlert aria-hidden="true" className="size-4 shrink-0" />
            <span className="min-w-0 flex-1">
              {editor.error ? apiErrorText(t, editor.error) : missing}
            </span>
            {editor.conflict && (
              <span className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onReload}
                  className="min-h-9 pointer-coarse:min-h-11 rounded-lg px-3 font-semibold underline hover:no-underline"
                >
                  {t('editor.takeTheirs')}
                </button>
                <button
                  type="button"
                  onClick={() => editor.save(true)}
                  className="min-h-9 pointer-coarse:min-h-11 rounded-lg px-3 font-semibold underline hover:no-underline"
                >
                  {t('editor.keepMine')}
                </button>
              </span>
            )}
          </div>
        ) : null}
      </header>
      {children}
      {detail && versions && (
        <RevisionsDialog
          code={code}
          kind={kind}
          id={detail.id}
          onClose={() => setVersions(false)}
          onRestored={() => {
            setVersions(false)
            onReload()
          }}
        />
      )}
      {detail && (
        <PublishDialog
          code={code}
          detail={detail}
          isAdmin={isAdmin}
          open={publishing}
          onClose={() => setPublishing(false)}
        />
      )}
    </div>
  )
}
