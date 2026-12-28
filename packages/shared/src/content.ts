import { z } from 'zod'
import type { IdString } from './api.js'
import {
  DATE_GRAINS,
  FILTER_CONTROLS,
  ITEM_TYPES,
  PUBLIC_ROW_LIMITS,
  type Aggregation,
  type ChartType,
  type Classification,
  type FieldRole,
  type FieldType,
} from './enums.js'
import type { NumberFormat } from './format.js'
import type { FormulaNode } from './formula.js'
import { idString, memberSchema, type ChartQuery } from './query.js'

/**
 * Colour families. Every one is checked for contrast on light and dark backgrounds. The first
 * seven are the first release's; the rest came on 23 December 2026, when the owner asked for
 * many more than blue and teal. New names go at the end: saved dashboards keep their name.
 */
export const PALETTES = [
  'PASKER',
  'OCEAN',
  'TEAL',
  'NAVY',
  'SUNRISE',
  'GREEN',
  'PURPLE',
  'MAROON',
  'BRICK',
  'GOLD',
  'SOGAN',
  'OLIVE',
  'EMERALD',
  'PINK',
  'VIOLET',
  'MAGENTA',
  'SLATE',
  'STEEL',
  'CHARCOAL',
  'RED',
  'ROSE',
  'PINE',
  'SAND',
] as const
export type PaletteName = (typeof PALETTES)[number]

/** Cards of a dashboard: white, or softly tinted with the first colour of the palette. */
export const CARD_LOOKS = ['PLAIN', 'TINTED'] as const
export type CardLook = (typeof CARD_LOOKS)[number]

const text = (max: number) => z.string().trim().max(max)
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/)
/** Stable name of a page, item or slide inside its dashboard; references use it. */
export const keySchema = z.string().regex(/^[a-z0-9-]{1,40}$/)

/** Colours an editor may pick for the members of one chart; a style stays small. */
export const MOST_MEMBER_COLORS = 100

/** How a province map is drawn: real borders, or one equal square per province. */
export const MAP_SHAPES = ['REGIONS', 'TILES'] as const
export type MapShape = (typeof MAP_SHAPES)[number]

/** What a map colours: the 38 provinces, or the regencies and cities (kabupaten/kota). */
export const MAP_LEVELS = ['PROVINCE', 'REGENCY'] as const
export type MapLevel = (typeof MAP_LEVELS)[number]

/** How one chart looks. Everything is optional: left out = the house style. */
export const chartStyleSchema = z
  .object({
    palette: z.enum(PALETTES).optional(),
    /** One colour for a single series: every bar, the line, the dots. */
    color: hex.optional(),
    /**
     * Colours per member, in this chart only: a category, a slice, a box, or a member of the
     * split. Members without one follow the palette, and keep that colour on the whole page.
     */
    colors: z
      .record(z.string().max(500), hex)
      .refine((colors) => Object.keys(colors).length <= MOST_MEMBER_COLORS, 'Too many colours')
      .optional(),
    /** Colours of the figures side by side, in their order; null keeps the palette's. */
    measure_colors: z.array(hex.nullable()).max(12).optional(),
    labels: z.boolean().optional(),
    /**
     * Figures on the marks, per figure side by side (bars with a line, several bars or lines),
     * in their order; null follows `labels`. A chart of one figure has only `labels`.
     */
    measure_labels: z.array(z.boolean().nullable()).max(12).optional(),
    /**
     * "Lihat Semua" under a chart that keeps only its largest members: the whole list in a
     * table. Left out = on whenever the list was cut.
     */
    see_all: z.boolean().optional(),
    legend: z.enum(['AUTO', 'TOP', 'BOTTOM', 'NONE']).optional(),
    stack: z.enum(['NONE', 'STACK', 'PERCENT']).optional(),
    smooth: z.boolean().optional(),
    /** Start the value axis at zero (always on for bars). */
    zero: z.boolean().optional(),
    grid: z.boolean().optional(),
    axis_title: text(60).optional(),
    axis_title_en: text(60).optional(),
    reference: z
      .object({ value: z.number(), label: text(60).optional(), label_en: text(60).optional() })
      .strict()
      .optional(),
    kpi: z
      .object({
        /** TOTAL = the whole selection; LAST = the newest period of the first dimension. */
        value: z.enum(['TOTAL', 'LAST']).optional(),
        compare: z.boolean().optional(),
        spark: z.boolean().optional(),
        icon: text(40).optional(),
        /** Whether more is good, bad, or neither (colour of the change). */
        good: z.enum(['UP', 'DOWN', 'NONE']).optional(),
      })
      .strict()
      .optional(),
    table: z
      .object({
        totals: z.boolean().optional(),
        bars: z.boolean().optional(),
        page_size: z.number().int().min(5).max(100).optional(),
      })
      .strict()
      .optional(),
    donut: z
      .object({ center: z.enum(['TOTAL', 'NONE']).optional(), pie: z.boolean().optional() })
      .strict()
      .optional(),
    /** Left out = REGIONS: charts saved before the choice existed get the real map. */
    map_shape: z.enum(MAP_SHAPES).optional(),
    /** Left out = decided by the names in the data, as for charts saved before the choice. */
    map_level: z.enum(MAP_LEVELS).optional(),
  })
  .strict()
