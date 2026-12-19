import type { ContentKind, RecoveryStatus } from '@dashboard/shared'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useDataSource } from '../services/use-data-source'

/** React Query hooks over the data source: one key per question, shared by every screen. */

const MINUTE = 60_000

/** null = not signed in. */
export function useCurrentUser() {
  const ds = useDataSource()
  return useQuery({ queryKey: ['me'], queryFn: () => ds.getCurrentUser(), staleTime: MINUTE })
}

export function usePublicSettings() {
  const ds = useDataSource()
  return useQuery({
    queryKey: ['public-settings'],
    queryFn: () => ds.getPublicSettings(),
    staleTime: 5 * MINUTE,
  })
}

// ---------------------------------------------------------------------------- administration

export function useAdminSummary(enabled: boolean) {
  const ds = useDataSource()
  return useQuery({
    queryKey: ['admin-summary'],
    queryFn: () => ds.getAdminSummary(),
    enabled,
    refetchInterval: MINUTE,
  })
}

export function useSiteSettings(enabled = true) {
  const ds = useDataSource()
  return useQuery({
    queryKey: ['site-settings'],
    queryFn: () => ds.getSiteSettings(),
    enabled,
  })
}

export function useAdminUsers(q = '', enabled = true) {
  const ds = useDataSource()
  return useQuery({
    queryKey: ['admin-users', q],
    queryFn: () => ds.listAdminUsers(q),
    enabled,
    placeholderData: keepPreviousData,
  })
}

export function useRecoveryRequests(status: RecoveryStatus | 'ALL', enabled = true) {
  const ds = useDataSource()
  return useQuery({
    queryKey: ['recovery-requests', status],
    queryFn: () => ds.listRecoveryRequests(status),
    enabled,
    placeholderData: keepPreviousData,
  })
}

export function useRecoverySummary(enabled: boolean) {
  const ds = useDataSource()
  return useQuery({
    queryKey: ['recovery-summary'],
    queryFn: () => ds.getRecoverySummary(),
    enabled,
    refetchInterval: MINUTE,
  })
}

export function useResetLinks(enabled = true) {
  const ds = useDataSource()
  return useQuery({ queryKey: ['reset-links'], queryFn: () => ds.listResetLinks(), enabled })
}

export function useRequests(done: boolean) {
  const ds = useDataSource()
  return useQuery({ queryKey: ['requests', done], queryFn: () => ds.listRequests(done) })
}

export function useShares() {
  const ds = useDataSource()
  return useQuery({ queryKey: ['shares'], queryFn: () => ds.listShares() })
}

export function useAdminConnections() {
  const ds = useDataSource()
  return useQuery({ queryKey: ['admin-connections'], queryFn: () => ds.listAdminConnections() })
}

// ---------------------------------------------------------------------------- workspaces

export function useWorkspaces(enabled = true) {
  const ds = useDataSource()
  return useQuery({ queryKey: ['workspaces'], queryFn: () => ds.listWorkspaces(), enabled })
}

export function useWorkspace(code: string) {
  const ds = useDataSource()
  return useQuery({
    queryKey: ['workspace', code],
    queryFn: () => ds.getWorkspace(code),
    enabled: Boolean(code),
  })
}

export function useMembers(code: string, enabled = true) {
  const ds = useDataSource()
  return useQuery({ queryKey: ['members', code], queryFn: () => ds.listMembers(code), enabled })
}

export function useDatasets(code: string, enabled = true) {
  const ds = useDataSource()
  return useQuery({ queryKey: ['datasets', code], queryFn: () => ds.listDatasets(code), enabled })
}

export function useDataset(code: string, id: string) {
  const ds = useDataSource()
  return useQuery({ queryKey: ['dataset', code, id], queryFn: () => ds.getDataset(code, id) })
}

/** Fields of one dataset as the chart editor needs them. */
export function useSchema(code: string, id: string | null) {
  const ds = useDataSource()
  return useQuery({
    queryKey: ['schema', code, id],
    queryFn: () => ds.getSchema(code, id as string),
    enabled: Boolean(id),
  })
}

export function useContentList(code: string, kind: ContentKind, enabled = true) {
  const ds = useDataSource()
  return useQuery({
    queryKey: ['content', code, kind],
    queryFn: () => ds.listContent(code, kind),
    enabled,
  })
}

export function useConnections(code: string, enabled = true) {
  const ds = useDataSource()
  return useQuery({
    queryKey: ['connections', code],
    queryFn: () => ds.listConnections(code),
    enabled,
  })
}

export function useFiles(code: string, enabled = true) {
  const ds = useDataSource()
  return useQuery({ queryKey: ['files', code], queryFn: () => ds.listFiles(code), enabled })
}
