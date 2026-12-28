import { isAggregate, type DatasetFieldDto, type FormulaResult } from '@dashboard/shared'
import { CircleAlert, CircleCheck } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { inLocale, useLocale } from '../../i18n/use-locale'
import { functionPattern, FUNCTIONS, insertText, isTotal } from '../fields'
import { columnsFor, TEMPLATES, templateFormula, templateWordKey } from '../formula-templates'
import { QuickSearch } from '../sql/TableTree'

/** The text around the place that is wrong, so nobody has to count characters. */
const near = (text: string, at: number) => text.slice(at, at + 24).trim()

/**
 * A formula with help beside it: what is wrong while typing, and the functions and columns
 * one click away. Nothing here runs the formula; the server works it out.
 */
export function FormulaInput({
  value,
  onChange,
  checked,
  fields,
  self,
  tried,
  examples = true,
  perRow = false,
}: {
  value: string
  onChange: (value: string) => void
  checked: FormulaResult
  fields: DatasetFieldDto[]
  /** The calculated field itself: it cannot use its own result. */
  self: string | null
  /** Someone tried to save: an empty formula is a problem now. */
  tried: boolean
  /** Ready-made formulas to start from while the box is empty. */
  examples?: boolean
  /** For a filter, which picks rows: the functions that add rows up are left out. */
  perRow?: boolean
}) {
  const { t, i18n } = useTranslation()
  const locale = useLocale()
  const id = useId()
  const text = useRef<HTMLTextAreaElement>(null)
  const [words, setWords] = useState('')
  const empty = value.trim() === ''
  const wrong = !checked.ok && (!empty || tried)
  const usable = fields.filter(
    (field) =>
      field.field_key !== self &&
      !isTotal(field, fields) &&
      (!words ||
        `${field.label} ${field.label_en ?? ''} ${field.field_key}`
          .toLowerCase()
          .includes(words.toLowerCase())),
  )
  const place = !checked.ok ? near(value, checked.at) : ''
  // Each example uses the likeliest column of its kind; there is none for a kind it lacks.
  const starts =
    examples && empty
      ? TEMPLATES.flatMap((key) => {
          const column = columnsFor(key, fields).find((field) => field.field_key !== self)
          if (!column) return []
          // The words become values in the data, shown as they are in both languages.
          const say = (word: string) => i18n.getFixedT('id')(templateWordKey(key, word))
          return [{ key, formula: templateFormula(key, column.field_key, say, locale) }]
        })
      : []
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="min-w-0">
        <label htmlFor={id} className="mb-1 block text-sm font-medium">
          {t('data.formula.label')}
          <span aria-hidden="true" className="text-danger">
            {' '}
            *
          </span>
        </label>
        <textarea
          ref={text}
          id={id}
          rows={5}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          maxLength={2000}
          value={value}
          aria-required
          aria-invalid={wrong || undefined}
          aria-describedby={`${id}-state ${id}-hint`}
          placeholder={
            perRow ? "IF([jumlah] >= 10, 'Besar', 'Kecil')" : 'SUM([diterima]) / SUM([lamaran])'
          }
          onChange={(event) => onChange(event.target.value)}
          className={`w-full rounded-lg border bg-surface px-3 py-2 font-mono text-sm leading-6 text-ink placeholder:text-ink-muted/70 focus:border-brand-500 ${
            wrong ? 'border-danger' : 'border-line-strong'
          }`}
        />
        <div id={`${id}-state`} role="status" className="mt-1 min-h-10 text-sm">
          {wrong && (
            <p className="flex items-start gap-1.5 text-danger">
              <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              <span className="min-w-0 break-words">
                {t(`server.formula.${checked.error}`, { detail: checked.detail ?? place })}
                {place && checked.error !== 'UNKNOWN_FIELD' && checked.at > 0 && (
                  <>
                    {' '}
                    {t('data.formula.near')} <code className="font-mono">{place}</code>
                  </>
                )}
              </span>
            </p>
          )}
          {checked.ok && (
            <p className="flex items-start gap-1.5 text-success">
              <CircleCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              <span>
                {t('data.formula.ok', { type: t(`data.formula.result.${checked.type}`) })}{' '}
                {checked.aggregate ? t('data.formula.total') : t('data.formula.perRow')}
              </span>
            </p>
          )}
        </div>
        <p id={`${id}-hint`} className="mt-1 text-xs text-ink-muted">
          {t('data.formula.hint')}
        </p>
        {starts.length > 0 && (
          <div className="mt-3">
            <h4 className="text-sm font-medium">{t('data.formula.examples')}</h4>
            <p className="mb-1.5 text-xs text-ink-muted">{t('data.formula.examplesHint')}</p>
            <ul className="grid gap-1.5 sm:grid-cols-2">
              {starts.map(({ key, formula }) => (
                <li key={key}>
                  <button
                    type="button"
                    onClick={() => onChange(formula)}
                    className="block min-h-11 w-full rounded-lg border border-line px-2.5 py-1.5 text-left hover:bg-brand-50"
                  >
                    <span className="block text-sm font-semibold break-words">
                      {t(`editor.formulaFilter.template.${key}.title`)}
                    </span>
                    <code className="block font-mono text-xs break-all text-ink-muted">
                      {formula}
                    </code>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-1">
        <div className="min-w-0">
          <h4 className="mb-1.5 text-sm font-medium">{t('data.formula.columns')}</h4>
          <QuickSearch label={t('data.formula.searchColumns')} value={words} onChange={setWords} />
          <ul className="mt-2 max-h-44 overflow-y-auto rounded-lg border border-line p-1">
            {usable.map((field) => (
              <li key={field.id}>
                <button
                  type="button"
                  onClick={() => insertText(text.current, `[${field.field_key}]`, onChange)}
                  className="block min-h-9 w-full rounded-md px-2 py-1 text-left text-sm hover:bg-brand-50 pointer-coarse:min-h-11"
                >
                  <span className="block break-words">
                    {inLocale(locale, field.label, field.label_en)}
                  </span>
                  <code className="block font-mono text-xs break-all text-ink-muted">
                    [{field.field_key}]
                  </code>
                </button>
              </li>
            ))}
            {usable.length === 0 && (
              <li className="px-2 py-3 text-sm text-ink-muted">{t('states.noSearchResult')}</li>
            )}
          </ul>
        </div>
        <div className="min-w-0">
          <h4 className="mb-1.5 text-sm font-medium">{t('data.formula.functions')}</h4>
          <ul className="max-h-56 overflow-y-auto rounded-lg border border-line p-1">
            {FUNCTIONS.filter((fn) => !perRow || !isAggregate(fn)).map((fn) => (
              <li key={fn}>
                <button
                  type="button"
                  onClick={() =>
                    insertText(text.current, functionPattern(fn, locale), onChange, true)
                  }
                  className="block min-h-9 w-full rounded-md px-2 py-1 text-left hover:bg-brand-50 pointer-coarse:min-h-11"
                >
                  <code className="block font-mono text-xs font-semibold break-words text-brand-700">
                    {functionPattern(fn, locale)}
                  </code>
                  <span className="block text-xs break-words text-ink-muted">
                    {t(`data.functions.${fn}`)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}
