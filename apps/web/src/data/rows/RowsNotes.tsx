import type { RowsPage } from '@dashboard/shared'
import { IdCard, KeyRound, ShieldCheck, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge, type Tone } from '../../components/ui/Badge'
import { useLocale } from '../../i18n/use-locale'
import { formatNumber } from '../../lib/format'

export type RowsLevel = RowsPage['level'] | 'ADMIN'

const LEVEL_LOOK: Record<RowsLevel, { tone: Tone; icon: LucideIcon }> = {
  MASKED: { tone: 'info', icon: ShieldCheck },
  FULL: { tone: 'brand', icon: IdCard },
  ADMIN: { tone: 'neutral', icon: KeyRound },
}

/** The level the rows are shown at, the same on the data page and on a dashboard. */
export function LevelLine({ level, people }: { level: RowsLevel; people: boolean }) {
  const { t } = useTranslation()
  const look = LEVEL_LOOK[level]
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
      <Badge tone={look.tone} icon={look.icon} label={t(`data.row.level.${level}`)} />
      <span className="text-ink-muted">
        {t(`data.row.levelLine.${level}`)}
        {people && ` ${t('data.row.logged')}`}
      </span>
    </p>
  )
}

/** Rows about people below level 2: what was blanked, and how many people stay out. */
export function MaskedNote({ withheld }: { withheld: number }) {
  const { t } = useTranslation()
  const locale = useLocale()
  return (
    <div className="flex items-start gap-3 rounded-xl bg-info-soft p-4 text-sm text-info">
      <ShieldCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
      <div className="min-w-0 space-y-1">
        <p className="font-semibold">{t('data.row.maskedTitle')}</p>
        <p>{t('data.row.maskedBody')}</p>
        {withheld > 0 && (
          <p>
            {t('data.row.withheld', {
              count: withheld,
              people: formatNumber(withheld, locale),
            })}
          </p>
        )}
      </div>
    </div>
  )
}
