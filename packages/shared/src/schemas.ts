import { z } from 'zod'
import {
  askKeySchema,
  canvasPageSchema,
  chartStyleSchema,
  dashboardInteractionSchema,
  dashboardStateSchema,
  dashboardThemeSchema,
  keySchema,
  rowOrderSchema,
} from './content.js'
import {
  AGGREGATIONS,
  CHART_TYPES,
  CLASSIFICATIONS,
  COLOR_MODES,
  FIELD_ROLES,
  FIELD_TYPES,
  LOCALES,
  PUBLIC_ROW_PAGES,
  ROW_ACCESS,
  ROW_LEVELS,
  SIZING_CODES,
  FIT_CODES,
  SYSTEM_ROLES,
  TOOLBAR_BUTTONS,
  WORKSPACE_ROLES,
} from './enums.js'
import { numberFormatSchema, WHOLE_LIST } from './query.js'
import { idString, querySchema } from './query.js'
import { originSchema } from './settings.js'

/** Request validation shared by the API (authoritative) and the forms (early feedback). */
const text = (max: number) => z.string().trim().max(max)
const name = (max: number) => text(max).min(1)
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === '' ? null : value))
    .nullable()
    .optional()
const notEmpty = (value: object) => Object.keys(value).length > 0
const NOTHING = 'Nothing to update'

export const daySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((day) => !Number.isNaN(Date.parse(`${day}T00:00:00Z`)), 'Invalid date')

export const codeSchema = (max: number) =>
  z
    .string()
    .trim()
    .min(2)
    .max(max)
    .regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/, 'Use letters, numbers, dash or underscore')
    .transform((value) => value.toUpperCase())

// ---------------------------------------------------------------------------- accounts

export const emailSchema = z
  .string()
  .trim()
  .max(254)
  .pipe(z.email())
  .transform((value) => value.toLowerCase())

/** At least 8 characters (login lockout guards guessing). */
export const passwordSchema = z.string().min(8).max(128)

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
  /** 'Selalu login di perangkat ini'. */
  remember: z.boolean().default(false),
})

export const profileUpdateSchema = z
  .object({
    display_name: name(200).optional(),
    preferred_locale: z.enum(LOCALES).optional(),
  })
  .refine(notEmpty, NOTHING)

export const changePasswordSchema = z.object({
  current_password: z.string().min(1).max(128),
  new_password: passwordSchema,
})

export const adminUserCreateSchema = z.object({
  email: emailSchema,
  display_name: name(200),
  /** Omit to let the server generate a strong temporary password (returned once). */
  password: passwordSchema.optional(),
  /** NONE = an account whose role comes from its workspaces. */
  system_role: z.enum(['NONE', ...SYSTEM_ROLES]).default('NONE'),
  preferred_locale: z.enum(LOCALES).default('id'),
  /** Give a place to work at once. */
  workspace_id: idString.nullable().optional(),
  workspace_role: z.enum(WORKSPACE_ROLES).default('EDITOR'),
})

export const adminUserUpdateSchema = z
  .object({
    display_name: name(200).optional(),
    email: emailSchema.optional(),
    is_active: z.boolean().optional(),
    system_role: z.enum(['NONE', ...SYSTEM_ROLES]).optional(),
  })
  .refine(notEmpty, NOTHING)

// ---------------------------------------------------------------------------- workspaces

export const workspaceCreateSchema = z.object({
  workspace_code: codeSchema(40),
  name: name(200),
  name_en: optionalText(200),
  description: optionalText(2000),
})

export const workspaceUpdateSchema = z
  .object({
    workspace_code: codeSchema(40).optional(),
    name: name(200).optional(),
    name_en: optionalText(200),
    description: optionalText(2000),
    is_archived: z.boolean().optional(),
  })
  .refine(notEmpty, NOTHING)

