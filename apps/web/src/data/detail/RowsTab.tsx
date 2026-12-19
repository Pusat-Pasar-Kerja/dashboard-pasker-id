import { useTranslation } from 'react-i18next'
import { Section } from '../../components/ui/Section'
import { EmptyState } from '../../components/ui/States'
import { RowsView } from '../rows/RowsView'
import type { PartProps } from './EditForm'
import { GrantsPart } from './GrantsPart'
import { RowAccessPart } from './RowAccessPart'

/** The rows themselves; administrators also decide here who may open them. */
export function RowsTab(props: PartProps) {
  const { t } = useTranslation()
  const { code, dataset, isAdmin, editing } = props
  const granted = dataset.row_access_code === 'GRANTED'
  return (
    <div className="space-y-5">
      {isAdmin && <RowAccessPart {...props} />}
      {isAdmin && granted && (
        // Out of sight while the access itself is changed, but what was typed stays.
        <div hidden={editing !== null}>
          <GrantsPart code={code} dataset={dataset} guarded={editing === null} />
        </div>
      )}
      {dataset.can_view_rows ? (
        <RowsView code={code} dataset={dataset} />
      ) : (
        <Section>
          <EmptyState
            title={t('data.row.closedTitle')}
            description={granted ? t('data.row.closedGranted') : t('data.row.closed')}
          />
        </Section>
      )}
    </div>
  )
}
