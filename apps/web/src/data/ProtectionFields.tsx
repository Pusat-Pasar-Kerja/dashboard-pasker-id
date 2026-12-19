import { CLASSIFICATIONS, MIN_PEOPLE_CELL, type Classification } from '@dashboard/shared'
import { Globe, Lock, LockKeyhole, Table2, UsersRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { SelectField, TextField } from '../components/ui/Form'
import { ChoiceCards } from './ChoiceCards'

const ICONS = { TERBUKA: Globe, TERBATAS: Lock, TERTUTUP: LockKeyhole }

/** How far the figures may travel. Opening them to the public is an administrator's call. */
export function ClassificationChoice({
  value,
  current,
  isAdmin,
  onChange,
}: {
  value: Classification
  /** What it is now: an editor may keep data open that is already open. */
  current?: Classification
  isAdmin: boolean
  onChange: (value: Classification) => void
}) {
  const { t } = useTranslation()
  return (
    <ChoiceCards
      legend={t('data.protect.classification')}
      hint={t('data.protect.classificationHint')}
      columns={3}
      value={value}
      onChange={onChange}
      choices={CLASSIFICATIONS.map((code) => ({
        value: code,
        label: t(`data.classification.${code}`),
        hint: t(`data.classificationMeaning.${code}`),
        icon: ICONS[code],
        blocked:
          code === 'TERBUKA' && !isAdmin && current !== 'TERBUKA'
            ? t('data.protect.openByAdmin')
            : undefined,
      }))}
    />
  )
}

/** Is this about people? And if so: which column counts them, and how small may a group be? */
export function PeopleFields({
  people,
  peopleKey,
  minCell,
  columns,
  locked = false,
  least = MIN_PEOPLE_CELL,
  errors,
  onChange,
}: {
  people: boolean | null
  /** Empty = every row is one person. */
  peopleKey: string
  minCell: string
  columns: { key: string; label: string }[]
  /** Lowering the protection of people is an administrator's call. */
  locked?: boolean
  /** Smallest group this person may allow. */
  least?: number
  errors: { people?: string; min_cell?: string }
  onChange: (change: { people?: boolean; people_key?: string; min_cell?: string }) => void
}) {
  const { t } = useTranslation()
  return (
    <div className="space-y-4">
      <ChoiceCards
        legend={t('data.protect.people')}
        hint={t('data.protect.peopleHint')}
        value={people === null ? null : people ? 'YES' : 'NO'}
        error={errors.people}
        onChange={(value) => onChange({ people: value === 'YES' })}
        choices={[
          {
            value: 'YES',
            label: t('data.protect.peopleYes'),
            hint: t('data.protect.peopleYesHint'),
            icon: UsersRound,
          },
          {
            value: 'NO',
            label: t('data.protect.peopleNo'),
            hint: t('data.protect.peopleNoHint'),
            icon: Table2,
            blocked: locked ? t('data.protect.lowerByAdmin') : undefined,
          },
        ]}
      />
      {people && (
        <div className="grid animate-fade-in items-start gap-4 sm:grid-cols-2">
          <SelectField
            label={t('data.protect.peopleKey')}
            hint={t('data.protect.peopleKeyHint')}
            required
            disabled={locked}
            value={peopleKey}
            onChange={(event) => onChange({ people_key: event.target.value })}
            options={[
              { value: '', label: t('data.protect.onePerRow') },
              ...columns.map((column) => ({ value: column.key, label: column.label })),
            ]}
          />
          <TextField
            label={t('data.protect.minCell')}
            hint={t('data.protect.minCellHint')}
            required
            type="number"
            inputMode="numeric"
            min={least}
            max={1000}
            value={minCell}
            error={errors.min_cell}
            onChange={(event) => onChange({ min_cell: event.target.value })}
          />
        </div>
      )}
    </div>
  )
}
