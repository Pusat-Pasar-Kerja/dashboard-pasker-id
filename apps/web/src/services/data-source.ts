import type {
  AccountHistory,
  AdminSummary,
  AdminUserDto,
  AuditLogEntry,
  BatchQueryInput,
  BookmarkDto,
  ChartQuery,
  ConnectionChoice,
  ConnectionDto,
  DatabaseMapDto,
  ContentBundle,
  ContentDetail,
  ContentFile,
  ContentKind,
  ContentListItem,
  CurrentUser,
  DashboardSaveInput,
  DashboardState,
  DatasetDetail,
  DatasetListItem,
  DatasetSchemaDto,
  DraftListInput,
  FieldValuesDto,
  FileDto,
  FormulaValuesDto,
  GalleryItem,
  GrantDto,
  ImportPreview,
  ImportRequestInput,
  ImportResult,
  IssuedResetLink,
  ItemListInput,
  ItemsAnswer,
  ItemsQueryInput,
  ListAnswer,
  Locale,
  LoginAnswer,
  Paginated,
  PublicShareDto,
  PublicSiteSettings,
  PublishRequestDto,
  QueryResult,
  RecoveryRequestDto,
  RecoveryRequestInput,
  RecoveryRequestUpdate,
  RecoveryStatus,
  RecoverySummary,
  RefreshAnswer,
  RelationDto,
  ResetLinkCheck,
  ResetLinkDto,
  ResetLinkIssueInput,
  RevisionDto,
  RowRequestDto,
  RowsPage,
  RuleDto,
  SavedQueryDto,
  SecondStepAnswer,
  SessionDeviceDto,
  ShareInside,
  ShareLinkDto,
  SiteSettingsDto,
  SiteSettingsUpdate,
  SnapshotDto,
  SourceTable,
  SqlResult,
  StorySaveInput,
  SystemHealthDto,
  SystemRole,
  TrashItem,
  TwoFactorChallenge,
  TwoFactorCodes,
  TwoFactorSetup,
  UploadPreview,
  WorkspaceDto,
  WorkspaceMemberDto,
  WorkspaceRole,
  WorksheetSaveInput,
} from '@dashboard/shared'
import type * as schemas from '@dashboard/shared'
import { ApiClientError, type ApiClient, readCsrfToken } from './api-client'

export type SystemRoleChoice = SystemRole | 'NONE'
/** What a form may send, as the server's own validation describes it. */
type In<S extends { _zod: { input: unknown } }> = S['_zod']['input']

/** Address part of each kind of content. */
const PATHS: Record<ContentKind, string> = {
  WORKSHEET: 'worksheets',
  DASHBOARD: 'dashboards',
  STORY: 'stories',
}

/** What is sent when a chart, dashboard or story is saved. */
export type ContentSaveInput = WorksheetSaveInput | DashboardSaveInput | StorySaveInput

const query = (params: Record<string, string | number | null | undefined>) => {
  const text = new URLSearchParams(
    Object.entries(params)
      .filter(([, value]) => value !== undefined && value !== null && value !== '')
      .map(([key, value]) => [key, String(value)]),
  ).toString()
  return text ? `?${text}` : ''
}

const withFile = (file: File, fields: Record<string, string> = {}) => {
  const form = new FormData()
  // Fields first: the server reads them before it starts writing the file.
  for (const [key, value] of Object.entries(fields)) form.append(key, value)
  form.append('file', file)
  return form
}

/**
 * Every question the screens ask the server, in one place. Pages get it through
 * useDataSource(), so a test can hand them made-up answers instead.
 */