export type ChartStyle = z.infer<typeof chartStyleSchema>

const box = z
  .object({
    x: z.number().int().min(0).max(11),
    y: z.number().int().min(0).max(2000),
    w: z.number().int().min(1).max(12),
    h: z.number().int().min(1).max(60),
  })
  .strict()
export type Box = z.infer<typeof box>

/** Places on the canvas: laptop, tablet, phone. Tablet and phone follow by themselves. */
export const layoutSchema = z
  .object({ lg: box, md: box.optional(), sm: box.optional() })
  .strict()
  .refine((v) => v.lg.x + v.lg.w <= 12, 'Wider than the canvas')
export type ItemLayout = z.infer<typeof layoutSchema>

export const filterTargetSchema = z
  .object({ dataset: idString, field: idString, grain: z.enum(DATE_GRAINS).optional() })
  .strict()

export const filterValueSchema = z
  .object({
    values: z.array(memberSchema).max(500).optional(),
    from: z.string().max(20).nullable().optional(),
    to: z.string().max(20).nullable().optional(),
  })
  .strict()
export type FilterValue = z.infer<typeof filterValueSchema>

/** What a figure in a sentence shows of its chart. */
export const TEXT_FIGURE_SHOWS = ['VALUE', 'CHANGE', 'TOP_NAME', 'TOP_VALUE'] as const
export type TextFigureShow = (typeof TEXT_FIGURE_SHOWS)[number]

/** Figures one text may hold; each is one more question when the page opens. */
export const MOST_TEXT_FIGURES = 20

/**
 * A figure inside a text, worked out from a chart of the workspace under the page's filters,
 * exactly as that chart would be. The text marks its place with `{angka-<id>}`. The id never
 * changes, so removing one figure leaves the marks of the others in place.
 */
export const textFigureSchema = z
  .object({
    id: z.number().int().min(1).max(99),
    worksheet_id: idString,
    show: z.enum(TEXT_FIGURE_SHOWS),
  })
  .strict()
export type TextFigure = z.infer<typeof textFigureSchema>

/** One column and its direction, such as the newest ads first. */
export const rowOrderSchema = z.object({ field: idString, dir: z.enum(['ASC', 'DESC']) }).strict()
export type RowOrder = z.infer<typeof rowOrderSchema>

/** What figures are asked for: a thing on a page, or one figure of a text ("teks~1"). */
export const askKeySchema = z.string().regex(/^[a-z0-9-]{1,40}(~[1-9][0-9]?)?$/)

/**
 * Settings of one thing on the canvas. One shape for every kind keeps old dashboards valid:
 * a kind only reads the settings it knows.
 */