export const memberAddSchema = z.object({
  user_id: idString,
  role_code: z.enum(WORKSPACE_ROLES),
})
export const memberUpdateSchema = z.object({ role_code: z.enum(WORKSPACE_ROLES) })

// ---------------------------------------------------------------------------- data

/**
 * The older way to give a source database its password: the name of a setting in the server's
 * api.env. A password typed on the website comes first and replaces it.
 */
export const secretNameSchema = z
  .string()
  .trim()
  .regex(/^SOURCE_[A-Z0-9_]{2,50}$/, 'Starts with SOURCE_, capitals, digits and underscores')

export const mariadbConfigSchema = z
  .object({
    host: z
      .string()
      .trim()
      .min(1)
      .max(253)
      .regex(/^[A-Za-z0-9._:-]+$/),
    port: z.number().int().min(1).max(65535).default(3306),
    database: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9_$-]{1,64}$/),
    user: z.string().trim().min(1).max(80),
    tls: z.boolean().default(false),
    /** Editors may use the SQL Lab with this connection. */
    allow_sql: z.boolean().default(false),
    timeout_seconds: z.number().int().min(5).max(600).default(60),
  })
  .strict()
export type MariadbConfig = z.infer<typeof mariadbConfigSchema>

/**
 * A password typed in the connection form: stored encrypted on the server and never sent back.
 * Not trimmed, because spaces belong to a password. Empty keeps the one that is stored.
 */
export const connectionPasswordSchema = z.string().max(200)

export const connectionCreateSchema = z
  .object({
    name: name(150),
    workspace_id: idString.nullable().default(null),
    config: mariadbConfigSchema,
    password: connectionPasswordSchema.default(''),
    secret_name: secretNameSchema.nullable().default(null),
  })
  .refine((input) => input.password !== '' || input.secret_name !== null, {
    path: ['password'],
    message: 'REQUIRED',
  })
export const connectionUpdateSchema = z
  .object({
    name: name(150).optional(),
    workspace_id: idString.nullable().optional(),
    config: mariadbConfigSchema.optional(),
    /** A new password; empty or left out keeps the stored one. */
    password: connectionPasswordSchema.optional(),
    /** True removes the stored password. */
    clear_password: z.boolean().optional(),
    secret_name: secretNameSchema.optional(),
    is_active: z.boolean().optional(),
  })
  .refine(notEmpty, NOTHING)
  .refine((input) => !(input.clear_password && input.password), {
    path: ['password'],
    message: 'Type a new password or remove it, not both',
  })

const identifier = z.string().regex(/^[A-Za-z0-9_$]{1,64}$/)
export const REFRESH_CHOICES = [60, 180, 360, 720, 1440, 10080, 43200] as const

export const datasetSourceSchema = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('TABLE'),
      table: identifier,
      columns: z.array(identifier).max(300).optional(),
    })
    .strict(),
  z.object({ kind: z.literal('SQL'), sql: z.string().trim().min(8).max(20_000) }).strict(),
  z
    .object({
      kind: z.literal('FILE'),
      sheet: text(100).nullable().optional(),
      header_row: z.number().int().min(1).max(50).optional(),
    })
    .strict(),
])
export type DatasetSource = z.infer<typeof datasetSourceSchema>

/** Clean-up steps, run in order every time the data is refreshed. */
export const prepStepSchema = z.discriminatedUnion('step', [
  z.object({ step: z.literal('TRIM'), field: text(64) }).strict(),
  z
    .object({ step: z.literal('CASE'), field: text(64), to: z.enum(['UPPER', 'LOWER', 'TITLE']) })
    .strict(),
  z
    .object({
      step: z.literal('REPLACE'),
      field: text(64),
      find: z.string().max(300),
      with: z.string().max(300),
      whole: z.boolean().default(true),
    })
    .strict(),
  z.object({ step: z.literal('FILL'), field: text(64), with: z.string().max(300) }).strict(),
  /** "Gabungkan Nilai": several spellings of one thing become one name; the source stays as it is. */
  z
    .object({
      step: z.literal('MERGE'),
      field: text(64),
      into: z.string().trim().min(1).max(300),
      values: z.array(z.string().max(300)).min(1).max(500),
    })
    .strict(),
  z
    .object({
      step: z.literal('KEEP'),
      field: text(64),
      op: z.enum(['IN', 'NOT_IN', 'NOT_EMPTY']),
      values: z.array(z.string().max(300)).max(200).default([]),
    })
    .strict(),
])
export type PrepStep = z.infer<typeof prepStepSchema>

