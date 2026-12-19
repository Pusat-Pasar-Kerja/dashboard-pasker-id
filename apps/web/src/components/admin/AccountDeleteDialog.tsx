import type { AdminUserDto } from '@dashboard/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useLocale } from '../../i18n/use-locale'
import { apiErrorText } from '../../lib/api-errors'
import { formatNumber } from '../../lib/format'
import { useDataSource } from '../../services/use-data-source'
import { ConfirmDialog } from '../ui/Dialog'
import { FormAlert } from '../ui/Form'
import { useToast } from '../ui/toast-context'

/** Says first what the account has done, because that decides what deleting it means. */
export function AccountDeleteDialog({
  account,
  open,
  onClose,
}: {
  account: AdminUserDto
  open: boolean
  onClose: () => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const ds = useDataSource()
  const toast = useToast()
  const queryClient = useQueryClient()
  const history = useQuery({
    queryKey: ['account-history', account.id],
    queryFn: () => ds.getUserHistory(account.id),
    enabled: open,
    // Always the present state: the numbers decide what the dialog promises.
    staleTime: 0,
    gcTime: 0,
  })
  const remove = useMutation({
    mutationFn: () => ds.deleteUser(account.id),
    onSuccess: () => {
      for (const key of ['admin-users', 'members', 'workspaces', 'reset-links']) {
        void queryClient.invalidateQueries({ queryKey: [key] })
      }
      toast.show(t('removal.account.done', { name: account.display_name }))
      onClose()
    },
  })
  const data = history.data
  const count = (value: number) => formatNumber(value, locale)

  return (
    <ConfirmDialog
      open={open}
      title={t('removal.account.title', { name: account.display_name })}
      body={
        <div className="space-y-2">
          <p>
            {!data
              ? t('removal.checking')
              : data.erasable
                ? t('removal.account.removableBody')
                : t('removal.account.retireBody', {
                    dashboards: count(data.dashboards),
                    worksheets: count(data.worksheets),
                    stories: count(data.stories),
                    datasets: count(data.datasets),
                  })}
          </p>
          <p className="font-semibold text-ink">{t('removal.irreversible')}</p>
        </div>
      }
      confirmLabel={t('removal.account.confirm')}
      confirmDisabled={!data}
      busy={remove.isPending}
      onConfirm={() => remove.mutate()}
      onCancel={() => {
        remove.reset()
        onClose()
      }}
    >
      <div className="mt-3">
        <FormAlert
          message={
            history.isError
              ? apiErrorText(t, history.error)
              : remove.isError
                ? apiErrorText(t, remove.error)
                : null
          }
        />
      </div>
    </ConfirmDialog>
  )
}
