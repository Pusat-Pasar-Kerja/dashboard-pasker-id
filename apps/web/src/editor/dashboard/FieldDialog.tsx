import type { BundleDataset, BundleField } from '@dashboard/shared'
import { X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Overlay } from '../../board/Overlay'
import { inLocale, useLocale } from '../../i18n/use-locale'
import { FieldIcon } from '../FieldPicker'
import { isTotalField } from '../fields'

/** Which column readers may filter by. */
export function FieldDialog({
  datasets,
  onClose,
  onPick,
}: {
  datasets: BundleDataset[]
  onClose: () => void
  onPick: (datasetId: string, field: BundleField) => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const [words, setWords] = useState('')
  const asked = words.trim().toLowerCase()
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
        <button
          type="button"
          onClick={onClose}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-neutral-soft"
        >
          <X aria-hidden="true" className="size-5" />
          <span className="sr-only">{t('actions.close')}</span>
        </button>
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
    </Overlay>
  )
}
