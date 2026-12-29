import {
  bookmarkSchema,
  copySchema,
  dashboardSaveSchema,
  importRequestSchema,
  itemListSchema,
  itemRowsSchema,
  itemsQuerySchema,
  publishDirectSchema,
  publishInternalSchema,
  publishRequestSchema,
  restoreRevisionSchema,
  shareLinkUpdateSchema,
  storySaveSchema,
  worksheetSaveSchema,
  type BookmarkDto,
  type ContentBundle,
  type ContentDetail,
  type ContentKind,
  type DashboardState,
  type ListAnswer,
  type RowsPage,
} from '@dashboard/shared'
import type { Context } from 'hono'
import { Hono } from 'hono'
import { requireAdmin, requireAuth } from '../auth/middleware.js'
import { answerItems, listItem, rowsPageFilters } from '../content/answer.js'
import { bundleDatasets, liveBundle, showsTheSame, withoutFormulas } from '../content/bundle.js'
import { figureUses } from '../content/in-use.js'
import {
  cancelRequest,
  publishDirect,
  requestPublic,
  setVisibility,
  updateShare,
} from '../content/publish.js'
import {
  contentRow,
  contentState,
  KIND,
  KIND_OF_PATH,
  listContent,
  listRevisions,
  revisionBundle,
  shareOfContent,
  toShareDto,
  updater,
  type ContentRow,
} from '../content/repository.js'
import { saveBundle, saveDashboard, saveStory, saveWorksheet } from '../content/save.js'
import {
  exportContent,
  importContent,
  previewImport,
  previewUpdate,
  updateFromFile,
} from '../content/transfer.js'
import type { PublicShares } from '../content/shares.js'
import { execute, insertedId, iso, parseJson, select, withTransaction } from '../db/tx.js'
import { writeAudit } from '../lib/audit.js'
import { AppError } from '../lib/errors.js'
import { idParam, parseBody } from '../lib/validation.js'
import type { Services } from '../services.js'
import type { AppEnv } from '../types.js'
import { datasetOf } from '../data/datasets.js'
import { requireEditor } from '../workspaces/access.js'
import { showRows } from './datasets.js'

