import type { BundleField, ContentDetail, WorksheetBundle } from '@dashboard/shared'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams, useSearchParams } from 'react-router'
import { hasFigures, type ItemAnswer } from '../../board/source'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { Tabs } from '../../components/ui/Tabs'
import { EditorGate } from '../../editor/EditorGate'
import { EditorShell } from '../../editor/EditorShell'
import { useEditor } from '../../editor/use-editor'
import { DataPanel } from '../../editor/worksheet/DataPanel'
import {
  completeQuery,
  draftOf,
  emptyDraft,
  EMPTY_QUERY,
  fieldMap,
  missingIn,
  startFor,
  toInput,
  type WorksheetDraft,
} from '../../editor/worksheet/model'
import { Preview } from '../../editor/worksheet/Preview'
import { StylePanel } from '../../editor/worksheet/StylePanel'
import { TextPanel } from '../../editor/worksheet/TextPanel'
import { suggestedTitle } from '../../editor/worksheet/words'
import { useContentItem } from '../../hooks/content'
import { useDatasets, useSchema } from '../../hooks/queries'
import { useDebounced } from '../../hooks/use-debounced'
import { useSpace } from '../../hooks/use-space'
import { useLocale } from '../../i18n/use-locale'
import { useDataSource } from '../../services/use-data-source'

/** Make or change one chart: choices on the left, the chart itself on the right. */
export function WorksheetEditorPage() {
  const { id = null } = useParams()
  const { code } = useSpace()
  const item = useContentItem<WorksheetBundle>(code, 'WORKSHEET', id)
  const [round, setRound] = useState(0)
  return (
    <EditorGate item={id ? item : null}>
      {(detail) => (
        <WorksheetEditor
          key={`${detail?.id ?? 'new'}:${round}`}
          detail={detail}
          onReload={() => void item.refetch().then(() => setRound((now) => now + 1))}
        />
      )}
    </EditorGate>
  )
}

const ready = (draft: WorksheetDraft) => missingIn(draft) === null
const NO_FIELDS: ReadonlyMap<string, BundleField> = new Map()

function WorksheetEditor({
  detail,
  onReload,
}: {
  detail: ContentDetail<WorksheetBundle> | null
  onReload: () => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const ds = useDataSource()
  const { code } = useSpace()
  const [params] = useSearchParams()
  const [initial] = useState<WorksheetDraft>(() =>
    detail
      ? draftOf(detail.bundle.worksheet)
      : { ...emptyDraft, dataset_id: params.get('data') || null },
  )
  const datasets = useDatasets(code)
  const [datasetId, setDatasetId] = useState(initial.dataset_id)
  const schema = useSchema(code, datasetId)
  const fields = useMemo(() => (schema.data ? fieldMap(schema.data) : NO_FIELDS), [schema.data])
  const finish = useCallback(
    (draft: WorksheetDraft) =>
      draft.title.trim()
        ? draft
        : { ...draft, title: suggestedTitle(t, fields, draft.query, 'id').slice(0, 200) },
    [t, fields],
  )
  const editor = useEditor<WorksheetDraft, WorksheetBundle>({
    code,
    kind: 'WORKSHEET',
    detail,
    initial,
    toInput,
    ready,
    finish,
  })
  const { value: draft, change } = editor
  if (draft.dataset_id !== datasetId) setDatasetId(draft.dataset_id)

  // A new chart starts with a picture as soon as its data is known.
  const known = schema.data
  useEffect(() => {
    if (!known) return
    change((now) =>
      now.dataset_id === known.id && now.query === EMPTY_QUERY
        ? { ...now, ...startFor(known) }
        : now,
    )
  }, [known, change])

  const missing = missingIn(draft)
  const asked = useMemo(
    () =>
      missing || !draft.dataset_id
        ? null
        : { dataset_id: draft.dataset_id, query: completeQuery(draft.query) },
    [missing, draft.dataset_id, draft.query],
  )
  const question = useDebounced(asked, 250)
  const answer = useQuery<ItemAnswer>({
    queryKey: [
      'figures',
      `draft:${code}`,
      question ? JSON.stringify([question.dataset_id, question.query]) : '',
    ],
    queryFn: async () => {
      if (!question) return { error: 'BROKEN' }
      const { results } = await ds.askMany(code, [{ key: 'grafik', ...question }])
      return results.grafik ?? { error: 'BROKEN' }
    },
    enabled: question !== null,
    placeholderData: keepPreviousData,
    staleTime: 5 * 60_000,
  })
  const result = hasFigures(answer.data) ? answer.data : null
  const [tab, setTab] = useState('isi')
  const suggestion = suggestedTitle(t, fields, draft.query, 'id')
  const shownTitle =
    (locale === 'en' && draft.title_en.trim()) ||
    draft.title.trim() ||
    suggestedTitle(t, fields, draft.query, locale) ||
    t('editor.new.WORKSHEET')

  return (
    <EditorShell
      kind="WORKSHEET"
      detail={detail}
      editor={editor}
      title={draft.title}
      suggestion={suggestion}
      onTitle={(text) => change((now) => ({ ...now, title: text }), 'title')}
      canSave={!missing && (editor.dirty || !detail)}
      missing={missing && missing !== 'dataset' ? t(`editor.missing.${missing}`) : null}
      onReload={onReload}
    >
      <div className="grid items-start gap-5 lg:grid-cols-[25rem_minmax(0,1fr)]">
        <div className="order-2 min-w-0 lg:order-1">
          {datasets.isPending || (datasetId && schema.isPending) ? (
            <LoadingState rows={8} />
          ) : datasets.isError ? (
            <ErrorState error={datasets.error} onRetry={() => void datasets.refetch()} />
          ) : schema.isError ? (
            <ErrorState error={schema.error} onRetry={() => void schema.refetch()} />
          ) : (
            <Tabs
              label={t('editor.settings')}
              active={tab}
              onChange={setTab}
              tabs={[
                {
                  id: 'isi',
                  label: t('editor.tab.content'),
                  content: (
                    <PanelCard>
                      <DataPanel
                        draft={draft}
                        datasets={datasets.data}
                        schema={schema.data}
                        fields={fields}
                        onDataset={(dataset) =>
                          change((now) => ({
                            ...now,
                            dataset_id: dataset || null,
                            query: EMPTY_QUERY,
                          }))
                        }
                        onDraft={change}
                      />
                    </PanelCard>
                  ),
                },
                {
                  id: 'tampilan',
                  label: t('editor.tab.look'),
                  content: (
                    <PanelCard>
                      <StylePanel
                        draft={draft}
                        result={result}
                        fields={fields}
                        onStyle={(next, step) =>
                          change((now) => ({ ...now, style: next(now.style) }), step)
                        }
                      />
                    </PanelCard>
                  ),
                },
                {
                  id: 'teks',
                  label: t('editor.tab.words'),
                  content: (
                    <PanelCard>
                      <TextPanel draft={draft} suggestion={suggestion} onDraft={change} />
                    </PanelCard>
                  ),
                },
              ]}
            />
          )}
        </div>
        <div className="order-1 min-w-0 lg:sticky lg:top-[calc(8.5rem+1px)] lg:order-2">
          <Preview draft={draft} title={shownTitle} schema={schema.data} answer={answer} />
        </div>
      </div>
    </EditorShell>
  )
}

function PanelCard({ children }: { children: ReactNode }) {
  return <div className="rounded-2xl border border-line bg-surface shadow-xs">{children}</div>
}
