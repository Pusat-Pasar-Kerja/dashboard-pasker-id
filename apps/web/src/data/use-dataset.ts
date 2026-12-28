import type { DatasetDetail } from '@dashboard/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useToast } from '../components/ui/toast-context'
import type { DataSource } from '../services/data-source'
import { useDataSource } from '../services/use-data-source'
import { useDataChanged } from './use-data-changed'

const POLL_MS = 3000
const isReading = (dataset: DatasetDetail | undefined) => dataset?.latest?.status_code === 'RUNNING'

/** A dataset that keeps itself up to date while new figures are being read. */
export function useLiveDataset(code: string, id: string) {
  const ds = useDataSource()
  const changed = useDataChanged()
  const query = useQuery({
    queryKey: ['dataset', code, id],
    queryFn: () => ds.getDataset(code, id),
    refetchInterval: ({ state }) => (isReading(state.data) ? POLL_MS : false),
  })
  const reading = isReading(query.data)
  const was = useRef(reading)
  useEffect(() => {
    // The figures have arrived: lists and charts on the screen are asked again.
    if (was.current && !reading) void changed()
    was.current = reading
  }, [reading, changed])
  return query
}

export type DatasetChange = Parameters<DataSource['updateDataset']>[2]

/** Save some settings of a dataset. The answer is shown at once, the rest is asked again. */
export function useSaveDataset(
  code: string,
  id: string,
  onSaved?: (dataset: DatasetDetail) => void,
) {
  const { t } = useTranslation()
  const ds = useDataSource()
  const client = useQueryClient()
  const changed = useDataChanged()
  const toast = useToast()
  return useMutation({
    mutationFn: async (
      change: DatasetChange | ((newest: DatasetDetail) => DatasetChange | Promise<DatasetChange>),
    ) =>
      ds.updateDataset(
        code,
        id,
        // A list of fields is sent as a whole, so it starts from the newest one: a field a
        // colleague added in the meantime stays.
        typeof change === 'function' ? await change(await ds.getDataset(code, id)) : change,
      ),
    onSuccess: ({ dataset, refresh }) => {
      client.setQueryData(['dataset', code, id], dataset)
      void changed()
      toast.show(refresh ? t('data.savedReading') : t('data.saved'))
      onSaved?.(dataset)
    },
  })
}
