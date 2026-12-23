import type { PaletteName } from '@dashboard/shared'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { PALETTE_GROUPS, paletteColors } from '../charts/palette'
import { useChartTheme } from '../charts/theme'

const CHOICE =
  'relative flex min-h-12 cursor-pointer flex-col justify-center gap-1 rounded-lg border border-line px-2 py-1.5 text-xs font-medium hover:border-brand-300 has-checked:border-brand-600 has-checked:bg-brand-50 has-checked:font-bold has-focus-visible:outline-2 has-focus-visible:outline-brand-500'

/**
 * Colour families to choose from, drawn with their own colours and grouped by their first
 * colour, so twenty-three of them stay easy to look through.
 */
export function PaletteField({
  label,
  value,
  inherit,
  onValue,
}: {
  label: string
  value: PaletteName | undefined
  /** Name of the choice "same as the dashboard", when there is one. */
  inherit?: string
  onValue: (value: PaletteName | undefined) => void
}) {
  const { t } = useTranslation()
  const name = useId()
  const { dark } = useChartTheme()
  const choice = (palette: PaletteName | undefined, extra = '') => (
    <label key={palette ?? 'inherit'} className={`${CHOICE} ${extra}`}>
      <input
        type="radio"
        name={name}
        checked={palette === value}
        onChange={() => onValue(palette)}
        className="absolute inset-0 cursor-pointer opacity-0"
      />
      {palette ? t(`editor.palette.${palette}`) : inherit}
      {palette && (
        <span aria-hidden="true" className="flex h-2 overflow-hidden rounded-full">
          {paletteColors(palette, dark)
            .slice(0, 6)
            .map((color) => (
              <span key={color} className="flex-1" style={{ background: color }} />
            ))}
        </span>
      )}
    </label>
  )
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="mb-1 text-xs font-semibold">{label}</legend>
      {inherit && <div className="grid">{choice(undefined)}</div>}
      {PALETTE_GROUPS.map((group) => (
        <div key={group.key} role="group" aria-labelledby={`${name}-${group.key}`}>
          <p id={`${name}-${group.key}`} className="mb-1 text-xs font-semibold text-ink-muted">
            {t(`editor.palette.groups.${group.key}`)}
          </p>
          {/* With an odd count the last family takes the whole row, so the grid stays even. */}
          <div className="grid grid-cols-2 gap-1.5">
            {group.palettes.map((palette) => choice(palette, 'last:odd:col-span-2'))}
          </div>
        </div>
      ))}
    </fieldset>
  )
}
