import type { BundleDataset, BundleField } from '@dashboard/shared'
import { Calculator } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/ui/Button'
import { CloseButton } from '../../components/ui/CloseButton'
import { Overlay } from '../../board/Overlay'
import { inLocale, useLocale } from '../../i18n/use-locale'
import { FieldIcon } from '../FieldPicker'
import { isTotalField } from '../fields'
import { FormulaFilterDialog } from './FormulaFilterDialog'
import { withParts, type Parts } from './model'

/** Which column readers may filter by, or a new one worked out with a formula. */
export function FieldDialog({
  code,
  datasets,
  onClose,
  onPick,
  onParts,
}: {
  code: string
  datasets: BundleDataset[]
  onClose: () => void
  onPick: (datasetId: string, field: BundleField) => void
  onParts: (next: (parts: Parts) => Parts) => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const [words, setWords] = useState('')
  const [making, setMaking] = useState(false)
  const asked = words.trim().toLowerCase()
  if (making) {
    return (
      <FormulaFilterDialog
        code={code}
        datasets={datasets}
        onClose={() => setMaking(false)}
        onSaved={(made) => {
          onParts((now) => {
            const dataset = now.datasets[made.datasetId]
            return dataset
              ? withParts(now, {
                  worksheets: {},
                  datasets: { [made.datasetId]: { ...dataset, fields: made.fields } },
                })
              : now
          })
          onPick(made.datasetId, made.field)
        }}
      />
    )
  }
  return (
    <Overlay
      label={t('editor.pickField.title')}
      onClose={onClose}
      className="flex max-h-full max-w-lg flex-col p-5 sm:p-6"
    >
      <header className="flex shrink-0 items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">{t('editor.pickField.title')}</h2>
          <p className="text-sm text-ink-muted">{t('editor.pickField.lead')}</p>
        </div>
        <CloseButton onClick={onClose} first={false} />
      </header>
      <input
        type="search"
        data-autofocus
        value={words}
        onChange={(event) => setWords(event.target.value)}
        aria-label={t('editor.searchField')}
        placeholder={t('editor.searchField')}
        className="my-3 min-h-11 w-full shrink-0 rounded-lg border border-line-strong bg-surface px-3 text-sm"
      />
      <div className="min-h-0 flex-1 overflow-y-auto">
        {datasets.map((dataset) => {
          const fields = Object.values(dataset.fields)
            .filter((field) => !isTotalField(field))
            .filter((field) =>
              inLocale(locale, field.label, field.label_en).toLowerCase().includes(asked),
            )
            .sort((a, b) => Number(a.role === 'MEASURE') - Number(b.role === 'MEASURE'))
          if (fields.length === 0) return null
          return (
            <section key={dataset.id} aria-label={dataset.name} className="pb-3">
              <h3 className="sticky top-0 bg-surface py-1.5 text-xs font-semibold text-ink-muted">
                {inLocale(locale, dataset.name, dataset.name_en)}
              </h3>
              <ul>
                {fields.map((field) => (
                  <li key={field.id}>
                    <button
                      type="button"
                      onClick={() => onPick(dataset.id, field)}
                      className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-sm hover:bg-brand-50"
                    >
                      <FieldIcon field={field} />
                      <span className="min-w-0 break-words">
                        {inLocale(locale, field.label, field.label_en)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
      </div>
      {datasets.length > 0 && (
        <footer className="shrink-0 space-y-1 border-t border-line pt-3">
          <Button variant="secondary" icon={Calculator} onClick={() => setMaking(true)}>
            {t('editor.formulaFilter.open')}
          </Button>
          <p className="text-xs text-ink-muted">{t('editor.formulaFilter.openHint')}</p>
        </footer>
      )}
    </Overlay>
  )
}
