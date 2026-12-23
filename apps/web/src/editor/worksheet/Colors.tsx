import type { BundleField, ChartStyle, QueryResult } from '@dashboard/shared'
import { Check, ChevronDown, RotateCcw, TriangleAlert } from 'lucide-react'
import { useId, useMemo, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { treeOrder } from '../../charts/option'
import {
  chosenFigureColor,
  colorName,
  forTheme,
  hexColor,
  inkOn,
  MAX_COLORS,
  moreColors,
  otherColor,
  paletteColors,
} from '../../charts/palette'
import {
  foldSeries,
  isTime,
  shapeOf,
  slicesOf,
  type ChartWords,
  type Member,
  type Shape,
} from '../../charts/shape'
import { useChartTheme } from '../../charts/theme'
import { useChartWords } from '../../charts/words'
import { Popover } from '../../components/ui/Popover'
import { useLocale } from '../../i18n/use-locale'
import {
  colorPlan,
  MOST_LISTED,
  weakSpots,
  withFigureColor,
  withMemberColor,
  type MemberList,
  type WeakSpot,
} from './color-model'
import type { WorksheetDraft } from './model'
import type { SetStyle } from './StylePanel'
import { measureName } from './words'

/**
 * The colours of one chart: one main colour, one per figure, or one per member. The palette
 * gives every colour at first; whatever the editor picks holds in this chart only.
 */
export function Colors({
  draft,
  result,
  fields,
  set,
}: {
  draft: WorksheetDraft
  result: QueryResult | null
  fields: ReadonlyMap<string, BundleField>
  set: SetStyle
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const words = useChartWords()
  const { style, query } = draft
  const palette = paletteColors(style.palette ?? 'PASKER', false)
  const plan = colorPlan(draft)
  const shape = useMemo(
    () => (result ? shapeOf(result, locale, words) : null),
    [result, locale, words],
  )
  // Every change says what it leaves out, so the merge of SetStyle takes old choices away.
  const apply = (next: ChartStyle, step: string) =>
    set({ color: next.color, colors: next.colors, measure_colors: next.measure_colors }, step)
  const count = query.measures.length
  const main = chosenFigureColor(style, 0, 1)

  const members = membersOf(plan.members, shape, result, words).map((member, i) => ({
    member,
    fallback:
      plan.members === 'bars'
        ? (main ?? (palette[0] as string))
        : plan.members === 'boxes' && i >= MAX_COLORS
          ? otherColor(false)
          : (palette[i % palette.length] as string),
  }))
  const keys = members.map(({ member }) => member.key ?? '')
  if (!plan.main && !plan.figures && members.length === 0) return null
  return (
    <div className="space-y-3">
      {plan.main && (
        <ColorPicker
          label={t('editor.style.color')}
          selfNamed
          value={main}
          fallback={palette[0] as string}
          palette={palette}
          onValue={(color) => apply(withFigureColor(style, 0, 1, color), 'color')}
        />
      )}
      {plan.figures && (
        <ColorList title={t('editor.style.figureColors')}>
          {query.measures.map((measure, i) => (
            <li key={i}>
              <ColorPicker
                label={measureName(t, fields, measure, locale)}
                value={chosenFigureColor(style, i, count)}
                fallback={palette[i % palette.length] as string}
                palette={palette}
                onValue={(color) => apply(withFigureColor(style, i, count, color), `f-${i}`)}
              />
            </li>
          ))}
        </ColorList>
      )}
      {members.length > 0 && (
        <ColorList title={t('editor.style.memberColors')} folded={plan.members === 'bars'}>
          {members.map(({ member, fallback }) => {
            const key = member.key ?? ''
            return (
              <li key={key}>
                <ColorPicker
                  label={member.label}
                  value={style.colors?.[key] ?? null}
                  fallback={fallback}
                  palette={palette}
                  onValue={(color) => apply(withMemberColor(style, key, color, keys), `c-${key}`)}
                />
              </li>
            )
          })}
        </ColorList>
      )}
    </div>
  )
}

/**
 * The members that have a colour of their own in the picture, in its order. Periods are left
 * out as categories: a new month would arrive without one.
 */
function membersOf(
  list: MemberList | null,
  shape: Shape | null,
  result: QueryResult | null,
  words: ChartWords,
): Member[] {
  if (!list || !shape || (list !== 'series' && isTime(shape.dim))) return []
  const additive = result?.measures[0]?.additive ?? false
  const all =
    list === 'series'
      ? foldSeries(shape, MAX_COLORS, additive, words).shape.series.flatMap((s) =>
          s.member ? [s.member] : [],
        )
      : list === 'slices'
        ? slicesOf(shape, MAX_COLORS, additive, words)
            .slices.filter((slice) => (slice.value ?? 0) > 0)
            .map((slice) => slice.member)
        : list === 'boxes'
          ? treeOrder(shape).map((entry) => entry.member)
          : shape.members
  return all.filter((member) => !member.other).slice(0, MOST_LISTED)
}

/** A list of colours; a long one may stay closed until it is wanted. */
function ColorList({
  title,
  folded = false,
  children,
}: {
  title: string
  folded?: boolean
  children: React.ReactNode
}) {
  const list = <ul className="space-y-1.5">{children}</ul>
  if (!folded) {
    return (
      <section aria-label={title} className="min-w-0">
        <p className="mb-1.5 text-xs font-semibold">{title}</p>
        {list}
      </section>
    )
  }
  return (
    <details className="min-w-0">
      <summary className="min-h-9 cursor-pointer py-2 text-xs font-semibold text-brand-700 pointer-coarse:min-h-11">
        {title}
      </summary>
      {list}
    </details>
  )
}

function useColorWords() {
  const { t } = useTranslation()
  return (color: string) => {
    const name = colorName(color)
    return name ? t(`editor.style.colorName.${name}`) : color.toUpperCase()
  }
}

/** One colour: what it is now, and a panel to choose another. */
export function ColorPicker({
  label,
  value,
  fallback,
  palette,
  onValue,
  selfNamed = false,
}: {
  label: string
  /** The colour chosen, null while the chart follows its palette. */
  value: string | null
  /** The colour drawn while nothing is chosen. */
  fallback: string
  palette: string[]
  onValue: (color: string | null) => void
  /** The label names a colour itself ("Warna Utama"), so it is not said twice. */
  selfNamed?: boolean
}) {
  const { t } = useTranslation()
  const { dark } = useChartTheme()
  const nameOf = useColorWords()
  const now = value ? nameOf(value) : t('editor.style.default')
  const weak = value ? weakSpots(value) : []
  const text = selfNamed
    ? `${label}: ${now}`
    : t('editor.style.colorOf', { name: label, color: now })
  return (
    <div className="min-w-0">
      <Popover
        block
        label={text}
        className="w-80"
        trigger={(props) => (
          <button
            type="button"
            {...props}
            aria-label={text}
            className="flex min-h-11 w-full items-center gap-2.5 rounded-lg border border-line-strong bg-surface px-2.5 py-1.5 text-left hover:bg-brand-50"
          >
            <span
              aria-hidden="true"
              className="size-6 shrink-0 rounded-md border border-line"
              style={{ backgroundColor: forTheme(value ?? fallback, dark) }}
            />
            <span className="min-w-0 flex-1">
              <span className="block text-xs leading-snug font-semibold break-words">{label}</span>
              <span className="block text-xs leading-snug text-ink-muted">{now}</span>
            </span>
            <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-ink-muted" />
          </button>
        )}
      >
        {(close) => (
          <div className="space-y-3 p-1.5">
            <Swatches
              title={t('editor.style.paletteColors')}
              colors={palette}
              value={value}
              onPick={(color) => {
                onValue(color)
                close()
              }}
            />
            <Swatches
              title={t('editor.style.moreColors')}
              colors={moreColors(palette)}
              value={value}
              onPick={(color) => {
                onValue(color)
                close()
              }}
            />
            <ColorCode value={value} onValue={onValue} />
            {weak.length > 0 && <WeakNote spots={weak} />}
            <button
              type="button"
              disabled={!value}
              onClick={() => {
                onValue(null)
                close()
              }}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold text-brand-700 hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent pointer-coarse:min-h-11"
            >
              <RotateCcw aria-hidden="true" className="size-4" />
              {t('editor.style.resetColor')}
            </button>
          </div>
        )}
      </Popover>
      {weak.length > 0 && <WeakNote spots={weak} />}
    </div>
  )
}

/** Arrow keys move through the grid of colours, as they would through any grid. */
function moveAround(event: KeyboardEvent<HTMLDivElement>) {
  const buttons = [...event.currentTarget.querySelectorAll('button')]
  const at = buttons.indexOf(document.activeElement as HTMLButtonElement)
  if (at < 0) return
  const columns =
    getComputedStyle(event.currentTarget).gridTemplateColumns.split(' ').filter(Boolean).length || 8
  const to: Record<string, number> = {
    ArrowRight: at + 1,
    ArrowLeft: at - 1,
    ArrowDown: at + columns,
    ArrowUp: at - columns,
    Home: 0,
    End: buttons.length - 1,
  }
  const next = to[event.key]
  if (next === undefined) return
  event.preventDefault()
  buttons[Math.min(buttons.length - 1, Math.max(0, next))]?.focus()
}

export function Swatches({
  title,
  colors,
  value,
  onPick,
}: {
  title: string
  colors: string[]
  value: string | null
  onPick: (color: string) => void
}) {
  const id = useId()
  const { dark } = useChartTheme()
  const nameOf = useColorWords()
  const chosen = value?.toLowerCase()
  return (
    <div role="group" aria-labelledby={id}>
      <p id={id} className="mb-1 text-xs font-semibold text-ink-muted">
        {title}
      </p>
      <div className="grid grid-cols-8 gap-1 pointer-coarse:grid-cols-6" onKeyDown={moveAround}>
        {colors.map((color) => {
          const fill = forTheme(color, dark)
          const name = nameOf(color)
          return (
            <button
              key={color}
              type="button"
              aria-label={name}
              title={name}
              aria-pressed={chosen === color}
              onClick={() => onPick(color)}
              className="flex aspect-square min-h-8 w-full items-center justify-center rounded-lg border-2 border-transparent hover:border-line-strong aria-pressed:border-brand-800 pointer-coarse:min-h-11"
            >
              <span
                className="flex size-[72%] items-center justify-center rounded-md"
                style={{ backgroundColor: fill }}
              >
                {chosen === color && (
                  <Check aria-hidden="true" className="size-3.5" style={{ color: inkOn(fill) }} />
                )}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** A colour by its code, for the colours of an office style guide. */
export function ColorCode({
  value,
  onValue,
}: {
  value: string | null
  onValue: (color: string) => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const [text, setText] = useState(value ?? '')
  // A colour picked beside the field (a swatch, Ikuti Dashboard) shows here too.
  const [shown, setShown] = useState(value)
  if (value !== shown) {
    setShown(value)
    setText(value ?? '')
  }
  const typed = text.trim()
  // Six digits are a colour at once; three wait until the field is left ("#16b").
  const problem = typed !== '' && !hexColor(typed)
  const take = (next: string, finished: boolean) => {
    const color = hexColor(next)
    const whole = /^#?[0-9a-f]{6}$/i.test(next.trim())
    if (color && (whole || finished)) {
      onValue(color)
      if (finished) setText(color)
    }
  }
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-semibold">
        {t('editor.style.code')}
      </label>
      <div className="flex items-center gap-1.5">
        <input
          id={id}
          type="text"
          autoComplete="off"
          spellCheck={false}
          maxLength={7}
          value={text}
          placeholder="#1F6CBC"
          aria-invalid={problem || undefined}
          aria-describedby={`${id}-hint`}
          onChange={(event) => {
            setText(event.target.value)
            take(event.target.value, false)
          }}
          onBlur={() => take(text, true)}
          className="min-h-10 min-w-0 flex-1 rounded-lg border border-line-strong bg-surface px-2.5 font-mono text-sm uppercase placeholder:normal-case aria-invalid:border-danger pointer-coarse:min-h-11"
        />
        <label htmlFor={`${id}-wheel`} className="sr-only">
          {t('editor.style.ownColor')}
        </label>
        <input
          id={`${id}-wheel`}
          type="color"
          value={hexColor(text) ?? value ?? '#1f6cbc'}
          onChange={(event) => {
            setText(event.target.value)
            onValue(event.target.value)
          }}
          className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-line-strong bg-surface p-0.5 pointer-coarse:h-11"
        />
      </div>
      <p
        id={`${id}-hint`}
        className={`mt-1 text-xs leading-snug ${problem ? 'text-danger' : 'text-ink-muted'}`}
      >
        {problem ? t('editor.style.codeInvalid') : t('editor.style.codeHint')}
      </p>
    </div>
  )
}

/** Marks need 3:1 against the chart; a chosen colour below that is said plainly. */
function WeakNote({ spots }: { spots: WeakSpot[] }) {
  const { t } = useTranslation()
  const locale = useLocale()
  // Rounded down, so 2.96:1 never reads as the 3:1 it does not reach.
  const ratio = (spot: WeakSpot | undefined) =>
    (Math.floor((spot?.ratio ?? 0) * 10) / 10).toLocaleString(locale, {
      maximumFractionDigits: 1,
    })
  const [first, second] = spots
  const text = second
    ? t('editor.style.weak.both', { light: ratio(first), dark: ratio(second) })
    : t(`editor.style.weak.${first?.theme ?? 'light'}`, { ratio: ratio(first) })
  return (
    <p className="mt-1.5 flex items-start gap-1.5 rounded-lg bg-warning-soft px-2 py-1.5 text-xs leading-snug text-warning">
      <TriangleAlert aria-hidden="true" className="mt-px size-3.5 shrink-0" />
      <span>{text}</span>
    </p>
  )
}
