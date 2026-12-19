import { useQuery } from '@tanstack/react-query'
import { useDataSource } from '../../services/use-data-source'

export function useSavedQueries(code: string) {
  const ds = useDataSource()
  return useQuery({ queryKey: ['saved-queries', code], queryFn: () => ds.listSavedQueries(code) })
}
