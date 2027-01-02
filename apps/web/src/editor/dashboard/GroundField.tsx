import type { DashboardTheme } from '@dashboard/shared'
import { Check as CheckIcon } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { GROUNDS, groundName, readableGround } from '../../board/board-look'
import { Segments } from '../../components/ui/Segments'
import { Check } from '../controls'
import { ColorCode } from '../worksheet/Colors'

type Kind = 'SOFT' | 'COLOR' | 'PLAIN'

/**
 * "Latar Halaman": the page around the cards. By default a pale wash of the colour set; else
 * one of twelve soft colours, a code of one's own, or none. A colour too dark to read text on
 * is softened by itself, and the panel says so.
 */
export function GroundField({
  theme,
  setTheme,
}: {
  theme: DashboardTheme
  setTheme: (next: Partial<DashboardTheme>) => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const chosen = theme.background_color?.toLowerCase() ?? null
  const kind: Kind = theme.background === 'PLAIN' ? 'PLAIN' : chosen ? 'COLOR' : 'SOFT'
  const pick = (color: string) => setTheme({ background: 'SOFT', background_color: color })
  const softened =
    chosen && readableGround(chosen, theme.palette ?? 'PASKER') !== chosen && !groundName(chosen)
  return (
    <div className="space-y-2.5">
      <Segments
        label={t('editor.look.background')}
        value={kind}
        options={(['SOFT', 'COLOR', 'PLAIN'] as const).map((value) => ({
          value,
          label: t(`editor.look.backgrounds.${value}`),
        }))}
        onValue={(next) =>
          next === 'COLOR'
            ? pick(chosen ?? GROUNDS[0].color)
            : setTheme({ background: next, background_color: undefined })
        }
      />
      {kind !== 'COLOR' && (
        <p className="text-xs leading-snug text-ink-muted">
          {t(`editor.look.backgroundHints.${kind}`)}
        </p>
      )}
      {kind === 'COLOR' && (
        <>
          <div role="group" aria-labelledby={id}>
            <p id={id} className="mb-1 text-xs font-semibold text-ink-muted">
              {t('editor.look.groundColors')}
            </p>
            <div className="grid grid-cols-6 gap-1">
              {GROUNDS.map((ground) => {
                const name = t(`editor.look.grounds.${ground.key}`)
                const on = chosen === ground.color
                return (
                  <button
                    key={ground.key}
                    type="button"
                    aria-label={name}
                    title={name}
                    aria-pressed={on}
                    onClick={() => pick(ground.color)}
                    className="flex aspect-square min-h-11 w-full items-center justify-center rounded-lg border-2 border-transparent hover:border-line-strong aria-pressed:border-brand-800"
                  >
                    {/* Pale on a white panel: a thin edge keeps every swatch in sight. */}
                    <span
                      className="flex size-[78%] items-center justify-center rounded-md border border-line-strong"
                      style={{ backgroundColor: ground.color }}
                    >
                      {on && <CheckIcon aria-hidden="true" className="size-4 text-[#1d2939]" />}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
          <ColorCode value={chosen} onValue={pick} />
          {softened && (
            <p role="status" className="text-xs leading-snug text-ink-muted">
              {t('editor.look.groundSoftened')}
            </p>
          )}
        </>
      )}
      <Check
        label={t('editor.look.sources')}
        hint={t('editor.look.sourcesHint')}
        checked={theme.sources !== false}
        onValue={(on) => setTheme({ sources: on ? undefined : false })}
      />
    </div>
  )
}
