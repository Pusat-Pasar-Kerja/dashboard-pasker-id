import type { BundleField, DateGrain } from '@dashboard/shared'
import { useQuery } from '@tanstack/react-query'
import { hasFigures } from '../../board/source'
import { memberText } from '../../charts/shape'
import { useChartWords } from '../../charts/words'
import { useLocale } from '../../i18n/use-locale'
import { useDataSource } from '../../services/use-data-source'

export interface MemberChoice {
  key: string | null
  label: string
}

/** The members of one field, to choose from. Groups that are too small never show up. */
export function useMembers(
  code: string,
  datasetId: string,
  field: BundleField,
  grain: DateGrain | undefined,
  enabled = true,
) {
  const ds = useDataSource()
  const locale = useLocale()
  const words = useChartWords()
  const query = {
    dims: [{ field: field.id, ...(grain && { grain }) }],
    measures: [],
    filters: [],
    sort: { by: 'LABEL' as const, dir: 'ASC' as const, measure: 0 },
  }
  const answer = useQuery({
    queryKey: ['figures', `draft:${code}`, JSON.stringify([datasetId, query])],
    queryFn: async () => {
      const { results } = await ds.askMany(code, [{ key: 'pilihan', dataset_id: datasetId, query }])
      return results.pilihan ?? { error: 'BROKEN' as const }
    },
    enabled,
    staleTime: 5 * 60_000,
  })
  const dim = { type: field.type, grain: grain ?? null }
  const label = (key: string | null) => memberText(dim, key, locale, words)
  const members: MemberChoice[] = hasFigures(answer.data)
    ? answer.data.rows.map((row) => ({ key: row.d[0] ?? null, label: label(row.d[0] ?? null) }))
    : []
  return { ...answer, members, label }
}
