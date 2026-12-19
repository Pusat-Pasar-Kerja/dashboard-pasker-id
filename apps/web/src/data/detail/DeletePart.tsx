import type { DatasetDetail } from '@dashboard/shared'
import { useMutation } from '@tanstack/react-query'
import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/Dialog'
import { FormAlert } from '../../components/ui/Form'
import { Section } from '../../components/ui/Section'
import { useToast } from '../../components/ui/toast-context'
import { useContentList } from '../../hooks/queries'
import { inLocale, useLocale } from '../../i18n/use-locale'
import { apiErrorText } from '../../lib/api-errors'
import { spacePath } from '../../lib/home'
import { useDataSource } from '../../services/use-data-source'
import { useDataChanged } from '../use-data-changed'

/** Deleting says first what still uses the data; the server has the last word. */
export function DeletePart({ code, dataset }: { code: string; dataset: DatasetDetail }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const ds = useDataSource()
  const toast = useToast()
  const navigate = useNavigate()
  const changed = useDataChanged()
  const [asking, setAsking] = useState(false)
  const charts = useContentList(code, 'WORKSHEET', asking && dataset.worksheet_count > 0)
  const name = inLocale(locale, dataset.name, dataset.name_en)
  const users = [
    ...(charts.data ?? [])
      .filter((chart) => chart.dataset_name === dataset.name)
      .map((chart) => inLocale(locale, chart.title, chart.title_en)),
    ...dataset.relations
      .filter((relation) => relation.right_dataset.id === dataset.id)
      .map((relation) => relation.left_dataset.name),
  ]
  const used = dataset.worksheet_count > 0 || users.length > 0
  const remove = useMutation({
    mutationFn: () => ds.deleteDataset(code, dataset.id),
    onSuccess: async () => {
      setAsking(false)
      await navigate(spacePath(code, 'data'), { replace: true })
      void changed()
      toast.show(t('data.remove.done', { name }))
    },
  })
  return (
    <Section title={t('data.remove.title')} description={t('data.remove.hint')}>
      <Button
        variant="secondary"
        icon={Trash2}
        className="text-danger"
        onClick={() => {
          remove.reset()
          setAsking(true)
        }}
      >
        {t('data.remove.button')}
      </Button>
      <ConfirmDialog
        open={asking}
        title={t('data.remove.ask', { name })}
        body={used ? t('data.remove.usedBody') : t('data.remove.body')}
        confirmLabel={t('data.remove.button')}
        busy={remove.isPending}
        confirmDisabled={used}
        onConfirm={() => remove.mutate()}
        onCancel={() => setAsking(false)}
      >
        {used && (
          <div className="mt-3 text-sm">
            <p className="font-medium">
              {t('data.remove.usedBy', { count: Math.max(dataset.worksheet_count, users.length) })}
            </p>
            {users.length > 0 ? (
              <ul className="mt-1 max-h-40 list-disc overflow-y-auto pl-5 break-words text-ink-muted">
                {users.map((user, i) => (
                  <li key={i}>{user}</li>
                ))}
              </ul>
            ) : (
              charts.isPending && <p className="mt-1 text-ink-muted">{t('removal.checking')}</p>
            )}
          </div>
        )}
        <div className="mt-3 empty:hidden">
          <FormAlert message={remove.isError ? apiErrorText(t, remove.error) : null} />
        </div>
      </ConfirmDialog>
    </Section>
  )
}
