import type { RowRequestDto } from '@dashboard/shared'
import { useQuery, type QueryClient } from '@tanstack/react-query'
import { useDataSource } from '../../services/use-data-source'

/** "Pengajuan Saya": every signed-in person's own requests. */
export const MY_REQUESTS = '/pengajuan-saya'

const MINUTE = 60_000
/** While a file is being prepared the list looks again often, so "Unduh" appears soon. */
const WHILE_BUILDING = 10_000

const pace = (list: RowRequestDto[] | undefined, otherwise: number | false) =>
  list?.some((request) => request.status === 'BUILDING') ? WHILE_BUILDING : otherwise

/** The files of detail rows the person signed in asked for. */
export function useMyRowRequests() {
  const ds = useDataSource()
  return useQuery({
    queryKey: ['row-requests', 'mine'],
    queryFn: () => ds.listMyRowRequests(),
    refetchInterval: (query) => pace(query.state.data, false),
  })
}

/** Every request, the waiting ones first; with `waiting`, only those. */
export function useRowRequests(waiting: boolean, enabled = true) {
  const ds = useDataSource()
  return useQuery({
    queryKey: ['row-requests', 'all', waiting],
    queryFn: () => ds.listRowRequests(waiting),
    enabled,
    refetchInterval: (query) => pace(query.state.data, waiting ? MINUTE : false),
  })
}

/** After a request is sent or answered, every list of them, and the menu count, is asked again. */
export const refreshRowRequests = (client: QueryClient) => {
  void client.invalidateQueries({ queryKey: ['row-requests'] })
  void client.invalidateQueries({ queryKey: ['admin-summary'] })
}
