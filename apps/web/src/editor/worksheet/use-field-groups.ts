import type { DatasetSchemaDto, BundleField } from '@dashboard/shared'
import { useTranslation } from 'react-i18next'
import type { FieldGroup } from '../FieldPicker'
import { isTotalField } from '../fields'
import { isDateField } from './model'

/** Fields by what they are for: names and days to group by, figures to add up. */
export function useFieldGroups(schema: DatasetSchemaDto) {
  const { t } = useTranslation()
  const own = Object.values(schema.fields)
  const names = own.filter((field) => field.role === 'DIMENSION' && !isDateField(field))
  const days = own.filter((field) => isDateField(field))
  const figures = own.filter((field) => field.role === 'MEASURE' && !isDateField(field))
  const other = schema.related.map((data) => ({ title: data.dataset_name, fields: data.fields }))
  const group = (title: string, fields: BundleField[]): FieldGroup[] =>
    fields.length > 0 ? [{ title, fields }] : []
  const plain = (fields: BundleField[]) => fields.filter((field) => !isTotalField(field))
  return {
    /** Anything that can form groups. */
    categories: [
      ...group(t('editor.group.names'), names),
      ...group(t('editor.group.days'), days),
      ...group(t('editor.group.figures'), plain(figures)),
      ...other.map((g) => ({ ...g, fields: plain(g.fields) })),
    ],
    figures: [
      ...group(t('editor.group.figures'), figures),
      ...group(t('editor.group.count'), names),
      ...other,
    ],
  }
}