export const fieldInputSchema = z
  .object({
    id: idString.optional(),
    field_key: z.string().regex(/^[a-z][a-z0-9_]{0,63}$/),
    label: name(150),
    label_en: optionalText(150),
    description: optionalText(500),
    description_en: optionalText(500),
    /** The description shows behind the (i) of public pages too (owner, 28 December 2026). */
    description_public: z.boolean().default(false),
    field_role: z.enum(FIELD_ROLES),
    data_type: z.enum(FIELD_TYPES),
    default_aggregation: z.enum(['NONE', ...AGGREGATIONS]).default('NONE'),
    formula: optionalText(2000),
    format: numberFormatSchema.nullable().optional(),
    is_hidden: z.boolean().default(false),
  })
  .strict()
export type FieldInput = z.input<typeof fieldInputSchema>

export const datasetCreateSchema = z.object({
  name: name(200),
  source_label: name(200),
  connection_id: idString.nullable().default(null),
  source: datasetSourceSchema,
  /** FILE: what the upload answered. */
  upload_id: z.uuid().optional(),
  /** Asked on purpose: data about people hides small groups. */
  is_people: z.boolean(),
  /** Column (by its key) that holds a number of people; null = one row, one person. */
  people_field_key: z.string().max(64).nullable().default(null),
  data_as_of: daySchema.nullable().optional(),
})

/** A table or column name in a source database: letters, digits and underscores only. */
export const sourceNameSchema = z.string().regex(/^[A-Za-z0-9_]{1,64}$/)

/**
 * Detail rows read straight from a table in the source database, page by page, for tables
 * too large to hold in memory. The figures of the dataset itself stay a summary.
 */
export const liveRowsSchema = z
  .object({
    table: sourceNameSchema,
    /** A column that tells the rows apart and keeps their order, e.g. no_baris. */
    key: sourceNameSchema,
    /** Columns with a name or a NIK: hidden until somebody with level 2 opens them. */
    identity: z.array(sourceNameSchema).max(10).default([]),
  })
  .strict()
export type LiveRows = z.infer<typeof liveRowsSchema>

export const datasetUpdateSchema = z
  .object({
    name: name(200).optional(),
    name_en: optionalText(200),
    description: optionalText(5000),
    source: datasetSourceSchema.optional(),
    prep_steps: z.array(prepStepSchema).max(60).optional(),
    data_producer: optionalText(200),
    source_label: name(300).optional(),
    source_label_en: optionalText(300),
    classification_code: z.enum(CLASSIFICATIONS).optional(),
    is_people: z.boolean().optional(),
    people_field_key: optionalText(64),
    min_cell_size: z.number().int().min(0).max(1000).optional(),
    exact_people: z.boolean().optional(),
    row_access_code: z.enum(ROW_ACCESS).optional(),
    mask_order: z.array(z.string().max(64)).max(20).nullable().optional(),
    live_rows: liveRowsSchema.nullable().optional(),
    drop_alert_percent: z.number().int().min(1).max(100).optional(),
    refresh_interval_minutes: z.number().int().min(15).max(43200).nullable().optional(),
    /** Daily or rarer: the time of day in WIB. */
    refresh_time: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
      .optional(),
    fields: z.array(fieldInputSchema).min(1).max(300).optional(),
  })
  .refine(notEmpty, NOTHING)

