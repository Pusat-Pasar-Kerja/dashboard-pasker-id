import type {
  BoundQuery,
  ChartList,
  ContentKind,
  DashboardState,
  ItemConfig,
  ItemsAnswer,
  ListAnswer,
  Locale,
  QueryFilter,
  QueryResult,
  RowsPage,
} from '@dashboard/shared'
import type { DataSource } from '../services/data-source'

export type ItemAnswer = ItemsAnswer['results'][string]
export const hasFigures = (answer: ItemAnswer | undefined): answer is QueryResult =>
  Boolean(answer && !('error' in answer))
export const hasList = (answer: ListAnswer | undefined): answer is ChartList =>
  Boolean(answer && !('error' in answer))

/** What a table of detail rows asks for besides the choices of the page. */
export interface RowsAsk {
  filters: QueryFilter[]
  sort: { field: string; dir: 'ASC' | 'DESC' } | null
  page: number
  page_size: number
  reveal?: boolean
}

/** What a table chose for itself; only an unsaved draft sends it, a saved page has it already. */
export type RowsTableChoice = Pick<ItemConfig, 'columns' | 'order' | 'link_column'>

/** The dataset of a table of detail rows and the filters the page's choices make. */
export interface RowsBound {
  dataset_id: string
  filters: QueryFilter[]
  /** "Dihitung per: Hari Ini" on this page. */
  reference?: 'TODAY'
}

/** What "Lihat Semua" asks besides the chart: a search in the reader's language, and a page. */
export interface ListAsk {
  search: string
  page: number
  locale: Locale
}

/**
 * Where the figures of a dashboard come from. The same viewer is used for a draft in the
 * editor, an internal page, a public page and a slide; only the question goes elsewhere.
 */
export interface BoardSource {
  /** Part of the cache key: the place and version these figures belong to. */
  id: string
  /** The public page, a page in a workspace, or the editor's unsaved draft. */
  place: { kind: 'PUBLIC'; slug: string } | { kind: 'WORKSPACE' | 'DRAFT'; code: string }
  ask: (key: string, state: DashboardState, bound: BoundQuery) => Promise<ItemAnswer>
  /**
   * Detail rows of a table on the page. A saved page lets the server rebuild the filters from
   * its own version; a draft sends them, with the columns, order and link chosen.
   */
  rows: (
    key: string,
    state: DashboardState,
    bound: RowsBound,
    ask: RowsAsk,
    table: RowsTableChoice,
  ) => Promise<RowsPage>
  /**
   * The whole list behind a chart that keeps only its largest members. A saved page lets the
   * server rebuild the question from its own version; a draft sends it. A place without it
   * offers no "Lihat Semua".
   */
  list?: (
    key: string,
    state: DashboardState,
    bound: BoundQuery,
    ask: ListAsk,
  ) => Promise<ListAnswer>
  fileUrl: (id: string) => string
}

const PER_REQUEST = 40

interface Waiting {
  key: string
  state: DashboardState
  bound: BoundQuery
  resolve: (answer: ItemAnswer) => void
  reject: (error: unknown) => void
}

/** Charts ask one by one; what is asked at the same moment travels in one request. */
function inBatches(
  send: (list: Waiting[]) => Promise<ItemsAnswer>,
  groupOf: (question: Waiting) => string,
): BoardSource['ask'] {
  let waiting: Waiting[] = []
  const flush = () => {
    const groups = new Map<string, Waiting[]>()
    for (const question of waiting) {
      const name = groupOf(question)
      groups.set(name, [...(groups.get(name) ?? []), question])
    }
    waiting = []
    for (const group of groups.values()) {
      for (let i = 0; i < group.length; i += PER_REQUEST) {
        const part = group.slice(i, i + PER_REQUEST)
        send(part).then(
          ({ results }) => {
            for (const q of part) q.resolve(results[q.key] ?? { error: 'BROKEN' })
          },
          (error: unknown) => {
            for (const q of part) q.reject(error)
          },
        )
      }
    }
  }
  return (key, state, bound) =>
    new Promise((resolve, reject) => {
      if (waiting.length === 0) setTimeout(flush, 0)
      waiting.push({ key, state, bound, resolve, reject })
    })
}

const choices = (state: DashboardState) =>
  JSON.stringify({ filters: state.filters, clicks: state.clicks, reference: state.reference })

/** Published to the public: the server rebuilds every question from the approved version. */
export function publicSource(ds: DataSource, slug: string, slide?: string): BoardSource {
  return {
    id: `public:${slug}:${slide ?? ''}`,
    place: { kind: 'PUBLIC', slug },
    ask: inBatches(
      (list) =>
        ds.askShare(slug, {
          items: list.map((q) => q.key),
          state: (list[0] as Waiting).state,
          ...(slide && { slide }),
        }),
      (q) => choices(q.state),
    ),
    // Names and NIK are never opened on a public page.
    rows: (key, state, _bound, { reveal: _reveal, ...ask }) =>
      ds.shareRows(slug, { item: key, state, ...ask, ...(slide && { slide }) }),
    list: (key, state, _bound, ask) =>
      ds.seeAllShare(slug, { item: key, state, ...ask, ...(slide && { slide }) }),
    fileUrl: (id) => ds.shareFileUrl(slug, id),
  }
}

/** Shown inside a workspace: the server answers from the version this reader may see. */
export function contentSource(
  ds: DataSource,
  code: string,
  kind: ContentKind,
  id: string,
  slide?: string,
): BoardSource {
  return {
    id: `content:${code}:${kind}:${id}:${slide ?? ''}`,
    place: { kind: 'WORKSPACE', code },
    ask: inBatches(
      (list) =>
        ds.askContent(code, kind, id, {
          items: list.map((q) => q.key),
          state: (list[0] as Waiting).state,
          ...(slide && { slide }),
        }),
      (q) => choices(q.state),
    ),
    rows: (key, state, _bound, ask) =>
      ds.contentRows(code, kind, id, { item: key, state, ...ask, ...(slide && { slide }) }),
    list: (key, state, _bound, ask) =>
      ds.seeAllContent(code, kind, id, { item: key, state, ...ask, ...(slide && { slide }) }),
    fileUrl: (file) => ds.fileUrl(code, file),
  }
}

/** Unsaved work in an editor: the questions themselves are sent (editors only). */
export function draftSource(ds: DataSource, code: string): BoardSource {
  return {
    id: `draft:${code}`,
    place: { kind: 'DRAFT', code },
    ask: inBatches(
      (list) =>
        ds.askMany(
          code,
          list.map((q) => ({ key: q.key, dataset_id: q.bound.dataset_id, query: q.bound.query })),
        ),
      () => '',
    ),
    rows: (_key, _state, bound, ask, table) =>
      ds.getRows(code, bound.dataset_id, {
        ...ask,
        page_filters: bound.filters,
        ...(bound.reference && { reference: bound.reference }),
        ...(table.columns?.length && { columns: table.columns }),
        ...(table.order && { order: table.order }),
        ...(table.link_column && { link_column: table.link_column }),
      }),
    list: (_key, _state, bound, ask) =>
      ds.seeAllDraft(code, { dataset_id: bound.dataset_id, query: bound.query, ...ask }),
    fileUrl: (file) => ds.fileUrl(code, file),
  }
}
