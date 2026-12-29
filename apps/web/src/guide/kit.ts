import {
  AGGREGATIONS,
  CALCULATIONS,
  CHART_TYPES,
  CONTENT_FILE_FORMAT,
  CONTENT_FILE_VERSION,
  FILTER_CONTROLS,
  PALETTES,
  contentFileJsonSchemas,
  fileKeyOf,
  formatDay,
  formatWib,
  type Aggregation,
  type ContentFile,
  type DatasetDetail,
  type DatasetFieldDto,
  type Locale,
} from '@dashboard/shared'
import type { TFunction } from 'i18next'
import { FUNCTIONS, functionPattern } from '../data/fields'
import { NEEDS } from '../editor/worksheet/model'
import { inLocale } from '../i18n/use-locale'

/**
 * The guide's kit: Markdown files that tell an assistant everything it needs to write a file
 * that "Impor dari Berkas" takes: the datasets of one workspace (names, columns, rules, never
 * a row of data), the shape of the file with an example made from those datasets, and the
 * rules of the house style. The fixed texts live in the locale folders (kit/*.md).
 */

export const KIT_PARTS = ['start', 'data', 'format', 'charts', 'look', 'check'] as const
export type KitPart = (typeof KIT_PARTS)[number]
/** The fixed text of each file of the kit, and its file name, in one language. */
export type KitTexts = Record<KitPart, { name: string; text: string }>

export interface KitInput {
  locale: Locale
  workspace: { code: string; name: string }
  /** Every dataset of the workspace; the kit keeps the ready ones. */
  datasets: readonly DatasetDetail[]
  made: Date
  version: string
}

export interface KitFile {
  name: string
  text: string
}

/** The kit names its texts by parts of a key, which i18next's key types cannot follow. */
type Say = (key: string, values?: Record<string, unknown>) => string
const loose = (t: TFunction): Say => t as unknown as Say

const NONE = '–'
const code = (text: string) => `\`${text.replace(/`/g, "'")}\``
/** A cell of a Markdown table stays one cell: no line breaks, no column marks. */
const cell = (text: string | null | undefined) =>
  text ? text.replace(/\s*\n\s*/g, ' ').replace(/\|/g, '\\|') : NONE

function table(head: string[], rows: string[][]): string {
  return [
    `| ${head.join(' | ')} |`,
    `| ${head.map(() => '---').join(' | ')} |`,
    ...rows.map((row) => `| ${row.join(' | ')} |`),
  ].join('\n')
}

/** Fills {{name}} marks; a mark without a value is left as it is, so a test can find it. */
const fill = (text: string, values: Record<string, string>) =>
  text.replace(/\{\{(\w+)\}\}/g, (mark, name: string) => values[name] ?? mark)

const ready = (datasets: readonly DatasetDetail[]) =>
  datasets
    .filter((dataset) => dataset.status_code === 'READY')
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name, 'id'))

const shown = (dataset: DatasetDetail) => dataset.fields.filter((field) => !field.is_hidden)

/** Keys of the datasets in a file, unique, as an export would write them. */
function datasetKeys(datasets: readonly DatasetDetail[]): Map<string, string> {
  const keys = new Map<string, string>()
  const taken = new Set<string>()
  for (const dataset of datasets) {
    const base = fileKeyOf(dataset.name, 'data')
    let key = base
    for (let n = 2; taken.has(key); n += 1) key = `${base}-${n}`
    taken.add(key)
    keys.set(dataset.id, key)
  }
  return keys
}

// ---------------------------------------------------------------------------- 01 data

