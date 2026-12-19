import type { ContentBundle, ContentKind } from '@dashboard/shared'
import { useMutation } from '@tanstack/react-query'
import { Plus, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Overlay } from '../board/Overlay'
import { Sketch } from '../components/Sketch'
import { Button } from '../components/ui/Button'
import { FormAlert } from '../components/ui/Form'
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States'
import { useContentList } from '../hooks/queries'
import { useSpace } from '../hooks/use-space'
import { inLocale, useLocale } from '../i18n/use-locale'
import { apiErrorText } from '../lib/api-errors'
import { siteBase } from '../lib/download'
import { KIND_PATH } from '../hooks/content'
import { useDataSource } from '../services/use-data-source'
import { Segments } from './controls'

/** Pick charts or dashboards of this workspace, one for a replacement or several at once. */
export function ContentPicker({
  kinds,
  several = true,
  onClose,
  onPick,
}: {
  kinds: readonly [ContentKind, ...ContentKind[]]
  several?: boolean
  onClose: () => void
  onPick: (picked: { id: string; bundle: ContentBundle }[]) => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const ds = useDataSource()
  const { code } = useSpace()
  const [kind, setKind] = useState(kinds[0])
  const list = useContentList(code, kind)
  const [words, setWords] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const load = useMutation({
    mutationFn: (ids: string[]) => Promise.all(ids.map((id) => ds.getContent(code, kind, id))),
    onSuccess: (details) => onPick(details.map(({ id, bundle }) => ({ id, bundle }))),
  })
  const asked = words.trim().toLowerCase()
  const found = (list.data ?? []).filter((item) =>
    [item.title, item.title_en, item.dataset_name].join(' ').toLowerCase().includes(asked),
  )
  const create = `${siteBase()}ruang/${code}/${KIND_PATH[kind]}/baru`
  return (
    <Overlay
      label={t('editor.pickChart.title')}
      onClose={onClose}
      className="flex max-h-full max-w-4xl flex-col p-5 sm:p-6"
    >
      <header className="flex shrink-0 items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">{t('editor.pickChart.title')}</h2>
          <p className="text-sm text-ink-muted">
            {several ? t('editor.pickChart.lead') : t('editor.pickChart.leadOne')}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-neutral-soft"
        >
          <X aria-hidden="true" className="size-5" />
          <span className="sr-only">{t('actions.close')}</span>
        </button>
      </header>
      {kinds.length > 1 && (
        <div className="mt-3 max-w-xs shrink-0">
          <Segments
            label={t('editor.pickChart.kind')}
            value={kind}
            options={kinds.map((value) => ({ value, label: t(`board.kind.${value}`) }))}
            onValue={(value) => {
              setKind(value)
              setPicked([])
            }}
          />
        </div>
      )}
      <div className="my-3 flex shrink-0 flex-wrap items-center gap-3">
        <input
          type="search"
          data-autofocus
          value={words}
          onChange={(event) => setWords(event.target.value)}
          aria-label={t('board.list.search')}
          placeholder={t('board.list.searchPlaceholder')}
          className="min-h-11 min-w-0 flex-1 rounded-lg border border-line-strong bg-surface px-3 text-sm"
        />
        <a
          href={create}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-brand-700 hover:bg-brand-50"
        >
          <Plus aria-hidden="true" className="size-4" />
          {t(`board.list.create.${kind}`)}
        </a>
      </div>
      {load.isError && <FormAlert message={apiErrorText(t, load.error)} />}
      <div className="min-h-0 flex-1 overflow-y-auto p-0.5">
        {list.isPending ? (
          <LoadingState rows={4} />
        ) : list.isError ? (
          <ErrorState error={list.error} onRetry={() => void list.refetch()} />
        ) : list.data.length === 0 ? (
          <EmptyState
            title={t(`board.list.empty.${kind}`)}
            description={t('editor.pickChart.none')}
          />
        ) : found.length === 0 ? (
          <EmptyState filtered description={t('states.noSearchResult')} />
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {found.map((item) => {
              const on = picked.includes(item.id)
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    aria-pressed={on}
                    disabled={load.isPending}
                    onClick={() => {
                      if (!several) return load.mutate([item.id])
                      setPicked(on ? picked.filter((id) => id !== item.id) : [...picked, item.id])
                    }}
                    className="flex h-full w-full flex-col overflow-hidden rounded-xl border-2 border-line text-left hover:border-brand-300 aria-pressed:border-brand-600 aria-pressed:bg-brand-50"
                  >
                    <span className="block w-full bg-canvas px-3 pt-3">
                      <Sketch items={item.sketch} className="rounded-t-md" />
                    </span>
                    <span className="block w-full p-2.5">
                      <span className="block text-sm leading-snug font-semibold break-words">
                        {inLocale(locale, item.title, item.title_en)}
                      </span>
                      <span className="block text-xs break-words text-ink-muted">
                        {item.kind === 'WORKSHEET'
                          ? item.dataset_name
                          : t('board.list.parts.DASHBOARD', { count: item.parts })}
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
      {several && (
        <footer className="mt-4 flex shrink-0 items-center justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            {t('actions.cancel')}
          </Button>
          <Button
            icon={Plus}
            loading={load.isPending}
            disabled={picked.length === 0}
            onClick={() => load.mutate(picked)}
          >
            {t('editor.pickChart.add', { count: picked.length })}
          </Button>
        </footer>
      )}
    </Overlay>
  )
}
