import { useTranslation } from 'react-i18next'
import { LOGOS } from './logos'

/**
 * The Kemnaker and Pasker ID logos on a white plate. The logos belong to the institution and
 * may never be recoloured, filtered or stretched, so the plate stays white in every theme and
 * each picture keeps its own proportions.
 */
export function LogoPlate() {
  const { t } = useTranslation()
  return (
    <div className="logo-plate flex shrink-0 items-center gap-3 rounded-xl px-3 py-2 shadow-sm">
      <img
        src={LOGOS.kemnaker.src}
        alt={t('board.logos.kemnaker')}
        width={LOGOS.kemnaker.width}
        height={LOGOS.kemnaker.height}
        className="h-11 w-auto"
      />
      <span aria-hidden="true" className="h-9 w-px bg-[#d3dae4]" />
      <img
        src={LOGOS.pasker.src}
        alt={t('board.logos.pasker')}
        width={LOGOS.pasker.width}
        height={LOGOS.pasker.height}
        className="h-7.5 w-auto"
      />
    </div>
  )
}
