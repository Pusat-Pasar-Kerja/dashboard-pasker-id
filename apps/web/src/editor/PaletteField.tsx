import { PALETTES, type PaletteName } from '@dashboard/shared'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { paletteColors } from '../charts/palette'
import { useChartTheme } from '../charts/theme'

/** Colour families to choose from, drawn with their own colours. */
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
  const choices: (PaletteName | undefined)[] = inherit ? [undefined, ...PALETTES] : [...PALETTES]
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1 text-xs font-semibold">{label}</legend>
      {/* With an odd count the last family takes the whole row, so the grid stays even. */}
      <div className="grid grid-cols-2 gap-1.5">
        {choices.map((choice) => (
          <label
            key={choice ?? 'inherit'}
            className="relative flex min-h-12 cursor-pointer flex-col justify-center gap-1 rounded-lg border border-line px-2 py-1.5 last:odd:col-span-2 text-xs font-medium hover:border-brand-300 has-checked:border-brand-600 has-checked:bg-brand-50 has-checked:font-bold has-focus-visible:outline-2 has-focus-visible:outline-brand-500"
          >
            <input
              type="radio"
              name={name}
              checked={choice === value}
              onChange={() => onValue(choice)}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
            {choice ? t(`editor.palette.${choice}`) : inherit}
            {choice && (
              <span aria-hidden="true" className="flex h-2 overflow-hidden rounded-full">
                {paletteColors(choice, dark)
                  .slice(0, 6)
                  .map((color) => (
                    <span key={color} className="flex-1" style={{ background: color }} />
                  ))}
              </span>
            )}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