function datasetPart(
  t: Say,
  locale: Locale,
  dataset: DatasetDetail,
  keys: Map<string, string>,
): string {
  const k = (key: string) => t(`guide.team.kit.${key}`)
  const fields = shown(dataset)
  const links = dataset.relations.flatMap((relation) => {
    const mine = relation.left_dataset.id === dataset.id
    const other = mine ? relation.right_dataset : relation.left_dataset
    const otherKey = keys.get(other.id)
    if (!otherKey) return []
    const [here, there] = mine
      ? [relation.left_field, relation.right_field]
      : [relation.right_field, relation.left_field]
    return [
      t('guide.team.kit.link', {
        dataset: code(otherKey),
        name: other.name,
        here: code(here),
        there: code(there),
      }),
    ]
  })
  const people = dataset.is_people
    ? dataset.exact_people
      ? t('guide.team.kit.peopleExact')
      : t('guide.team.kit.peopleMasked', { count: dataset.min_cell_size })
    : t('guide.team.kit.peopleNo')
  const facts = [
    `- ${k('key')}: ${code(keys.get(dataset.id) ?? 'data')}`,
    `- ${k('name')} (${code('name')}): ${code(dataset.name)}`,
    `- ${k('nameEn')}: ${dataset.name_en ?? NONE}`,
    `- ${k('sourceKind')} (${code('source_kind')}): ${code(dataset.source_kind)}`,
    `- ${k('description')}: ${cell(dataset.description)}`,
    `- ${k('source')}: ${cell(inLocale(locale, dataset.source_label, dataset.source_label_en))}`,
    `- ${k('asOf')}: ${dataset.stamp.as_of ? formatDay(dataset.stamp.as_of, locale, true) : NONE}`,
    `- ${k('classification')}: ${t(`guide.team.kit.class.${dataset.classification_code}`)}`,
    `- ${k('people')}: ${people}`,
    ...(links.length > 0 ? [`- ${k('links')}: ${links.join('; ')}`] : []),
  ]
  const rows = fields.map((field) => [
    code(field.field_key),
    cell(field.label),
    cell(field.label_en),
    code(field.data_type),
    `${t(`guide.team.kit.role.${field.field_role}`)} (${code(field.field_role)})`,
    field.default_aggregation === 'NONE' ? NONE : code(field.default_aggregation),
    fieldNote(t, locale, field),
  ])
  return [
    `## ${dataset.name}`,
    '',
    ...facts,
    '',
    rows.length > 0
      ? table(
          [
            k('colKey'),
            k('colLabel'),
            k('colLabelEn'),
            k('colType'),
            k('colRole'),
            k('colAgg'),
            k('colNote'),
          ],
          rows,
        )
      : t('guide.team.kit.noFields'),
  ].join('\n')
}

function fieldNote(t: Say, locale: Locale, field: DatasetFieldDto): string {
  const parts = [
    inLocale(locale, field.description ?? '', field.description_en) || null,
    field.formula ? t('guide.team.kit.formula', { formula: code(field.formula) }) : null,
  ].filter((part): part is string => Boolean(part))
  return parts.length > 0 ? cell(parts.join(' ')) : NONE
}

// ---------------------------------------------------------------------------- 02 example

/** A measure that reads well for any dataset: its first figure, or the number of rows. */
function firstMeasure(dataset: DatasetDetail): { field: string | null; agg: Aggregation } {
  const field = shown(dataset).find(
    (one) =>
      one.field_role === 'MEASURE' &&
      (one.data_type === 'INTEGER' || one.data_type === 'DECIMAL') &&
      !one.formula,
  )
  if (!field) return { field: null, agg: 'COUNT' }
  const agg = field.default_aggregation
  // About people there is no smallest or largest value; a sum always fits.
  const fits = agg !== 'NONE' && !(dataset.is_people && (agg === 'MIN' || agg === 'MAX'))
  return { field: field.field_key, agg: fits ? agg : 'SUM' }
}

/**
 * A small dashboard from the first ready dataset that has a text category: a filter, a key
 * figure, the ten largest members and, with a date, the trend. Made from the workspace's own
 * datasets, so it imports as it is.
 */
