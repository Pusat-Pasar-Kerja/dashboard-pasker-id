import type { CanvasItem, DashboardBundle } from '@dashboard/shared'
import { Check } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { paletteColors } from '../../charts/palette'
import { isFramed } from '../../board/card-look'
import { Group } from '../controls'
import { Swatches } from '../worksheet/Colors'
import type { SetConfig } from './ItemPanel'

/**
 * "Warna Kartu" of one card: the dashboard's choice, or one colour of its palette, for
 * example red for the cards of one section and violet for the next.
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
    <Group title={t('editor.item.tint')} hint={t('editor.item.tintHint')}>
      <button
        type="button"
        aria-pressed={!tint}
        onClick={() => set({ tint: undefined })}
        className="flex min-h-11 w-full items-center gap-2 rounded-lg border border-line-strong px-3 text-left text-sm font-semibold hover:bg-brand-50 aria-pressed:border-brand-600 aria-pressed:bg-brand-50"
      >
        <span className="min-w-0 flex-1">{t('editor.palette.inherit')}</span>
        {!tint && <Check aria-hidden="true" className="size-4 shrink-0 text-brand-700" />}
      </button>
      <Swatches
        title={t('editor.style.paletteColors')}
        colors={paletteColors(bundle.theme.palette ?? 'PASKER', false)}
        value={tint}
        onPick={(color) => set({ tint: color })}
      />
    </Group>
  )
}