/** Charts, dashboards and stories of one workspace: the same routes for all three. */
export function contentRoutes(services: Services, shares: PublicShares) {
  const { pool, data } = services
  const routes = new Hono<AppEnv>()
  const PATH = '/:kind{worksheets|dashboards|stories}'

  const kindOf = (c: Context<AppEnv>) => KIND_OF_PATH[c.req.param('kind') ?? ''] as ContentKind

  /**
   * The bundle this person may see. Editors work with the newest state or ask for one exact
   * version; readers always get the version that was published for them.
   */
  async function bundleFor(
    c: Context<AppEnv>,
    kind: ContentKind,
    row: ContentRow,
  ): Promise<ContentBundle> {
    const asked = c.req.query('version')
    if (c.get('workspace').role === 'EDITOR') {
      if (!asked) return liveBundle(pool, data, kind, row.id)
      const bundle = /^\d{1,9}$/.test(asked)
        ? await revisionBundle(pool, kind, row.id, Number(asked))
        : null
      if (!bundle) throw new AppError(404, 'NOT_FOUND', 'Version not found.')
      return bundle
    }
    const bundle =
      row.visibility_code !== 'PRIVATE' && row.published_version !== null
        ? await revisionBundle(pool, kind, row.id, row.published_version)
        : null
    if (!bundle) throw new AppError(404, 'NOT_FOUND', 'Not found.')
    return bundle
  }

  /**
   * Whether publishing makes a new version first, as settleVersion does: a column underneath
   * changed after the newest version was saved, for example its description.
   */
  async function changedSince(
    c: Context<AppEnv>,
    kind: ContentKind,
    row: ContentRow,
    bundle: ContentBundle,
  ): Promise<boolean> {
    if (c.get('workspace').role !== 'EDITOR' || c.req.query('version')) return false
    const last = await revisionBundle(pool, kind, row.id, row.current_version)
    return last !== null && !showsTheSame(last, bundle)
  }

  async function detail(c: Context<AppEnv>, kind: ContentKind, id: string): Promise<ContentDetail> {
    const workspace = c.get('workspace')
    const row = await contentRow(pool, kind, id, workspace.id)
    const bundle = await bundleFor(c, kind, row)
    const share = await shareOfContent(pool, kind, id)
    const stamps: ContentDetail['stamps'] = {}
    for (const dataset of Object.keys(bundleDatasets(bundle))) {
      stamps[dataset] = await data.stampOf(dataset)
    }
    return {
      id: row.id,
      kind,
      workspace_id: row.workspace_id,
      ...(await contentState(pool, kind, row)),
      changed_since_version: await changedSince(c, kind, row, bundle),
      bundle: withoutFormulas(bundle),
      created_at: iso(row.created_at) as string,
      updated_at: iso(row.updated_at) as string,
      updated_by: updater(row),
      can_edit: workspace.role === 'EDITOR',
      share: share && row.visibility_code === 'PUBLIC' ? toShareDto(share) : null,
      stamps,
    }
  }

  async function write(c: Context<AppEnv>, kind: ContentKind, id: string | null): Promise<string> {
    const ctx = { services, c, workspace: requireEditor(c), id }
    if (kind === 'WORKSHEET') {
      const body = await parseBody(c, worksheetSaveSchema)
      return saveWorksheet({ ...ctx, baseVersion: body.base_version }, body)
    }
    if (kind === 'DASHBOARD') {
      const body = await parseBody(c, dashboardSaveSchema)
      return saveDashboard({ ...ctx, baseVersion: body.base_version }, body)
    }
    const body = await parseBody(c, storySaveSchema)
    return saveStory({ ...ctx, baseVersion: body.base_version }, body)
  }

  routes.get(PATH, async (c) => c.json(await listContent(pool, c.get('workspace'), kindOf(c))))

  routes.post(PATH, async (c) => {
    const kind = kindOf(c)
    return c.json(await detail(c, kind, await write(c, kind, null)), 201)
  })

  routes.get(`${PATH}/:id`, async (c) => c.json(await detail(c, kindOf(c), idParam(c, 'id'))))

  routes.put(`${PATH}/:id`, async (c) => {
    const kind = kindOf(c)
    return c.json(await detail(c, kind, await write(c, kind, idParam(c, 'id'))))
  })

  /** Into the trash. Something another page still shows stays where it is. */
  routes.delete(`${PATH}/:id`, async (c) => {
    const workspace = requireEditor(c)
    const auth = requireAuth(c)
    const kind = kindOf(c)
    const row = await contentRow(pool, kind, idParam(c, 'id'), workspace.id)
    if (row.visibility_code === 'PUBLIC' && !auth.isAdmin) {
      throw new AppError(403, 'FORBIDDEN', 'Administrators take things off the public page.', [
        { field: 'visibility', message: 'ADMIN_ONLY' },
      ])
    }
    const users = await usedBy(services, kind, row.id)
    if (users.length > 0) {
      throw new AppError(409, 'CONFLICT', 'Still used elsewhere.', [
        { field: KIND[kind].entity, message: `IN_USE|${users.join(', ')}` },
      ])
    }
    await withTransaction(pool, async (conn) => {
      await execute(
        conn,
        `UPDATE ${KIND[kind].table}
            SET deleted_at = UTC_TIMESTAMP(3), visibility_code = 'PRIVATE',
                published_version = NULL, published_by = NULL, published_at = NULL
          WHERE id = ?`,
        [row.id],
      )
      await execute(
        conn,
        `UPDATE publish_requests SET status_code = 'CANCELLED'
          WHERE ${KIND[kind].column} = ? AND status_code = 'PENDING'`,
        [row.id],
      )
      await execute(conn, `UPDATE share_links SET is_active = 0 WHERE ${KIND[kind].column} = ?`, [
        row.id,
      ])
      await writeAudit(conn, c, {
        workspaceId: workspace.id,
        entityType: KIND[kind].entity,
        entityId: row.id,
        action: 'DELETE',
        oldValues: { title: row.title, visibility: row.visibility_code },
      })
    })
    shares.forget()
    return c.body(null, 204)
  })

  routes.post(`${PATH}/:id/copy`, async (c) => {
    const workspace = requireEditor(c)
    const kind = kindOf(c)
    const { title } = await parseBody(c, copySchema)
    const row = await contentRow(pool, kind, idParam(c, 'id'), workspace.id)
    const bundle = await bundleFor(c, kind, row)
    const id = await saveBundle(
      { services, c, workspace, id: null, baseVersion: undefined },
      bundle,
      title ?? `${row.title.slice(0, 190)} (Salinan)`,
    )
    return c.json(await detail(c, kind, id), 201)
  })

  // ------------------------------------------------------------------ files

  /**
   * "Unduh Berkas": the latest saved state with everything it needs, for another workspace.
   * ?pictures=0 names the pictures without their content, for a file an assistant works on.
   */
  routes.get(`${PATH}/:id/export`, async (c) => {
    const workspace = requireEditor(c)
    const withPictures = c.req.query('pictures') !== '0'
    return c.json(
      await exportContent(services, kindOf(c), idParam(c, 'id'), workspace.id, withPictures),
    )
  })

  /** "Impor dari Berkas", first look: what would be made, and with which datasets. */
  routes.post('/imports/preview', async (c) => {
    const workspace = requireEditor(c)
    const body = await parseBody(c, importRequestSchema)
    return c.json((await previewImport(services, workspace, body)).preview)
  })

  /** Everything in the file becomes a draft here; publishing follows the normal approval. */
  routes.post('/imports', async (c) => {
    const workspace = requireEditor(c)
    const body = await parseBody(c, importRequestSchema)
    return c.json(await importContent(services, c, workspace, body), 201)
  })

  /** "Perbarui dari Berkas", first look: the import preview and what the dashboard becomes. */
  routes.post('/dashboards/:id/from-file/preview', async (c) => {
    const workspace = requireEditor(c)
    const body = await parseBody(c, importRequestSchema)
    return c.json((await previewUpdate(services, workspace, idParam(c, 'id'), body)).preview)
  })

  /** The file's dashboard becomes this dashboard's newest draft; links and embed codes stay. */
  routes.post('/dashboards/:id/from-file', async (c) => {
    const workspace = requireEditor(c)
    const body = await parseBody(c, importRequestSchema)
    return c.json(await updateFromFile(services, c, workspace, idParam(c, 'id'), body))
  })

  // ------------------------------------------------------------------ figures

  routes.post(`${PATH}/:id/query`, async (c) => {
    const auth = requireAuth(c)
    const kind = kindOf(c)
    const row = await contentRow(pool, kind, idParam(c, 'id'), c.get('workspace').id)
    const body = await parseBody(c, itemsQuerySchema)
    return c.json(
      await answerItems(data, await bundleFor(c, kind, row), body, { userId: auth.userId }),
    )
  })

  /** "Lihat Semua": the whole list behind a chart that keeps only its largest members. */
  routes.post(`${PATH}/:id/list`, async (c) => {
    const auth = requireAuth(c)
    const kind = kindOf(c)
    const row = await contentRow(pool, kind, idParam(c, 'id'), c.get('workspace').id)
    const body = await parseBody(c, itemListSchema)
    return c.json(
      (await listItem(data, await bundleFor(c, kind, row), body, {
        userId: auth.userId,
      })) satisfies ListAnswer,
    )
  })

  /** A table of detail rows on a dashboard, narrowed by the page's filters and clicks. */
  routes.post(`${PATH}/:id/rows`, async (c) => {
    const kind = kindOf(c)
    const workspace = c.get('workspace')
    const row = await contentRow(pool, kind, idParam(c, 'id'), workspace.id)
    const body = await parseBody(c, itemRowsSchema)
    const bound = await rowsPageFilters(data, await bundleFor(c, kind, row), body, false)
    if (!bound) throw new AppError(404, 'NOT_FOUND', 'Table not found.')
    const meta = await datasetOf(data, workspace, bound.datasetId)
    const page = await showRows(
      services,
      c,
      meta,
      {
        search: body.filters,
        sort: body.sort ?? null,
        pageFilters: bound.filters,
        reference: bound.reference,
        page: body.page,
        pageSize: body.page_size,
        reveal: body.reveal,
        columns: bound.item.config.columns,
        order: bound.item.config.order,
        link: bound.item.config.link_column,
      },
      row.title,
    )
    return c.json({ ...page, page_filters: bound.filters } satisfies RowsPage)
  })

  // ------------------------------------------------------------------ versions

  routes.get(`${PATH}/:id/revisions`, async (c) => {
    const kind = kindOf(c)
    const row = await contentRow(pool, kind, idParam(c, 'id'), requireEditor(c).id)
    return c.json(await listRevisions(pool, kind, row))
  })

  routes.post(`${PATH}/:id/restore`, async (c) => {
    const workspace = requireEditor(c)
    const kind = kindOf(c)
    const { version } = await parseBody(c, restoreRevisionSchema)
    const row = await contentRow(pool, kind, idParam(c, 'id'), workspace.id)
    const bundle = await revisionBundle(pool, kind, row.id, version)
    if (!bundle) throw new AppError(404, 'NOT_FOUND', 'Version not found.')
    await saveBundle(
      {
        services,
        c,
        workspace,
        id: row.id,
        baseVersion: undefined,
        note: `Dikembalikan ke versi ${version}`,
      },
      bundle,
    )
    return c.json(await detail(c, kind, row.id))
  })

  // ------------------------------------------------------------------ publishing

  routes.post(`${PATH}/:id/visibility`, async (c) => {
    const workspace = requireEditor(c)
    const kind = kindOf(c)
    const { visibility } = await parseBody(c, publishInternalSchema)
    await setVisibility(services, c, kind, idParam(c, 'id'), workspace.id, visibility)
    shares.forget()
    return c.json(await detail(c, kind, idParam(c, 'id')))
  })

  routes.post(`${PATH}/:id/request`, async (c) => {
    const workspace = requireEditor(c)
    const kind = kindOf(c)
    const body = await parseBody(c, publishRequestSchema)
    await requestPublic(
      services,
      c,
      kind,
      idParam(c, 'id'),
      workspace.id,
      body.request_note ?? null,
    )
    return c.json(await detail(c, kind, idParam(c, 'id')))
  })

  routes.delete(`${PATH}/:id/request`, async (c) => {
    const workspace = requireEditor(c)
    const kind = kindOf(c)
    await cancelRequest(services, c, kind, idParam(c, 'id'), workspace.id)
    return c.json(await detail(c, kind, idParam(c, 'id')))
  })

  routes.post(`${PATH}/:id/publish`, async (c) => {
    requireAdmin(c)
    const workspace = requireEditor(c)
    const kind = kindOf(c)
    const body = await parseBody(c, publishDirectSchema)
    await publishDirect(services, c, kind, idParam(c, 'id'), workspace.id, body)
    shares.forget()
    return c.json(await detail(c, kind, idParam(c, 'id')))
  })

  routes.patch(`${PATH}/:id/share`, async (c) => {
    const workspace = requireEditor(c)
    const kind = kindOf(c)
    const body = await parseBody(c, shareLinkUpdateSchema)
    const row = await contentRow(pool, kind, idParam(c, 'id'), workspace.id)
    const share = await shareOfContent(pool, kind, row.id)
    if (!share) throw new AppError(404, 'NOT_FOUND', 'Nothing is shared yet.')
    await updateShare(services, c, share, body)
    shares.forget()
    return c.json(toShareDto((await shareOfContent(pool, kind, row.id)) ?? share))
  })

  // ------------------------------------------------------------------ own views

  const bookmarkColumn = (kind: ContentKind) => {
    if (kind === 'STORY') throw new AppError(404, 'NOT_FOUND', 'Stories have no saved views.')
    return KIND[kind].column
  }

  async function bookmarks(kind: ContentKind, id: string, userId: string): Promise<BookmarkDto[]> {
    const rows = await select<{
      id: string
      name: string
      state_json: unknown
      is_default: number
    }>(
      pool,
      `SELECT id, name, state_json, is_default FROM bookmarks
        WHERE ${bookmarkColumn(kind)} = ? AND user_id = ? ORDER BY name, id`,
      [id, userId],
    )
    return rows.map((row) => ({
      id: String(row.id),
      name: row.name,
      state: parseJson<DashboardState>(row.state_json) ?? { filters: {}, clicks: {} },
      is_default: Number(row.is_default) === 1,
    }))
  }

  routes.get(`${PATH}/:id/bookmarks`, async (c) => {
    const kind = kindOf(c)
    const row = await contentRow(pool, kind, idParam(c, 'id'), c.get('workspace').id)
    return c.json(await bookmarks(kind, row.id, requireAuth(c).userId))
  })

  routes.post(`${PATH}/:id/bookmarks`, async (c) => {
    const kind = kindOf(c)
    const { userId } = requireAuth(c)
    const body = await parseBody(c, bookmarkSchema)
    const row = await contentRow(pool, kind, idParam(c, 'id'), c.get('workspace').id)
    const column = bookmarkColumn(kind)
    if ((await bookmarks(kind, row.id, userId)).length >= 50) {
      throw new AppError(409, 'CONFLICT', 'Too many saved views.', [
        { field: 'name', message: 'TOO_MANY' },
      ])
    }
    await withTransaction(pool, async (conn) => {
      if (body.is_default) {
        await execute(
          conn,
          `UPDATE bookmarks SET is_default = 0 WHERE ${column} = ? AND user_id = ?`,
          [row.id, userId],
        )
      }
      const result = await execute(
        conn,
        `INSERT INTO bookmarks (user_id, ${column}, name, state_json, is_default)
         VALUES (?, ?, ?, ?, ?)`,
        [userId, row.id, body.name, JSON.stringify(body.state), body.is_default ? 1 : 0],
      )
      return insertedId(result)
    })
    return c.json(await bookmarks(kind, row.id, userId), 201)
  })

  routes.delete(`${PATH}/:id/bookmarks/:bookmark`, async (c) => {
    const kind = kindOf(c)
    const { userId } = requireAuth(c)
    const row = await contentRow(pool, kind, idParam(c, 'id'), c.get('workspace').id)
    await execute(
      pool,
      `DELETE FROM bookmarks WHERE id = ? AND user_id = ? AND ${bookmarkColumn(kind)} = ?`,
      [idParam(c, 'bookmark'), userId, row.id],
    )
    return c.json(await bookmarks(kind, row.id, userId))
  })

  return routes
}

/** Titles of what still shows this chart or dashboard. */
export async function usedBy(
  { pool }: Pick<Services, 'pool'>,
  kind: ContentKind,
  id: string,
): Promise<string[]> {
  if (kind === 'STORY') return []
  const rows = await select<{ title: string }>(
    pool,
    kind === 'WORKSHEET'
      ? `SELECT DISTINCT d.title FROM dashboard_items i
           JOIN dashboard_pages p ON p.id = i.page_id
           JOIN dashboards d ON d.id = p.dashboard_id AND d.deleted_at IS NULL
          WHERE i.worksheet_id = ? OR ${figureUses('i', '?')}
         UNION SELECT DISTINCT s.title FROM story_slides x
           JOIN stories s ON s.id = x.story_id AND s.deleted_at IS NULL WHERE x.worksheet_id = ?`
      : `SELECT DISTINCT s.title FROM story_slides x
           JOIN stories s ON s.id = x.story_id AND s.deleted_at IS NULL WHERE x.dashboard_id = ?`,
    kind === 'WORKSHEET' ? [id, id, id] : [id],
  )
  return rows.map((row) => row.title)
}