export function kitExample(
  tf: TFunction,
  datasets: readonly DatasetDetail[],
): { file: ContentFile; dataset: DatasetDetail } | null {
  const t = loose(tf)
  const list = ready(datasets)
  const keys = datasetKeys(list)
  const dataset = list.find((one) =>
    shown(one).some((field) => field.field_role === 'DIMENSION' && field.data_type === 'TEXT'),
  )
  if (!dataset) return null
  const key = keys.get(dataset.id) ?? 'data'
  const fields = shown(dataset)
  const dim = fields.find((f) => f.field_role === 'DIMENSION' && f.data_type === 'TEXT')
  if (!dim) return null
  const date = fields.find(
    (f) => f.field_role === 'DIMENSION' && (f.data_type === 'DATE' || f.data_type === 'DATETIME'),
  )
  const measure = firstMeasure(dataset)
  const figure = measure.field ? fields.find((f) => f.field_key === measure.field) : undefined
  const used = [dim, date, figure].filter((f): f is DatasetFieldDto => Boolean(f))
  // A file holds both languages, whichever one the screen is in.
  const id = (key: string, values: Record<string, string> = {}) =>
    t(`guide.team.kit.example.${key}`, { ...values, lng: 'id' })
  const en = (key: string, values: Record<string, string> = {}) =>
    t(`guide.team.kit.example.${key}`, { ...values, lng: 'en' })
  const what = figure ? figure.label : id('rows')
  const whatEn = figure ? (figure.label_en ?? figure.label) : en('rows')
  const worksheets: Record<string, Record<string, unknown>> = {
    total: {
      title: id('total', { what }),
      title_en: en('total', { what: whatEn }),
      dataset_id: key,
      chart_type: 'KPI',
      query: { measures: [measure] },
      style: {},
    },
    teratas: {
      title: id('top', { by: dim.label }),
      title_en: en('top', { by: dim.label_en ?? dim.label }),
      dataset_id: key,
      chart_type: 'BAR_HORIZONTAL',
      query: {
        dims: [{ field: dim.field_key }],
        measures: [measure],
        sort: { by: 'VALUE', dir: 'DESC' },
        limit: { count: 10 },
      },
      style: {},
    },
  }
  if (date) {
    worksheets.tren = {
      title: id('trend', { what }),
      title_en: en('trend', { what: whatEn }),
      dataset_id: key,
      chart_type: 'LINE',
      query: { dims: [{ field: date.field_key, grain: 'AUTO' }], measures: [measure] },
      style: {},
    }
  }
  const box = (x: number, y: number, w: number, h: number) => ({ lg: { x, y, w, h } })
  const items = [
    {
      type: 'FILTER',
      worksheet_id: null,
      file_id: null,
      config: {
        key: 'filter-kategori',
        title: dim.label,
        title_en: dim.label_en ?? dim.label,
        control: 'SELECT',
        multiple: true,
        targets: [{ dataset: key, field: dim.field_key }],
      },
      layout: box(0, 0, 3, 2),
    },
    {
      type: 'WORKSHEET',
      worksheet_id: 'total',
      file_id: null,
      config: { key: 'kartu-total' },
      layout: box(0, 2, 3, 4),
    },
    {
      type: 'WORKSHEET',
      worksheet_id: 'teratas',
      file_id: null,
      config: { key: 'grafik-teratas', click: true },
      layout: box(3, 2, date ? 5 : 9, 9),
    },
    ...(date
      ? [
          {
            type: 'WORKSHEET',
            worksheet_id: 'tren',
            file_id: null,
            config: { key: 'grafik-tren' },
            layout: box(8, 2, 4, 9),
          },
        ]
      : []),
  ]
  const file = {
    format: CONTENT_FILE_FORMAT,
    version: CONTENT_FILE_VERSION,
    kind: 'DASHBOARD',
    root: 'contoh-dashboard',
    exported_at: null,
    datasets: {
      [key]: {
        name: dataset.name,
        name_en: dataset.name_en,
        source_kind: dataset.source_kind,
        table: null,
        fields: Object.fromEntries(
          used.map((field) => [
            field.field_key,
            {
              label: field.label,
              label_en: field.label_en,
              type: field.data_type,
              role: field.field_role,
            },
          ]),
        ),
      },
    },
    worksheets,
    dashboards: {
      'contoh-dashboard': {
        title: id('title', { name: dataset.name }),
        title_en: en('title', { name: dataset.name_en ?? dataset.name }),
        description: null,
        description_en: null,
        theme: { palette: 'PASKER' },
        pages: [
          {
            key: 'ringkasan',
            title: id('page'),
            title_en: en('page'),
            items,
          },
        ],
      },
    },
    stories: {},
    pictures: {},
  } as ContentFile
  return { file, dataset }
}

