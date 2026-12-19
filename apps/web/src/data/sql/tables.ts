import type { SourceTable } from '@dashboard/shared'
import { useQuery } from '@tanstack/react-query'
import { useDataSource } from '../../services/use-data-source'

/** Tables behind a connection: names and columns only, no contents. */
export function useSourceTables(code: string, connection: string | null) {
  const ds = useDataSource()
  return useQuery({
    queryKey: ['source-tables', code, connection],
    queryFn: () => ds.listSourceTables(code, connection as string),
    enabled: Boolean(connection),
    staleTime: 5 * 60_000,
    // A refused or slow database stays that way; asking twice only doubles the wait.
    retry: false,
  })
}

/** A name as SQL needs it: between backticks only when it has odd characters. */
export const sqlName = (name: string): string =>
  /^[A-Za-z_][A-Za-z0-9_]*$/.test(name) ? name : `\`${name.replace(/`/g, '``')}\``

/** Show at most this many at once; typing narrows the list. */
export const SHOWN = 100

/** Tables whose name, note or columns contain the words; matches in the name come first. */
export function searchTables(tables: SourceTable[], words: string): SourceTable[] {
  const q = words.trim().toLowerCase()
  if (!q) return tables
  const inName: SourceTable[] = []
  const elsewhere: SourceTable[] = []
  for (const table of tables) {
    if (table.name.toLowerCase().includes(q)) inName.push(table)
    else if (
      table.comment?.toLowerCase().includes(q) ||
      table.columns.some((column) => column.name.toLowerCase().includes(q))
    ) {
      elsewhere.push(table)
    }
  }
  return [...inName, ...elsewhere]
}