export const itemConfigSchema = z
  .object({
    key: keySchema,
    /** Worksheet: own heading instead of the chart's, or none. */
    title: text(200).optional(),
    title_en: text(200).optional(),
    show_title: z.boolean().optional(),
    frame: z.boolean().optional(),
    /** Clicking a bar filters the rest of the page. */
    click: z.boolean().optional(),
    /** Filter. */
    control: z.enum(FILTER_CONTROLS).optional(),
    targets: z.array(filterTargetSchema).max(20).optional(),
    multiple: z.boolean().optional(),
    default: filterValueSchema.optional(),
    /** Only offer members that exist under the other filters. */
    cascade: z.boolean().optional(),
    all_pages: z.boolean().optional(),
    /**
     * Readers choose under this filter whether TANGGAL_ACUAN() is the date of the data or today,
     * for every chart and table of the page ("Dihitung per", owner, 28 December 2026).
     */
    reference_choice: z.boolean().optional(),
    exclude: z.array(keySchema).max(100).optional(),
    /** Text. */
    text: text(5000).optional(),
    text_en: text(5000).optional(),
    /** Figures in the text, each at its `{angka-<id>}`. */
    figures: z.array(textFigureSchema).max(MOST_TEXT_FIGURES).optional(),
    align: z.enum(['LEFT', 'CENTER', 'RIGHT']).optional(),
    tone: z.enum(['PLAIN', 'SOFT', 'BRAND']).optional(),
    /**
     * Framed things (chart, filter, table, soft text): the colour of this card's tint, so cards
     * can form sections. Null or left out follows the dashboard ("Warna Kartu").
     */
    tint: hex.nullable().optional(),
    /**
     * Button and solid text: the colour of its fill. Null or left out follows the dashboard's
     * colours; its letters turn white or dark by themselves, whichever reads better.
     */
    color: hex.nullable().optional(),
    /** Picture. */
    alt: text(300).optional(),
    alt_en: text(300).optional(),
    fit: z.enum(['CONTAIN', 'COVER']).optional(),
    /** Button. */
    action: z.enum(['LINK', 'PAGE', 'RESET', 'DOWNLOAD']).optional(),
    url: z
      .string()
      .trim()
      .max(500)
      .refine((v) => v === '' || /^https?:\/\/[^\s]+$/i.test(v), 'Not a web address')
      .optional(),
    page: keySchema.optional(),
    /** Detail rows: the dataset and the columns shown, in order (none = every shown column). */
    dataset: idString.optional(),
    columns: z.array(idString).max(60).optional(),
    /** Visitors of the public page see the rows too; never for rows about people. */
    public_rows: z.boolean().optional(),
    /** Rows a visitor may page through, from the top. Left out = DEFAULT_PUBLIC_ROWS. */
    public_limit: z
      .number()
      .int()
      .refine((n) => (PUBLIC_ROW_LIMITS as readonly number[]).includes(n), 'Not a row limit')
      .optional(),
    /** The columns of the table a visitor sees. Left out = all of them; members see all. */
    public_columns: z.array(idString).min(1).max(60).optional(),
    /** Visitors may search and sort the table. Left out = yes, as before the choice. */
    public_search: z.boolean().optional(),
    /** The order the rows come in until a reader sorts them. Left out = the data's own. */
    order: rowOrderSchema.optional(),
    /** A column of web addresses, shown as a link to the original ad. */
    link_column: idString.optional(),
  })
  .strict()
export type ItemConfig = z.infer<typeof itemConfigSchema>

export const canvasItemSchema = z
  .object({
    type: z.enum(ITEM_TYPES),
    worksheet_id: idString.nullable().default(null),
    file_id: idString.nullable().default(null),
    config: itemConfigSchema,
    layout: layoutSchema,
  })
  .strict()
  .superRefine((item, ctx) => {
    if (item.type === 'WORKSHEET' && !item.worksheet_id)
      ctx.addIssue({ code: 'custom', path: ['worksheet_id'], message: 'Choose a chart' })
    if (item.type === 'FILTER' && !item.config.targets?.length)
      ctx.addIssue({ code: 'custom', path: ['config', 'targets'], message: 'Choose a field' })
    if (item.type === 'IMAGE' && !item.file_id)
      ctx.addIssue({ code: 'custom', path: ['file_id'], message: 'Choose a picture' })
    if (item.type === 'ROWS' && !item.config.dataset)
      ctx.addIssue({ code: 'custom', path: ['config', 'dataset'], message: 'Choose a dataset' })
    const figures = (item.config.figures ?? []).map((figure) => figure.id)
    if (new Set(figures).size !== figures.length)
      ctx.addIssue({ code: 'custom', path: ['config', 'figures'], message: 'Figure used twice' })
  })
export type CanvasItem = z.infer<typeof canvasItemSchema>

export const canvasPageSchema = z
  .object({
    key: keySchema,
    title: text(120).min(1),
    title_en: text(120).nullable().default(null),
    items: z.array(canvasItemSchema).max(80),
  })
  .strict()
export type CanvasPage = z.infer<typeof canvasPageSchema>