export const relationCreateSchema = z.object({
  left_dataset_id: idString,
  right_dataset_id: idString,
  left_field: z.string().max(64),
  right_field: z.string().max(64),
})

export const uploadPreviewSchema = z.object({
  sheet: text(100).nullable().optional(),
  header_row: z.number().int().min(1).max(50).nullable().optional(),
})

/** What one upload may weigh, and the rows one dataset may hold. */
export const UPLOAD_LIMITS = {
  csvBytes: 200 * 1024 * 1024,
  xlsxBytes: 40 * 1024 * 1024,
  imageBytes: 10 * 1024 * 1024,
  rows: 3_000_000,
  columns: 300,
} as const

export const ruleSetSchema = z.object({
  user_id: idString,
  field_id: idString,
  operator_code: z.enum(['IN', 'NOT_IN']),
  values: z.array(z.string().max(500).nullable()).min(1).max(500),
})

export const snapshotUploadSchema = z.object({
  upload_id: z.uuid(),
  source: datasetSourceSchema,
  data_as_of: daySchema.nullable().optional(),
})
export const refreshSchema = z.object({ data_as_of: daySchema.nullable().optional() })

export const rowGrantSchema = z.object({
  user_id: idString,
  purpose: text(300).min(10),
  expires_at: daySchema,
  level: z.enum(ROW_LEVELS).default('MASKED'),
})

/** Asking for a file of detail rows: what is filtered and why. An administrator decides. */
export const rowRequestSchema = z.object({
  filters: querySchema.shape.filters,
  purpose: text(300).min(10),
  /** Where it was asked, e.g. the title of a dashboard; only shown to the administrator. */
  origin: optionalText(200),
  /**
   * Real names and NIK in the file. Only on an administrator's own request, which is approved
   * at once: anybody else's is ticked by the administrator who approves it.
   */
  real_identity: z.boolean().default(false),
})

export const rowRequestDecisionSchema = z.object({
  approve: z.boolean(),
  /** Real names and NIK in the file; only for somebody who holds level 2. */
  real_identity: z.boolean().default(false),
  note: optionalText(300),
})

// ---------------------------------------------------------------------------- content

const titles = {
  title: name(200),
  title_en: optionalText(200),
}

export const worksheetSaveSchema = z.object({
  ...titles,
  dataset_id: idString,
  subtitle: optionalText(300),
  subtitle_en: optionalText(300),
  note: optionalText(1000),
  note_en: optionalText(1000),
  chart_type: z.enum(CHART_TYPES),
  query: querySchema,
  style: chartStyleSchema.default({}),
  /** The version the editor started from; a newer one on the server is a conflict. */
  base_version: z.number().int().min(1).optional(),
})
export type WorksheetSaveInput = z.input<typeof worksheetSaveSchema>

export const dashboardSaveSchema = z.object({
  ...titles,
  description: optionalText(2000),
  description_en: optionalText(2000),
  banner_file_id: idString.nullable().default(null),
  theme: dashboardThemeSchema.default({}),
  interaction: dashboardInteractionSchema.default({}),
  pages: z
    .array(canvasPageSchema)
    .min(1)
    .max(20)
    .superRefine((pages, ctx) => {
      const seen = new Set<string>()
      for (const page of pages) {
        for (const key of [page.key, ...page.items.map((i) => i.config.key)]) {
          if (seen.has(key)) ctx.addIssue({ code: 'custom', message: `Key used twice: ${key}` })
          seen.add(key)
        }
      }
    }),
  base_version: z.number().int().min(1).optional(),
})
export type DashboardSaveInput = z.input<typeof dashboardSaveSchema>

export const storySlideSchema = z
  .object({
    key: keySchema,
    title: optionalText(200),
    title_en: optionalText(200),
    narrative: optionalText(3000),
    narrative_en: optionalText(3000),
    worksheet_id: idString.nullable().default(null),
    dashboard_id: idString.nullable().default(null),
    state: dashboardStateSchema.default({ filters: {}, clicks: {} }),
  })
  .strict()
  .refine((s) => !(s.worksheet_id && s.dashboard_id), 'One thing per slide')

