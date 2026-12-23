import type { CanvasItem, DashboardBundle } from '@dashboard/shared'
import { Check } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { isFramed } from '../../board/card-look'
import { moreColors, paletteColors } from '../../charts/palette'
import { tintIsReadable } from '../../charts/tint'
import { Group } from '../controls'
import { ColorCode, Swatches } from '../worksheet/Colors'
import type { SetConfig } from './ItemPanel'

/**
 * One colour for one thing: the dashboard's own, a colour of its palette, any other colour on
 * offer, or a code typed in. The same choice for a card, a button and a solid text.
 */
function ColorChoice({
  title,
  hint,
  value,
  palette,
  onValue,
  note,
}: {
  title: string
  hint: string
  value: string | null
  /** The palette's own colours, light steps. */
  palette: string[]
  onValue: (color: string | undefined) => void
  note?: ReactNode
}) {
  const { t } = useTranslation()
  return (
    <Group title={title} hint={hint}>
      <button
        type="button"
        aria-pressed={!value}
        onClick={() => onValue(undefined)}
        className="flex min-h-11 w-full items-center gap-2 rounded-lg border border-line-strong px-3 text-left text-sm font-semibold hover:bg-brand-50 aria-pressed:border-brand-600 aria-pressed:bg-brand-50"
      >
        <span className="min-w-0 flex-1">{t('editor.palette.inherit')}</span>
        {!value && <Check aria-hidden="true" className="size-4 shrink-0 text-brand-700" />}
      </button>
      <Swatches
        title={t('editor.style.paletteColors')}
        colors={palette}
        value={value}
        onPick={onValue}
      />
      <Swatches
        title={t('editor.style.moreColors')}
        colors={moreColors(palette)}
        value={value}
        onPick={onValue}
      />
      <ColorCode value={value} onValue={onValue} />
      {note}
    </Group>
  )
}

/**
 * "Warna Kartu" of one card: the dashboard's choice, or any colour, for example red for the
 * cards of one section and violet for the next. Every colour on offer keeps its text at 4.5:1
 * (tint.test.ts); a code that would not leaves the card white, and says so.
 */
export function CardTintField({
  bundle,
  item,
  set,
}: {
  bundle: DashboardBundle
  item: CanvasItem
  set: SetConfig
}) {
  const { t } = useTranslation()
  // Only a card has a ground to colour: a chart without its frame or a plain text has none.
  if (!isFramed(item)) return null
  const tint = item.config.tint ?? null
  return (
    <ColorChoice
      title={t('editor.item.tint')}
      hint={t('editor.item.tintHint')}
      value={tint}
      palette={paletteColors(bundle.theme.palette ?? 'PASKER', false)}
      onValue={(color) => set({ tint: color })}
      note={
        tint && !tintIsReadable(tint) ? (
          <p role="status" className="text-xs leading-snug text-warning">
            {t('editor.item.tintWeak')}
          </p>
        ) : null
      }
    />
  )
}

/**
 * The colour of a button, or of a text on a solid ground ("Pekat"). Its letters turn white
 * or dark by themselves (board/board-look.ts), so every colour stays readable.
 */
export function FillColorField({
  bundle,
  item,
  set,
}: {
  bundle: DashboardBundle
  item: CanvasItem
  set: SetConfig
}) {
  const { t } = useTranslation()
  const kind = item.type === 'BUTTON' ? 'BUTTON' : item.config.tone === 'BRAND' ? 'TEXT' : null
  if (!kind) return null
  return (
    <ColorChoice
      title={t(`editor.item.fill.${kind}`)}
      hint={t('editor.item.fillHint')}
      value={item.config.color ?? null}
      palette={paletteColors(bundle.theme.palette ?? 'PASKER', false)}
      onValue={(color) => set({ color })}
    />
  )
}
