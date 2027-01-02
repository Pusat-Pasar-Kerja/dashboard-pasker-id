import {
  EMPTY_STATE,
  moveBox,
  TOOLBAR_BUTTONS,
  type CanvasItem,
  type ContentDetail,
  type DashboardBundle,
  type ItemType,
} from '@dashboard/shared'
import { Laptop, LayoutDashboard, MousePointerClick, Smartphone, Tablet } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { BoardContext } from '../../board/board-context'
import { useBoardStyle } from '../../board/board-look'
import { BoardView, ItemView } from '../../board/BoardView'
import { useBoardValue } from '../../board/use-board-value'
import { firstLine } from '../../board/rich-text'
import { draftSource } from '../../board/source'
import { useBoardState } from '../../board/use-board-state'
import { Button } from '../../components/ui/Button'
import { useToast } from '../../components/ui/toast-context'
import { ContentPicker } from '../../editor/ContentPicker'
import { Segments } from '../../components/ui/Segments'
import { DashboardPanel } from '../../editor/dashboard/DashboardPanel'
import { EditCanvas } from '../../editor/dashboard/EditCanvas'
import { FieldDialog } from '../../editor/dashboard/FieldDialog'
import { ImagePicker } from '../../editor/dashboard/ImagePicker'
import { ItemPanel } from '../../editor/dashboard/ItemPanel'
import {
  addItems,
  controlsFor,
  copyItem,
  draftOfDashboard,
  emptyDashboard,
  missingInDashboard,
  needsGrain,
  partsOf,
  placeItems,
  removeItem,
  sameHeight,
  startSize,
  targetsFor,
  toBundle,
  toDashboardInput,
  usedDatasets,
  withParts,
  type DashboardDraft,
  type NewItem,
  type Parts,
} from '../../editor/dashboard/model'
import { useFreshCharts } from '../../editor/dashboard/use-fresh-charts'
import { EditorGate } from '../../editor/EditorGate'
import { EditorShell } from '../../editor/EditorShell'
import { useEditor } from '../../editor/use-editor'
import { useContentItem } from '../../hooks/content'
import { useDatasets } from '../../hooks/queries'
import { useSpace } from '../../hooks/use-space'
import { inLocale, useLocale } from '../../i18n/use-locale'
import { useDataSource } from '../../services/use-data-source'

/** Put charts, filters and words together on a canvas. */
export function DashboardEditorPage() {
  const { id = null } = useParams()
  const { code } = useSpace()
  const item = useContentItem<DashboardBundle>(code, 'DASHBOARD', id)
  const [round, setRound] = useState(0)
  return (
    <EditorGate item={id ? item : null}>
      {(detail) => (
        <DashboardEditor
          key={`${detail?.id ?? 'new'}:${round}`}
          detail={detail}
          onReload={() => void item.refetch().then(() => setRound((now) => now + 1))}
        />
      )}
    </EditorGate>
  )
}

const ready = (draft: DashboardDraft) => missingInDashboard(draft) === null
const WIDTHS = { lg: 1180, md: 768, sm: 390 } as const
type View = 'edit' | keyof typeof WIDTHS