export const storySaveSchema = z.object({
  ...titles,
  description: optionalText(2000),
  description_en: optionalText(2000),
  theme: dashboardThemeSchema.default({}),
  slides: z.array(storySlideSchema).min(1).max(60),
  base_version: z.number().int().min(1).optional(),
})
export type StorySaveInput = z.input<typeof storySaveSchema>

export const copySchema = z.object({ title: name(200).optional() })

export const fileUpdateSchema = z.object({
  alt_text: optionalText(300),
  alt_text_en: optionalText(300),
})
export const restoreRevisionSchema = z.object({ version: z.number().int().min(1) })

export const bookmarkSchema = z.object({
  name: name(120),
  state: dashboardStateSchema,
  is_default: z.boolean().default(false),
})

// ---------------------------------------------------------------------------- publishing

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use small letters, digits and dashes')
  .min(3)
  .max(120)
  // Four characters with a digit would look like a short link.
  .refine((v) => !/^(?=.*\d)[a-z0-9]{4}$/.test(v), 'Too short')

export const publishInternalSchema = z.object({ visibility: z.enum(['PRIVATE', 'USER_ONLY']) })
export const publishRequestSchema = z.object({
  request_note: optionalText(500),
})
export const publishDecisionSchema = z
  .object({
    decision: z.enum(['APPROVED', 'REJECTED']),
    decision_note: optionalText(500),
    slug: slugSchema.optional(),
  })
  .refine((v) => v.decision === 'APPROVED' || Boolean(v.decision_note), {
    path: ['decision_note'],
    message: 'Say what to change',
  })

/** An administrator shows something at once: request and approval in one step. */
export const publishDirectSchema = z.object({
  slug: slugSchema.optional(),
  note: optionalText(500),
})

export const shareLinkUpdateSchema = z
  .object({
    slug: slugSchema.optional(),
    sizing_code: z.enum(SIZING_CODES).optional(),
    ratio_width: z.number().int().min(1).max(100).nullable().optional(),
    ratio_height: z.number().int().min(1).max(100).nullable().optional(),
    height_px: z.number().int().min(120).max(10_000).nullable().optional(),
    min_height_px: z.number().int().min(120).max(10_000).optional(),
    max_height_px: z.number().int().min(120).max(20_000).nullable().optional(),
    fit_code: z.enum(FIT_CODES).optional(),
    toolbar: z.array(z.enum(TOOLBAR_BUTTONS)).max(TOOLBAR_BUTTONS.length).optional(),
    allowed_origins: z.array(originSchema).max(50).nullable().optional(),
    locale: z.enum(LOCALES).nullable().optional(),
    color_mode: z.enum(COLOR_MODES).optional(),
    is_listed: z.boolean().optional(),
    is_active: z.boolean().optional(),
    expires_at: daySchema.nullable().optional(),
  })
  .refine(notEmpty, NOTHING)

// ---------------------------------------------------------------------------- queries

export const previewQuerySchema = z.object({ dataset_id: idString, query: querySchema })

/** The same for a page that is still being composed: every chart sends its own question. */
export const batchQuerySchema = z.object({
  questions: z
    .array(z.object({ key: askKeySchema, dataset_id: idString, query: querySchema }))
    .min(1)
    .max(80),
})
export type BatchQueryInput = z.input<typeof batchQuerySchema>

/** Everything one page shows, asked in one go so all its figures belong together. */
export const itemsQuerySchema = z.object({
  items: z.array(askKeySchema).min(1).max(80),
  /** Story: which slide. */
  slide: keySchema.optional(),
  state: dashboardStateSchema.default({ filters: {}, clicks: {} }),
})
export type ItemsQueryInput = z.input<typeof itemsQuerySchema>