export function createDataSource(api: ApiClient) {
  const space = (code: string) => `/workspaces/${encodeURIComponent(code)}`
  const content = (code: string, kind: ContentKind) => `${space(code)}/${PATHS[kind]}`

  return {
    // ------------------------------------------------------------------ site and account

    /** null = not signed in. */
    async getCurrentUser(): Promise<CurrentUser | null> {
      // Signing in sets this cookie beside the hidden one, so visitors need no question.
      if (readCsrfToken() === null) return null
      try {
        return await api.get<CurrentUser>('/auth/me')
      } catch (error) {
        if (error instanceof ApiClientError && error.status === 401) return null
        throw error
      }
    },
    getPublicSettings: () => api.get<PublicSiteSettings>('/settings/public'),
    /** Signed in, or the account asks for a code first (two-step verification). */
    login: async (
      email: string,
      password: string,
      remember: boolean,
    ): Promise<CurrentUser | TwoFactorChallenge> => {
      const answer = await api.post<LoginAnswer>('/auth/login', { email, password, remember })
      return 'user' in answer ? answer.user : answer.two_factor
    },
    /** The second step of a sign-in: a code from the app or one backup code. */
    verifyLoginCode: (challenge: string, code: string) =>
      api.post<SecondStepAnswer>('/auth/login/verify', { challenge, code }),
    logout: () => api.post<void>('/auth/logout'),
    updateProfile: (input: { display_name?: string; preferred_locale?: Locale }) =>
      api.patch<CurrentUser>('/profile', input),
    changePassword: (current_password: string, new_password: string) =>
      api.post<void>('/profile/change-password', { current_password, new_password }),
    listMySessions: () => api.get<SessionDeviceDto[]>('/profile/sessions'),
    revokeOtherSessions: () => api.post<void>('/profile/sessions/revoke-others'),
    /** A key to scan; the same one again until it is confirmed (a reload keeps the QR code). */
    startTwoFactor: () => api.post<TwoFactorSetup>('/profile/two-factor/setup'),
    /** The first code of the scanned key: it is on (or moved), with ten new backup codes. */
    confirmTwoFactor: (code: string) =>
      api.post<TwoFactorCodes>('/profile/two-factor/confirm', { code }),
    newBackupCodes: (password: string, code: string) =>
      api.post<TwoFactorCodes>('/profile/two-factor/backup-codes', { password, code }),
    /** Another phone: a new key to scan, while the old one keeps working until it is confirmed. */
    moveTwoFactor: (password: string, code: string) =>
      api.post<TwoFactorSetup>('/profile/two-factor/move', { password, code }),
    turnOffTwoFactor: (password: string, code: string) =>
      api.post<CurrentUser>('/profile/two-factor/disable', { password, code }),
    /** The files of detail rows this person asked for. */
    listMyRowRequests: () => api.get<RowRequestDto[]>('/row-requests'),
    cancelRowRequest: (id: string) => api.post<RowRequestDto>(`/row-requests/${id}/cancel`),
    /** A plain link: a large file goes straight to disk instead of through the page's memory. */
    rowRequestFileUrl: (id: string) => api.url(`/row-requests/${id}/file`),

    submitRecoveryRequest: (input: RecoveryRequestInput) =>
      api.post<{ accepted: true }>('/auth/recovery-requests', input),
    checkResetLink: (token: string) =>
      api.post<ResetLinkCheck>('/auth/reset-password/check', { token }),
    resetPassword: (token: string, new_password: string) =>
      api.post<void>('/auth/reset-password', { token, new_password }),

    // ------------------------------------------------------------------ administration

    getAdminSummary: () => api.get<AdminSummary>('/admin/summary'),
    listAdminUsers: (q = '') => api.get<AdminUserDto[]>(`/admin/users${query({ q })}`),
    createUser: (input: In<typeof schemas.adminUserCreateSchema>) =>
      api.post<{ user: AdminUserDto; temporary_password: string | null }>('/admin/users', input),
    updateUser: (id: string, input: In<typeof schemas.adminUserUpdateSchema>) =>
      api.patch<AdminUserDto>(`/admin/users/${id}`, input),
    getUserHistory: (id: string) => api.get<AccountHistory>(`/admin/users/${id}/history`),
    deleteUser: (id: string) => api.delete<{ mode: 'REMOVED' | 'RETIRED' }>(`/admin/users/${id}`),

    getRecoverySummary: () => api.get<RecoverySummary>('/admin/recovery-summary'),
    listRecoveryRequests: (status: RecoveryStatus | 'ALL') =>
      api.get<RecoveryRequestDto[]>(`/admin/recovery-requests${query({ status })}`),
    updateRecoveryRequest: (id: string, input: RecoveryRequestUpdate) =>
      api.patch<RecoveryRequestDto>(`/admin/recovery-requests/${id}`, input),
    listResetLinks: () => api.get<ResetLinkDto[]>('/admin/reset-links'),
    issueResetLink: (userId: string, input: ResetLinkIssueInput) =>
      api.post<IssuedResetLink>(`/admin/users/${userId}/reset-link`, input),
    revokeResetLink: (userId: string) => api.delete<void>(`/admin/users/${userId}/reset-link`),
    resetUserTwoFactor: (userId: string) =>
      api.post<void>(`/admin/users/${userId}/two-factor/reset`),

    getSiteSettings: () => api.get<SiteSettingsDto>('/admin/settings'),
    updateSiteSettings: (input: SiteSettingsUpdate) =>
      api.put<SiteSettingsDto>('/admin/settings', input),
    listAuditLogs: (filter: Record<string, string | number | undefined>) =>
      api.get<Paginated<AuditLogEntry>>(`/admin/audit-logs${query(filter)}`),
    getSystemHealth: () => api.get<SystemHealthDto>('/admin/system-health'),

    listRequests: (done: boolean) =>
      api.get<PublishRequestDto[]>(`/admin/requests${query({ status: done ? 'DONE' : '' })}`),
    decideRequest: (id: string, input: In<typeof schemas.publishDecisionSchema>) =>
      api.post<PublishRequestDto[]>(`/admin/requests/${id}/decision`, input),
    /** Requests for a file of detail rows, all of them; `waiting` keeps the undecided ones. */
    listRowRequests: (waiting: boolean) =>
      api.get<RowRequestDto[]>(`/admin/row-requests${query({ status: waiting ? 'WAITING' : '' })}`),
    decideRowRequest: (id: string, input: In<typeof schemas.rowRequestDecisionSchema>) =>
      api.post<RowRequestDto>(`/admin/row-requests/${id}/decide`, input),
    retryRowRequest: (id: string) => api.post<RowRequestDto>(`/admin/row-requests/${id}/retry`),
    listShares: () => api.get<ShareLinkDto[]>('/admin/shares'),
    updateShare: (id: string, input: In<typeof schemas.shareLinkUpdateSchema>) =>
      api.patch<ShareLinkDto>(`/admin/shares/${id}`, input),

    listAdminConnections: () => api.get<ConnectionDto[]>('/admin/connections'),
    /** "Database dan Akun" in the guide: databases, connections and account names, no password. */
    getDatabaseMap: () => api.get<DatabaseMapDto>('/admin/databases'),
    createConnection: (input: In<typeof schemas.connectionCreateSchema>) =>
      api.post<ConnectionDto>('/admin/connections', input),
    updateConnection: (id: string, input: In<typeof schemas.connectionUpdateSchema>) =>
      api.patch<ConnectionDto>(`/admin/connections/${id}`, input),
    deleteConnection: (id: string) => api.delete<void>(`/admin/connections/${id}`),
    checkConnection: (id: string) => api.post<ConnectionDto>(`/admin/connections/${id}/check`),

    // ------------------------------------------------------------------ workspaces

    listWorkspaces: () => api.get<WorkspaceDto[]>('/workspaces'),
    createWorkspace: (input: In<typeof schemas.workspaceCreateSchema>) =>
      api.post<WorkspaceDto>('/admin/workspaces', input),
    updateWorkspace: (id: string, input: In<typeof schemas.workspaceUpdateSchema>) =>
      api.patch<WorkspaceDto>(`/admin/workspaces/${id}`, input),
    deleteWorkspace: (id: string) => api.delete<void>(`/admin/workspaces/${id}`),
    getWorkspace: (code: string) => api.get<WorkspaceDto>(space(code)),
    listMembers: (code: string) => api.get<WorkspaceMemberDto[]>(`${space(code)}/members`),
    addMember: (code: string, user_id: string, role_code: WorkspaceRole) =>
      api.post<WorkspaceMemberDto[]>(`${space(code)}/members`, { user_id, role_code }),
    updateMember: (code: string, user: string, role_code: WorkspaceRole) =>
      api.patch<WorkspaceMemberDto[]>(`${space(code)}/members/${user}`, { role_code }),
    removeMember: (code: string, user: string) =>
      api.delete<WorkspaceMemberDto[]>(`${space(code)}/members/${user}`),

    // ------------------------------------------------------------------ data

    listDatasets: (code: string) => api.get<DatasetListItem[]>(`${space(code)}/datasets`),
    getDataset: (code: string, id: string) =>
      api.get<DatasetDetail>(`${space(code)}/datasets/${id}`),
    getSchema: (code: string, id: string) =>
      api.get<DatasetSchemaDto>(`${space(code)}/datasets/${id}/schema`),
    getFieldValues: (code: string, id: string, field: string) =>
      api.get<FieldValuesDto>(`${space(code)}/datasets/${id}/fields/${field}/values`),
    tryFormula: (code: string, id: string, formula: string) =>
      api.post<FormulaValuesDto>(`${space(code)}/datasets/${id}/formula/values`, { formula }),
    uploadData: (code: string, file: File, onProgress?: (fraction: number) => void) =>
      api.upload<UploadPreview>(`${space(code)}/uploads`, withFile(file), { onProgress }),
    previewUpload: (code: string, id: string, input: { sheet?: string; header_row?: number }) =>
      api.post<UploadPreview>(`${space(code)}/uploads/${id}/preview`, input),
    createDataset: (code: string, input: In<typeof schemas.datasetCreateSchema>) =>
      api.post<RefreshAnswer>(`${space(code)}/datasets`, input),
    updateDataset: (code: string, id: string, input: In<typeof schemas.datasetUpdateSchema>) =>
      api.patch<{ dataset: DatasetDetail; refresh: RefreshAnswer | null }>(
        `${space(code)}/datasets/${id}`,
        input,
      ),
    deleteDataset: (code: string, id: string) => api.delete<void>(`${space(code)}/datasets/${id}`),
    listSnapshots: (code: string, id: string) =>
      api.get<SnapshotDto[]>(`${space(code)}/datasets/${id}/snapshots`),
    refreshDataset: (code: string, id: string, data_as_of?: string | null) =>
      api.post<RefreshAnswer>(`${space(code)}/datasets/${id}/refresh`, { data_as_of }),
    replaceFile: (code: string, id: string, input: In<typeof schemas.snapshotUploadSchema>) =>
      api.post<RefreshAnswer>(`${space(code)}/datasets/${id}/file`, input),
    decideSnapshot: (code: string, id: string, snapshot: string, decision: 'use' | 'discard') =>
      api.post<SnapshotDto[]>(`${space(code)}/datasets/${id}/snapshots/${snapshot}/${decision}`),
    ask: async (code: string, dataset_id: string, q: ChartQuery) =>
      (
        await api.post<{ result: QueryResult | null }>(`${space(code)}/query`, {
          dataset_id,
          query: q,
        })
      ).result,
    askMany: (code: string, questions: BatchQueryInput['questions']) =>
      api.post<ItemsAnswer>(`${space(code)}/queries`, { questions }),
    seeAllDraft: (code: string, input: DraftListInput) =>
      api.post<ListAnswer>(`${space(code)}/query/list`, input),
    addRelation: (code: string, input: In<typeof schemas.relationCreateSchema>) =>
      api.post<RelationDto[]>(`${space(code)}/relations`, input),
    removeRelation: (code: string, id: string) =>
      api.delete<void>(`${space(code)}/relations/${id}`),
    getRows: (code: string, id: string, input: In<typeof schemas.datasetRowsSchema>) =>
      api.post<RowsPage>(`${space(code)}/datasets/${id}/rows`, input),
    requestRows: (code: string, id: string, input: In<typeof schemas.rowRequestSchema>) =>
      api.post<RowRequestDto>(`${space(code)}/datasets/${id}/requests`, input),
    listGrants: (code: string, id: string) =>
      api.get<GrantDto[]>(`${space(code)}/datasets/${id}/grants`),
    addGrant: (code: string, id: string, input: In<typeof schemas.rowGrantSchema>) =>
      api.post<GrantDto[]>(`${space(code)}/datasets/${id}/grants`, input),
    removeGrant: (code: string, id: string, grant: string) =>
      api.delete<GrantDto[]>(`${space(code)}/datasets/${id}/grants/${grant}`),
    listRules: (code: string, id: string) =>
      api.get<RuleDto[]>(`${space(code)}/datasets/${id}/rules`),
    saveRule: (code: string, id: string, input: In<typeof schemas.ruleSetSchema>) =>
      api.put<RuleDto[]>(`${space(code)}/datasets/${id}/rules`, input),
    removeRule: (code: string, id: string, rule: string) =>
      api.delete<RuleDto[]>(`${space(code)}/datasets/${id}/rules/${rule}`),

    // ------------------------------------------------------------------ charts, dashboards, stories

    listContent: (code: string, kind: ContentKind) =>
      api.get<ContentListItem[]>(content(code, kind)),
    getContent: <B extends ContentBundle>(
      code: string,
      kind: ContentKind,
      id: string,
      version?: number,
    ) => api.get<ContentDetail<B>>(`${content(code, kind)}/${id}${query({ version })}`),
    createContent: <B extends ContentBundle>(
      code: string,
      kind: ContentKind,
      input: ContentSaveInput,
    ) => api.post<ContentDetail<B>>(content(code, kind), input),
    saveContent: <B extends ContentBundle>(
      code: string,
      kind: ContentKind,
      id: string,
      input: ContentSaveInput,
    ) => api.put<ContentDetail<B>>(`${content(code, kind)}/${id}`, input),
    deleteContent: (code: string, kind: ContentKind, id: string) =>
      api.delete<void>(`${content(code, kind)}/${id}`),
    copyContent: (code: string, kind: ContentKind, id: string, title?: string) =>
      api.post<ContentDetail>(`${content(code, kind)}/${id}/copy`, { title }),
    /**
     * "Unduh Berkas": the latest saved state with what it needs, for another workspace. Without
     * pictures, a file small enough for an assistant (the pictures are named, not carried).
     */
    exportContent: (code: string, kind: ContentKind, id: string, withPictures = true) =>
      api.get<ContentFile>(
        `${content(code, kind)}/${id}/export${withPictures ? '' : '?pictures=0'}`,
      ),
    previewImport: (code: string, input: ImportRequestInput) =>
      api.post<ImportPreview>(`${space(code)}/imports/preview`, input),
    importContent: (code: string, input: ImportRequestInput) =>
      api.post<ImportResult>(`${space(code)}/imports`, input),
    /** "Perbarui dari Berkas": the file's dashboard as the newest draft of this one. */
    previewUpdate: (code: string, id: string, input: ImportRequestInput) =>
      api.post<ImportPreview>(`${content(code, 'DASHBOARD')}/${id}/from-file/preview`, input),
    updateFromFile: (code: string, id: string, input: ImportRequestInput) =>
      api.post<ImportResult>(`${content(code, 'DASHBOARD')}/${id}/from-file`, input),
    askContent: (code: string, kind: ContentKind, id: string, input: ItemsQueryInput) =>
      api.post<ItemsAnswer>(`${content(code, kind)}/${id}/query`, input),
    seeAllContent: (code: string, kind: ContentKind, id: string, input: ItemListInput) =>
      api.post<ListAnswer>(`${content(code, kind)}/${id}/list`, input),
    contentRows: (
      code: string,
      kind: ContentKind,
      id: string,
      input: In<typeof schemas.itemRowsSchema>,
    ) => api.post<RowsPage>(`${content(code, kind)}/${id}/rows`, input),
    listRevisions: (code: string, kind: ContentKind, id: string) =>
      api.get<RevisionDto[]>(`${content(code, kind)}/${id}/revisions`),
    restoreRevision: (code: string, kind: ContentKind, id: string, version: number) =>
      api.post<ContentDetail>(`${content(code, kind)}/${id}/restore`, { version }),
    setVisibility: (
      code: string,
      kind: ContentKind,
      id: string,
      visibility: 'PRIVATE' | 'USER_ONLY',
    ) => api.post<ContentDetail>(`${content(code, kind)}/${id}/visibility`, { visibility }),
    requestPublish: (code: string, kind: ContentKind, id: string, request_note: string) =>
      api.post<ContentDetail>(`${content(code, kind)}/${id}/request`, { request_note }),
    cancelRequest: (code: string, kind: ContentKind, id: string) =>
      api.delete<ContentDetail>(`${content(code, kind)}/${id}/request`),
    publishNow: (
      code: string,
      kind: ContentKind,
      id: string,
      input: In<typeof schemas.publishDirectSchema>,
    ) => api.post<ContentDetail>(`${content(code, kind)}/${id}/publish`, input),
    updateOwnShare: (
      code: string,
      kind: ContentKind,
      id: string,
      input: In<typeof schemas.shareLinkUpdateSchema>,
    ) => api.patch<ShareLinkDto>(`${content(code, kind)}/${id}/share`, input),
    listBookmarks: (code: string, kind: ContentKind, id: string) =>
      api.get<BookmarkDto[]>(`${content(code, kind)}/${id}/bookmarks`),
    addBookmark: (
      code: string,
      kind: ContentKind,
      id: string,
      input: { name: string; state: DashboardState; is_default: boolean },
    ) => api.post<BookmarkDto[]>(`${content(code, kind)}/${id}/bookmarks`, input),
    removeBookmark: (code: string, kind: ContentKind, id: string, bookmark: string) =>
      api.delete<BookmarkDto[]>(`${content(code, kind)}/${id}/bookmarks/${bookmark}`),

    listFiles: (code: string) => api.get<FileDto[]>(`${space(code)}/files`),
    uploadImage: (
      code: string,
      file: File,
      kind: 'BANNER' | 'LOGO' | 'IMAGE',
      alt: string,
      onProgress?: (fraction: number) => void,
    ) => api.upload<FileDto>(`${space(code)}/files`, withFile(file, { kind, alt }), { onProgress }),
    updateFile: (code: string, id: string, input: In<typeof schemas.fileUpdateSchema>) =>
      api.patch<FileDto>(`${space(code)}/files/${id}`, input),
    deleteFile: (code: string, id: string) => api.delete<void>(`${space(code)}/files/${id}`),
    fileUrl: (code: string, id: string) => api.url(`${space(code)}/files/${id}`),

    // ------------------------------------------------------------------ SQL Lab and trash

    listConnections: (code: string) => api.get<ConnectionChoice[]>(`${space(code)}/connections`),
    listSourceTables: (code: string, id: string) =>
      api.get<SourceTable[]>(`${space(code)}/connections/${id}/tables`),
    runSql: (code: string, input: In<typeof schemas.sqlRunSchema>) =>
      api.post<SqlResult>(`${space(code)}/sql/run`, input),
    listSavedQueries: (code: string) => api.get<SavedQueryDto[]>(`${space(code)}/sql/queries`),
    createSavedQuery: (code: string, input: In<typeof schemas.savedQuerySchema>) =>
      api.post<SavedQueryDto>(`${space(code)}/sql/queries`, input),
    updateSavedQuery: (code: string, id: string, input: In<typeof schemas.savedQuerySchema>) =>
      api.put<SavedQueryDto>(`${space(code)}/sql/queries/${id}`, input),
    deleteSavedQuery: (code: string, id: string) =>
      api.delete<void>(`${space(code)}/sql/queries/${id}`),

    listTrash: (code: string) => api.get<TrashItem[]>(`${space(code)}/trash`),
    restoreTrash: (code: string, kind: TrashItem['kind'], id: string) =>
      api.post<TrashItem[]>(`${space(code)}/trash/${kind.toLowerCase()}/${id}/restore`),
    purgeTrash: (code: string, kind: TrashItem['kind'], id: string) =>
      api.delete<TrashItem[]>(`${space(code)}/trash/${kind.toLowerCase()}/${id}`),

    // ------------------------------------------------------------------ public

    getGallery: () => api.get<GalleryItem[]>('/public/gallery'),
    resolveShort: (code: string) =>
      api.get<{ slug: string }>(`/public/short/${encodeURIComponent(code)}`),
    getShare: (slug: string) =>
      api.get<PublicShareDto>(`/public/shares/${encodeURIComponent(slug)}`),
    askShare: (slug: string, input: ItemsQueryInput) =>
      api.post<ItemsAnswer>(`/public/shares/${encodeURIComponent(slug)}/query`, input),
    seeAllShare: (slug: string, input: ItemListInput) =>
      api.post<ListAnswer>(`/public/shares/${encodeURIComponent(slug)}/list`, input),
    shareRows: (slug: string, input: In<typeof schemas.publicRowsSchema>) =>
      api.post<RowsPage>(`/public/shares/${encodeURIComponent(slug)}/rows`, input),
    /** For a member who signed in: the same page in its workspace, with every row. */
    shareInside: (slug: string) =>
      api.get<ShareInside>(`/public/shares/${encodeURIComponent(slug)}/inside`),
    shareFileUrl: (slug: string, id: string) =>
      api.url(`/public/shares/${encodeURIComponent(slug)}/files/${id}`),
    countUse: (slug: string, event: 'VIEW' | 'DOWNLOAD', host: string) =>
      api.post<void>(`/public/shares/${encodeURIComponent(slug)}/event`, { event, host }),
  }
}

export type DataSource = ReturnType<typeof createDataSource>
