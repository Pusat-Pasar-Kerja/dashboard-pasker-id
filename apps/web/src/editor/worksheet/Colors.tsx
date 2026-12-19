import type { QueryResult } from '@dashboard/shared'
import { RotateCcw } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { MAX_COLORS, paletteColors } from '../../charts/palette'
import { isTime, shapeOf } from '../../charts/shape'
import { useChartWords } from '../../charts/words'
import { useLocale } from '../../i18n/use-locale'
import { IconButton } from '../controls'
import type { WorksheetDraft } from './model'
import type { SetStyle } from './StylePanel'

/** One colour for a single series, or a fixed colour for each member. */
export function Colors({
  draft,
  result,
  several,
  set,
}: {
  draft: WorksheetDraft
  result: QueryResult | null
  several: boolean
  set: SetStyle
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const words = useChartWords()
  const { style, chart_type: type, query } = draft
  const swatches = paletteColors(style.palette ?? 'PASKER', false)
  const shape = result ? shapeOf(result, locale, words) : null
  const byCategory = type === 'DONUT' || type === 'TREEMAP'
  if (!several && !byCategory) {
    return (
      <ColorChoice
        label={t('editor.style.color')}
        value={style.color}
        swatches={swatches}
        onValue={(color) => set({ color }, 'color')}
      />
    )
  }
  // Figures side by side have no members; their colours follow the order of the list.
  if (!shape || (!byCategory && !query.series)) return null
  const members = (
    byCategory ? shape.members : shape.series.flatMap((s) => (s.member ? [s.member] : []))
  ).filter((member) => !member.other && member.key !== null)
  if (members.length === 0 || (byCategory && shape.dim && isTime(shape.dim))) return null
  return (
    <details>
      <summary className="min-h-9 pointer-coarse:min-h-11 cursor-pointer py-2 text-xs font-semibold text-brand-700">
        {t('editor.style.memberColors')}
      </summary>
      <ul className="space-y-2">
        {members.slice(0, MAX_COLORS).map((member) => {
          const key = member.key as string
          return (
            <li key={key}>
              <ColorChoice
                label={member.label}
                value={style.colors?.[key]}
                swatches={swatches}
                onValue={(color) => {
                  const { [key]: _old, ...rest } = style.colors ?? {}
                  const colors = color ? { ...rest, [key]: color } : rest
                  set({ colors: Object.keys(colors).length > 0 ? colors : undefined }, `c-${key}`)
                }}
              />
            </li>
          )
        })}
      </ul>
    </details>
  )
}

function ColorChoice({
  label,
  value,
  swatches,
  onValue,
}: {
  label: string
  value: string | undefined
  swatches: string[]
  onValue: (color: string | undefined) => void
}) {
  const { t } = useTranslation()
  const id = useId()
  return (
    <div role="group" aria-label={label}>
      <p className="mb-1 text-xs font-semibold break-words">{label}</p>
      <div className="flex flex-wrap items-center gap-1">
        {swatches.map((color, i) => (
          <button
            key={color}
            type="button"
            aria-label={t('editor.style.swatch', { name: label, number: i + 1 })}
            aria-pressed={value === color}
            onClick={() => onValue(color)}
            className="inline-flex size-8 items-center justify-center rounded-lg border-2 pointer-coarse:size-11 border-transparent aria-pressed:border-brand-800"
          >
            <span className="size-5 rounded-md" style={{ background: color }} />
          </button>
        ))}
        <label htmlFor={id} className="sr-only">
          {t('editor.style.ownColor', { name: label })}
        </label>
        <input
          id={id}
          type="color"
          value={value ?? '#1f6cbc'}
          onChange={(event) => onValue(event.target.value)}
          className="h-8 w-10 cursor-pointer pointer-coarse:size-11 rounded border border-line-strong bg-surface p-0.5"
        />
        {value && (
          <IconButton
            icon={RotateCcw}
            label={t('editor.style.resetColor', { name: label })}
            onClick={() => onValue(undefined)}
          />
        )}
      </div>
    </div>
  )
}