/** What "Lihat Semua" asks besides the chart: a search in the reader's language, and a page. */
const wholeListPart = {
  search: z.string().trim().max(WHOLE_LIST.search).default(''),
  page: z.number().int().min(1).max(100_000).default(1),
  locale: z.enum(LOCALES).default('id'),
}

/** The whole list behind one chart of a page, rebuilt from the saved version like its figures. */
export const itemListSchema = z.object({
  item: keySchema,
  /** Story: which slide. */
  slide: keySchema.optional(),
  state: dashboardStateSchema.default({ filters: {}, clicks: {} }),
  ...wholeListPart,
})
export type ItemListInput = z.input<typeof itemListSchema>

/** The same for a chart that is still being composed (editors only). */
export const draftListSchema = previewQuerySchema.extend(wholeListPart)
export type DraftListInput = z.input<typeof draftListSchema>

export const usageEventSchema = z.object({
  event: z.enum(['VIEW', 'DOWNLOAD']),
  /** Website an iframe sits on. */
  host: z
    .string()
    .max(253)
    .regex(/^[a-z0-9.-]*$/i)
    .default(''),
})

export const rowsQuerySchema = z.object({
  filters: querySchema.shape.filters,
  sort: z
    .object({ field: idString, dir: z.enum(['ASC', 'DESC']) })
    .nullable()
    .optional(),
  page: z.number().int().min(1).max(100_000).default(1),
  page_size: z.number().int().min(10).max(100).default(50),
  /** Level 2 only: show the names and NIK too. Every time is written down. */
  reveal: z.boolean().default(false),
})

/**
 * Detail rows on the data page. In the dashboard editor also as a table on the page would show
 * them, before it is saved: with the page's filters and the chosen columns (editors only).
 */
export const datasetRowsSchema = rowsQuerySchema.extend({
  page_filters: querySchema.shape.filters,
  /** The page's "Dihitung per: Hari Ini", for a table in the editor before it is saved. */
  reference: querySchema.shape.reference,
  columns: z.array(idString).max(60).optional(),
  /** The table's own order, while the reader has chosen none. */
  order: rowOrderSchema.optional(),
  /** The column whose web addresses link to the original ad. */
  link_column: idString.optional(),
})

/** A formula tried out before it is saved: which choices it would give a filter. */
export const formulaValuesSchema = z.object({
  formula: z.string().trim().min(1).max(2000),
})

/** Detail rows of a table on a dashboard: the page's choices are turned into filters there. */
export const itemRowsSchema = rowsQuerySchema.extend({
  item: keySchema,
  /** Story: which slide. */
  slide: keySchema.optional(),
  state: dashboardStateSchema.default({ filters: {}, clicks: {} }),
})

/** The same on a public page: no names, no sorting of a source table, and only so far. */
export const publicRowsSchema = itemRowsSchema
  .omit({ reveal: true })
  .extend({ page: z.number().int().min(1).max(PUBLIC_ROW_PAGES).default(1) })

export const sqlRunSchema = z.object({
  connection_id: idString,
  sql: z.string().trim().min(6).max(20_000),
  saved_query_id: idString.nullable().optional(),
})
export const savedQuerySchema = z.object({
  connection_id: idString,
  title: name(200),
  description: optionalText(500),
  sql: z.string().trim().min(6).max(20_000),
  is_shared: z.boolean().default(false),
})

export const auditFilterSchema = z
  .object({
    entity_type: z
      .string()
      .regex(/^[a-z_]{1,60}$/)
      .optional(),
    action: z
      .string()
      .regex(/^[A-Z_]{1,40}$/)
      .optional(),
    actor_id: idString.optional(),
    from: daySchema.optional(),
    to: daySchema.optional(),
  })
  .refine((v) => !v.from || !v.to || v.from <= v.to, {
    path: ['to'],
    message: 'End date is before start date',
  })