// ---------------------------------------------------------------------------- 03 and 04

function chartTypes(t: Say): string {
  const k = (key: string) => t(`guide.team.kit.${key}`)
  const range = ([least, most]: readonly [number, number]) =>
    least === most ? String(least) : `${least}–${most}`
  return table(
    [k('colCode'), k('colName'), k('colWhen'), k('colDims'), k('colSeries'), k('colMeasures')],
    CHART_TYPES.map((type) => [
      code(type),
      t(`chart.types.${type}`),
      cell(t(`chart.typeHint.${type}`)),
      range(NEEDS[type].dims),
      t(`guide.team.kit.series.${NEEDS[type].series}`),
      range(NEEDS[type].measures),
    ]),
  )
}

const named = (t: Say, list: readonly string[], prefix: string) =>
  table(
    [t('guide.team.kit.colCode'), t('guide.team.kit.colName')],
    list.map((item) => [code(item), t(`${prefix}.${item}`)]),
  )

function functions(t: Say, locale: Locale): string {
  const k = (key: string) => t(`guide.team.kit.${key}`)
  return table(
    [k('colFunction'), k('colPattern'), k('colUse')],
    FUNCTIONS.map((fn) => [
      code(fn),
      code(functionPattern(fn, locale)),
      cell(t(`data.functions.${fn}`)),
    ]),
  )
}

// ---------------------------------------------------------------------------- the kit

export function makeKit(tf: TFunction, texts: KitTexts, input: KitInput): KitFile[] {
  const t = loose(tf)
  const { locale } = input
  const list = ready(input.datasets)
  const keys = datasetKeys(list)
  const example = kitExample(tf, input.datasets)
  const schemas = contentFileJsonSchemas(t('guide.team.kit.refNote'))
  const json = (value: unknown) => JSON.stringify(value, null, 2)
  const common = {
    workspace: input.workspace.name,
    code: input.workspace.code,
    date: formatWib(input.made.toISOString(), locale),
    version: input.version,
  }
  const values: Record<KitPart, Record<string, string>> = {
    start: { prompt: t('guide.team.promptText') },
    data: {
      datasets:
        list.length > 0
          ? list.map((dataset) => datasetPart(t, locale, dataset, keys)).join('\n\n')
          : t('guide.team.kit.noDatasets'),
    },
    format: {
      exampleNote: example
        ? t('guide.team.kit.exampleNote', { name: example.dataset.name })
        : t('guide.team.kit.noExample'),
      example: example ? `\`\`\`json\n${json(example.file)}\n\`\`\`` : '',
      worksheetSchema: json(schemas.worksheet),
      dashboardSchema: json(schemas.dashboard),
      storySchema: json(schemas.story),
    },
    charts: {
      chartTypes: chartTypes(t),
      aggregations: named(t, AGGREGATIONS, 'editor.agg'),
      calculations: named(t, CALCULATIONS, 'editor.calc'),
      controls: named(t, FILTER_CONTROLS, 'editor.filterItem.controls'),
      functions: functions(t, locale),
    },
    look: { palettes: named(t, PALETTES, 'editor.palette') },
    check: {
      checklist: (t('guide.topic.checklist.facts', { returnObjects: true }) as unknown as string[])
        .map((item) => `- [ ] ${item}`)
        .join('\n'),
    },
  }
  return KIT_PARTS.map((part) => ({
    name: texts[part].name,
    text: `${fill(texts[part].text, { ...common, ...values[part] }).trimEnd()}\n`,
  }))
}

/** The whole kit as one file, for an assistant that takes a single attachment. */
export function joinKit(files: readonly KitFile[]): string {
  return `${files
    .map((file) => `<!-- ${file.name} -->\n\n${file.text.trimEnd()}`)
    .join('\n\n---\n\n')}\n`
}

/** "paket-ai-pusat-pasar-kerja": a file name every computer accepts. */
export const kitFileName = (prefix: string, code: string) =>
  `${prefix}-${
    code
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'ruang'
  }`