function DashboardEditor({
  detail,
  onReload,
}: {
  detail: ContentDetail<DashboardBundle> | null
  onReload: () => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const ds = useDataSource()
  const { code } = useSpace()
  const { show } = useToast()
  const [initial] = useState<DashboardDraft>(() =>
    detail
      ? draftOfDashboard(detail.bundle)
      : emptyDashboard(t('editor.pages.name', { number: 1 })),
  )
  const [parts, setParts] = useState<Parts>(() => ({
    worksheets: detail?.bundle.worksheets ?? {},
    datasets: detail?.bundle.datasets ?? {},
  }))
  const editor = useEditor<DashboardDraft, DashboardBundle>({
    code,
    kind: 'DASHBOARD',
    detail,
    initial,
    toInput: toDashboardInput,
    ready,
  })
  const { value: draft, change } = editor
  useFreshCharts(code, draft, parts, setParts)

  const [pageKey, setPageKey] = useState(initial.pages[0]?.key ?? '')
  const [selected, setSelected] = useState<string | null>(null)
  const [view, setView] = useState<View>('edit')
  const [dialog, setDialog] = useState<'WORKSHEET' | 'FILTER' | 'IMAGE' | null>(null)
  const page = draft.pages.find((p) => p.key === pageKey) ?? draft.pages[0]
  const item = page?.items.find((i) => i.config.key === selected) ?? null

  const bundle = useMemo(() => toBundle(draft, parts), [draft, parts])
  // The canvas shows the dashboard's own colours and ground, as its readers will see them.
  const look = useBoardStyle(bundle.theme)
  const datasets = useDatasets(code)
  const stamps = useMemo(
    () => Object.fromEntries((datasets.data ?? []).map((data) => [data.id, data.stamp])),
    [datasets.data],
  )
  const source = useMemo(() => draftSource(ds, code), [ds, code])
  const { state, controls } = useBoardState(bundle, EMPTY_STATE)
  const board = useBoardValue({
    bundle,
    state: useMemo(() => ({ ...state, page: page?.key }), [state, page?.key]),
    controls,
    source,
    stamps,
    downloads: false,
  })

  const nameOf = useCallback(
    (it: CanvasItem): string => {
      const { config } = it
      if (config.title) return inLocale(locale, config.title, config.title_en)
      if (it.type === 'WORKSHEET') {
        const worksheet = it.worksheet_id ? parts.worksheets[it.worksheet_id] : undefined
        if (worksheet) return inLocale(locale, worksheet.title, worksheet.title_en)
      }
      if (it.type === 'FILTER') {
        const target = config.targets?.[0]
        const field = target && parts.datasets[target.dataset]?.fields[target.field]
        if (field) return inLocale(locale, field.label, field.label_en)
      }
      if (it.type === 'TEXT') {
        const words = firstLine(inLocale(locale, config.text ?? '', config.text_en))
        if (words) return words.length > 60 ? `${words.slice(0, 59)}…` : words
      }
      if (it.type === 'IMAGE' && config.alt) return inLocale(locale, config.alt, config.alt_en)
      if (it.type === 'ROWS') {
        const dataset = config.dataset ? parts.datasets[config.dataset] : undefined
        if (dataset) {
          return t('board.rows.title', { name: inLocale(locale, dataset.name, dataset.name_en) })
        }
      }
      return t(`editor.item.kind.${it.type}`)
    },
    [locale, parts, t],
  )

  /** Brings a new thing into view; one alone also takes the focus, for the arrow keys. */
  const showNew = (key: string | null, focus: boolean) =>
    requestAnimationFrame(() => {
      const card = document.querySelector<HTMLElement>(`[data-item="${key}"]`)
      card?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      if (focus) card?.focus({ preventScroll: true })
    })
  const insert = (list: NewItem[]) => {
    if (!page) return
    const { draft: next, keys } = addItems(draft, page.key, list)
    change(() => next)
    setView('edit')
    const last = keys.at(-1) ?? null
    setSelected(list.length === 1 ? last : null)
    showNew(last, list.length === 1)
  }
  const onAdd = (type: ItemType) => {
    if (type === 'FILTER' && usedDatasets(draft, parts).length === 0) {
      show(t('editor.add.chartFirst'), 'error')
      return
    }
    if (type === 'WORKSHEET' || type === 'FILTER' || type === 'IMAGE') {
      setDialog(type)
      return
    }
    if (type === 'ROWS') {
      // The rows of a chart's data follow the filters and clicks of the page.
      const first = usedDatasets(draft, parts)[0]
      if (!first) {
        show(t('editor.add.chartFirstRows'), 'error')
        return
      }
      insert([{ type, size: startSize(type), config: { dataset: first.id } }])
      return
    }
    insert([
      {
        type,
        size: startSize(type),
        // Each language field gets its own language, whatever language the editor works in.
        // A text keeps English empty, so English readers see the Indonesian one until it is
        // written; only an editor working in English gets the English example as well.
        config:
          type === 'TEXT'
            ? {
                text: t('editor.add.text', { lng: 'id' }),
                ...(locale === 'en' && { text_en: t('editor.add.text', { lng: 'en' }) }),
              }
            : {
                title: t('editor.add.reset', { lng: 'id' }),
                title_en: t('editor.add.reset', { lng: 'en' }),
                action: 'RESET',
              },
      },
    ])
  }

  if (!page || !board) return null
  const missing = missingInDashboard(draft)
  const canvas = (
    <BoardContext value={board}>
      <div className="rounded-2xl bg-canvas px-2 pb-1" style={look}>
        <EditCanvas
          key={page.key}
          items={page.items}
          selected={selected}
          nameOf={(it) => `${t(`editor.item.kind.${it.type}`)}: ${nameOf(it)}`}
          onSelect={setSelected}
          onPlace={(boxes) => change((now) => placeItems(now, page.key, boxes))}
          onCopy={(key) => {
            const { draft: next, keys } = copyItem(draft, page.key, key)
            change(() => next)
            setSelected(keys[0] ?? null)
            showNew(keys[0] ?? null, true)
          }}
          onRemove={(key) => {
            setSelected(null)
            change((now) => removeItem(now, key))
          }}
          empty={
            <div className="max-w-sm text-center">
              <LayoutDashboard aria-hidden="true" className="mx-auto size-10 text-brand-300" />
              <p className="mt-2 font-semibold">{t('editor.canvas.emptyTitle')}</p>
              <p className="mt-1 mb-4 text-sm text-ink-muted">{t('editor.canvas.emptyBody')}</p>
              <Button onClick={() => setDialog('WORKSHEET')}>{t('editor.canvas.addChart')}</Button>
            </div>
          }
        >
          {(it) => <ItemView item={it} />}
        </EditCanvas>
      </div>
    </BoardContext>
  )

  return (
    <EditorShell
      kind="DASHBOARD"
      detail={detail}
      editor={editor}
      title={draft.title}
      onTitle={(title) => change((now) => ({ ...now, title }), 'title')}
      canSave={!missing && (editor.dirty || !detail)}
      missing={
        missing && (editor.dirty || missing === 'page') ? t(`editor.missing.${missing}`) : null
      }
      onReload={onReload}
    >
      <div className="grid items-start gap-5 lg:grid-cols-[21rem_minmax(0,1fr)]">
        <div className="order-2 min-w-0 lg:sticky lg:top-[calc(8.5rem+1px)] lg:order-1 lg:max-h-[calc(100dvh-9.5rem)] lg:overflow-y-auto lg:pr-1">
          {item ? (
            <ItemPanel
              key={item.config.key}
              bundle={bundle}
              item={item}
              pageKey={page.key}
              name={nameOf(item)}
              parts={parts}
              onParts={setParts}
              onDraft={change}
              onSelect={setSelected}
              onPlaceWidth={(key, w) =>
                change((now) => {
                  const boxes = new Map(page.items.map((i) => [i.config.key, i.layout.lg]))
                  const box = boxes.get(key)
                  if (!box) return now
                  const to = { ...box, w, x: Math.min(box.x, 12 - w) }
                  return placeItems(now, page.key, moveBox(boxes, key, to))
                })
              }
              onPlaceHeight={(key, h) =>
                change((now) => {
                  const boxes = new Map(page.items.map((i) => [i.config.key, i.layout.lg]))
                  const box = boxes.get(key)
                  if (!box) return now
                  // Whatever stands below moves down, or closes up when the thing gets lower.
                  return placeItems(now, page.key, moveBox(boxes, key, { ...box, h }))
                })
              }
              onSameHeight={(key) => change((now) => sameHeight(now, page.key, key))}
            />
          ) : (
            <DashboardPanel
              draft={draft}
              bundle={bundle}
              pageKey={page.key}
              onPage={(key) => {
                setPageKey(key)
                setSelected(null)
              }}
              onAdd={onAdd}
              onDraft={change}
            />
          )}
        </div>
        <div className="order-1 min-w-0 space-y-3 lg:order-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="w-full max-w-md">
              <Segments
                label={t('editor.screen.title')}
                hideLabel
                value={view}
                options={[
                  { value: 'edit', label: t('editor.screen.edit'), icon: MousePointerClick },
                  { value: 'lg', label: t('editor.screen.lg'), icon: Laptop },
                  { value: 'md', label: t('editor.screen.md'), icon: Tablet },
                  { value: 'sm', label: t('editor.screen.sm'), icon: Smartphone },
                ]}
                onValue={(next) => {
                  setView(next)
                  setSelected(null)
                }}
              />
            </div>
            {view === 'edit' && draft.pages.length > 1 && (
              <nav aria-label={t('board.pages')} className="max-w-full overflow-x-auto">
                <ul className="flex gap-1 rounded-full border border-line bg-surface p-1">
                  {draft.pages.map((p) => (
                    <li key={p.key}>
                      <button
                        type="button"
                        aria-current={p.key === page.key ? 'page' : undefined}
                        onClick={() => {
                          setPageKey(p.key)
                          setSelected(null)
                        }}
                        className="inline-flex min-h-9 items-center rounded-full px-4 text-sm font-semibold whitespace-nowrap hover:bg-brand-50 pointer-coarse:min-h-11 aria-[current=page]:bg-brand-700 aria-[current=page]:text-white"
                      >
                        {inLocale(locale, p.title, p.title_en) || t('editor.pages.unnamed')}
                      </button>
                    </li>
                  ))}
                </ul>
              </nav>
            )}
          </div>
          {view === 'edit' ? (
            canvas
          ) : (
            <div
              className="mx-auto overflow-hidden rounded-2xl border border-line-strong bg-canvas p-3 shadow-sm"
              style={{ maxWidth: WIDTHS[view], ...look }}
            >
              <TryOut bundle={bundle} source={source} stamps={stamps} page={page.key} />
            </div>
          )}
        </div>
      </div>

      {dialog === 'WORKSHEET' && (
        <ContentPicker
          kinds={['WORKSHEET']}
          onClose={() => setDialog(null)}
          onPick={(charts) => {
            setDialog(null)
            setParts((now) => charts.reduce((all, c) => withParts(all, partsOf(c.bundle)), now))
            insert(
              charts.map(({ id, bundle: chart }) => ({
                type: 'WORKSHEET',
                worksheet_id: id,
                size: startSize(
                  'WORKSHEET',
                  chart.kind === 'WORKSHEET' ? chart.worksheet.chart_type : undefined,
                ),
              })),
            )
          }}
        />
      )}
      {dialog === 'FILTER' && (
        <FieldDialog
          code={code}
          datasets={usedDatasets(draft, parts)}
          onParts={setParts}
          onClose={() => setDialog(null)}
          onPick={(dataset, field) => {
            setDialog(null)
            const control = controlsFor(field)[0] ?? 'SELECT'
            insert([
              {
                type: 'FILTER',
                size: startSize('FILTER'),
                config: {
                  control,
                  targets: targetsFor(
                    usedDatasets(draft, parts),
                    dataset,
                    field,
                    needsGrain(field, control) ? 'YEAR' : undefined,
                  ),
                },
              },
            ])
          }}
        />
      )}
      {dialog === 'IMAGE' && (
        <ImagePicker
          kind="IMAGE"
          onClose={() => setDialog(null)}
          onPick={(file) => {
            setDialog(null)
            insert([
              {
                type: 'IMAGE',
                file_id: file.id,
                size: startSize('IMAGE'),
                config: {
                  ...(file.alt_text && { alt: file.alt_text }),
                  ...(file.alt_text_en && { alt_en: file.alt_text_en }),
                },
              },
            ])
          }}
        />
      )}
    </EditorShell>
  )
}

/** The unsaved dashboard, working as its readers will find it. */
function TryOut({
  bundle,
  source,
  stamps,
  page,
}: Pick<Parameters<typeof BoardView>[0], 'bundle' | 'source' | 'stamps'> & { page: string }) {
  const { state, controls } = useBoardState(bundle, { ...EMPTY_STATE, page })
  return (
    <BoardView
      bundle={bundle}
      state={state}
      controls={controls}
      source={source}
      stamps={stamps}
      toolbar={TOOLBAR_BUTTONS.filter(
        (button) =>
          button !== 'SHARE' && (button !== 'PLAY' || Boolean(bundle.interaction.play_filter)),
      )}
      downloads
      heading={2}
      bannerUrl={bundle.banner_file_id ? source.fileUrl(bundle.banner_file_id) : null}
    />
  )
}