export const dashboardThemeSchema = z
  .object({
    palette: z.enum(PALETTES).optional(),
    header: z.enum(['BANNER', 'PLAIN', 'NONE']).optional(),
    /**
     * SOFT: a soft ground in the palette's colour, or in `background_color` when one is
     * chosen. PLAIN: no ground of its own (white, and see-through in an embed).
     */
    background: z.enum(['SOFT', 'PLAIN']).optional(),
    /** A soft ground chosen by hand; null or left out follows the palette. */
    background_color: hex.nullable().optional(),
    /**
     * The sources under the dashboard. Left out = shown. Hidden only by choice (owner, 23
     * December 2026); downloaded files and "Lihat Semua" keep their sources regardless.
     */
    sources: z.boolean().optional(),
    /** The Kemnaker and Pasker ID logos on a white plate in the banner. Left out = off. */
    logos: z.boolean().optional(),
    /** Left out = PLAIN: dashboards saved before the choice keep their white cards. */
    cards: z.enum(CARD_LOOKS).optional(),
  })
  .strict()
export type DashboardTheme = z.infer<typeof dashboardThemeSchema>

export const dashboardInteractionSchema = z
  .object({
    /** "Putar": step through the members of one filter like a film. */
    play_filter: keySchema.nullable().optional(),
    play_seconds: z.number().min(0.5).max(10).optional(),
  })
  .strict()
export type DashboardInteraction = z.infer<typeof dashboardInteractionSchema>

// ---------------------------------------------------------------------------- runtime

export const dashboardStateSchema = z
  .object({
    page: keySchema.optional(),
    filters: z.record(keySchema, filterValueSchema).default({}),
    /** Clicked members per chart. */
    clicks: z
      .record(
        keySchema,
        z
          .object({
            field: idString,
            grain: z.enum(DATE_GRAINS).optional(),
            values: z.array(memberSchema).min(1).max(50),
          })
          .strict(),
      )
      .default({}),
    /** "Dihitung per: Hari Ini"; left out, TANGGAL_ACUAN() is the date of the data. */
    reference: z.literal('TODAY').optional(),
  })
  .strict()
export type DashboardState = z.infer<typeof dashboardStateSchema>

// ---------------------------------------------------------------------------- bundles

/**
 * A bundle is one saved version, complete in itself: everything needed to draw it except the
 * figures. Published pages are drawn from a bundle, so later edits never leak out.
 */
export interface BundleField {
  id: IdString
  dataset_id: IdString
  key: string
  label: string
  label_en: string | null
  type: FieldType
  role: FieldRole
  aggregation: Aggregation | 'NONE'
  format: NumberFormat
  description: string | null
  description_en: string | null
  /**
   * Visitors read the description too. Missing in versions saved before 0.6.0, whose public
   * pages therefore keep their descriptions to editors.
   */
  description_public?: boolean
  /** The formula of a calculated field in words an editor typed; never sent to visitors. */
  formula_text?: string | null
  /** A calculated field as it was when this version was saved; stays on the server. */
  formula?: { node: FormulaNode; aggregate: boolean } | null
}

export interface BundleDataset {
  id: IdString
  name: string
  name_en: string | null
  source_label: string
  source_label_en: string | null
  classification: Classification
  fields: Record<IdString, BundleField>
}

export interface BundleWorksheet {
  id: IdString
  dataset_id: IdString
  title: string
  title_en: string | null
  subtitle: string | null
  subtitle_en: string | null
  note: string | null
  note_en: string | null
  chart_type: ChartType
  query: ChartQuery
  style: ChartStyle
}

export interface DashboardBundle {
  kind: 'DASHBOARD'
  title: string
  title_en: string | null
  description: string | null
  description_en: string | null
  banner_file_id: IdString | null
  theme: DashboardTheme
  interaction: DashboardInteraction
  pages: CanvasPage[]
  worksheets: Record<IdString, BundleWorksheet>
  datasets: Record<IdString, BundleDataset>
}

export interface WorksheetBundle {
  kind: 'WORKSHEET'
  worksheet: BundleWorksheet
  datasets: Record<IdString, BundleDataset>
}

export interface BundleSlide {
  key: string
  title: string | null
  title_en: string | null
  narrative: string | null
  narrative_en: string | null
  worksheet_id: IdString | null
  dashboard_id: IdString | null
  state: DashboardState
}

export interface StoryBundle {
  kind: 'STORY'
  title: string
  title_en: string | null
  description: string | null
  description_en: string | null
  theme: DashboardTheme
  slides: BundleSlide[]
  dashboards: Record<IdString, DashboardBundle>
  worksheets: Record<IdString, WorksheetBundle>
}

export type ContentBundle = DashboardBundle | WorksheetBundle | StoryBundle
