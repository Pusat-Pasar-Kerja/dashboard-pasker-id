import {
  filterChoice,
  type CanvasItem,
  type FilterControl,
  type FilterValue,
} from '@dashboard/shared'
import { Check, ChevronDown, ChevronLeft, ChevronRight, Search, X } from 'lucide-react'
import { useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { formatDay, wibDay } from '@dashboard/shared'
import { memberText } from '../charts/shape'
import { useChartWords } from '../charts/words'
import { Popover } from '../components/ui/Popover'
import { useLocale } from '../i18n/use-locale'
import { useBoard, useFilterOptions } from './board-context'
import { cardFrame, useCardTint } from './card-look'
import { FieldInfo } from './FieldInfo'
import { useNeededHeight } from './measure'
import { hasFigures } from './source'
import { useFilterTitle } from './names'

export interface Choice {
  key: string | null
  label: string
}

const MAX_SHOWN = 200
const SEARCH_FROM = 9

/** The members a filter offers, with readable names; chosen ones are never lost. */
function useChoices(item: CanvasItem): { choices: Choice[]; loading: boolean; failed: boolean } {
  const locale = useLocale()
  const words = useChartWords()
  const { bundle, state } = useBoard()
  const answer = useFilterOptions(item.config.key)
  const target = item.config.targets?.[0]
  const field = target && bundle.datasets[target.dataset]?.fields[target.field]
  const chosen = filterChoice(item, state).values
  const choices = useMemo(() => {
    if (!field) return []
    const dim = { type: field.type, grain: target?.grain ?? null }
    const keys = hasFigures(answer.data) ? answer.data.rows.map((row) => row.d[0] ?? null) : []
    for (const key of chosen ?? []) if (!keys.includes(key)) keys.push(key)
    return keys.map((key) => ({ key, label: memberText(dim, key, locale, words) }))
  }, [answer.data, field, target?.grain, chosen, locale, words])
  return {
    choices,
    loading: answer.isPending,
    failed: answer.isError || Boolean(answer.data && !hasFigures(answer.data)),
  }
}

/** Filters in one row share its whole width; on a phone two lists stand side by side. */
const INLINE: Record<FilterControl, string> = {
  SELECT: 'min-w-0 flex-[1_1_8.5rem] max-w-[30rem] sm:flex-[1_1_13rem]',
  SEARCH: 'min-w-0 flex-[1_1_8.5rem] max-w-[30rem] sm:flex-[1_1_13rem]',
  SLIDER: 'min-w-0 flex-[1_1_100%] sm:max-w-[30rem] sm:flex-[1_1_13rem]',
  DATE_RANGE: 'min-w-0 flex-[1_1_100%] sm:max-w-[30rem] sm:flex-[1_1_18rem]',
  BUTTONS: 'min-w-0 flex-[1_1_100%] sm:flex-initial',
}

/** One filter on the canvas. Its choice reaches every chart it is meant for. */
export function FilterItem({ item, inline = false }: { item: CanvasItem; inline?: boolean }) {
  const title = useFilterTitle(item)
  const { state, controls } = useBoard()
  const value = filterChoice(item, state)
  const set = (next: FilterValue) => controls.setFilter(item.config.key, next)
  const control = item.config.control ?? 'SELECT'
  const target = item.config.targets?.[0]
  const { bundle } = useBoard()
  const field = target && bundle.datasets[target.dataset]?.fields[target.field]
  const info = <FieldInfo field={field} name={title} />
  const shared = { item, title, value, set, info }
  const body = useRef<HTMLDivElement>(null)
  useNeededHeight(item.config.key, body)
  // A filter in the bar above the page stands on the bar, which has its own ground.
  const tint = useCardTint(item)
  const frame = cardFrame(inline ? null : tint)
  return (
    <div
      className={
        inline
          ? INLINE[control]
          : `flex h-full flex-col justify-center rounded-2xl shadow-xs ${frame.className}`
      }
      style={inline ? undefined : frame.style}
    >
      <div ref={body} className={inline ? '' : 'px-3 py-1.5 pointer-coarse:py-1'}>
        {control === 'DATE_RANGE' ? (
          <DateRange {...shared} />
        ) : control === 'BUTTONS' ? (
          <ButtonsControl {...shared} />
        ) : control === 'SLIDER' ? (
          <SliderControl {...shared} />
        ) : (
          <SelectControl {...shared} searching={control === 'SEARCH'} />
        )}
        {item.config.reference_choice === true && <ReferenceChoice item={item} />}
      </div>
    </div>
  )
}

/**
 * "Dihitung per": whether TANGGAL_ACUAN() is the date of the data or today, for every chart and
 * table of the page (owner, 28 December 2026). The date of the data stays the default.
 */
function ReferenceChoice({ item }: { item: CanvasItem }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const id = useId()
  const { state, controls, stamps } = useBoard()
  const target = item.config.targets?.[0]
  const dataDay = (target && stamps[target.dataset]?.as_of) ?? null
  const today = state.reference === 'TODAY'
  // The day the page was opened, in WIB: what the server takes for today too.
  const [day] = useState(() => wibDay(Date.now()))
  const pill = (active: boolean) =>
    `inline-flex min-h-8 items-center gap-1 rounded-full border px-2.5 text-left text-xs pointer-coarse:min-h-11 ${
      active
        ? 'border-brand-700 bg-brand-50 font-semibold text-brand-800'
        : 'border-line-strong bg-surface text-ink hover:border-brand-500 hover:bg-brand-50'
    }`
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
      <span id={id} className="text-xs text-ink-muted">
        {t('board.reference.label')}
      </span>
      <div role="group" aria-labelledby={id} className="flex flex-wrap gap-1.5">
        <button
          type="button"
          aria-pressed={!today}
          onClick={() => controls.setReference(null)}
          className={pill(!today)}
        >
          {t('board.reference.data')}{' '}
          {dataDay && <span className="font-normal">· {formatDay(dataDay, locale)}</span>}
        </button>
        <button
          type="button"
          aria-pressed={today}
          onClick={() => controls.setReference('TODAY')}
          className={pill(today)}
        >
          {t('board.reference.today')}{' '}
          <span className="font-normal">· {formatDay(day, locale)}</span>
        </button>
      </div>
    </div>
  )
}

interface ControlProps {
  item: CanvasItem
  title: string
  /** The (i) with what the column means, where it has a description. */
  info: ReactNode
  value: FilterValue
  set: (value: FilterValue) => void
}

const Label = ({ children, id, info }: { children: string; id?: string; info?: ReactNode }) => (
  <div className="mb-1 flex items-start gap-1">
    <p id={id} className="min-w-0 text-xs leading-4 font-semibold break-words text-ink-muted">
      {children}
    </p>
    {info}
  </div>
)

function SelectControl({
  item,
  title,
  value,
  set,
  info,
  searching,
}: ControlProps & { searching: boolean }) {
  const { t } = useTranslation()
  const { choices, loading, failed } = useChoices(item)
  const multiple = item.config.multiple !== false
  const chosen = value.values ?? []
  const names = choices.filter((c) => chosen.includes(c.key)).map((c) => c.label)
  const summary =
    chosen.length === 0
      ? t('board.filter.all')
      : names.length > 2
        ? t('board.filter.chosen', { count: chosen.length })
        : names.join(', ')
  return (
    <>
      <Label info={info}>{title}</Label>
      <Popover
        label={title}
        block
        className="w-80"
        trigger={(props) => (
          <button
            type="button"
            {...props}
            aria-label={`${title}: ${summary}`}
            className={`flex min-h-10 w-full items-center gap-2 rounded-lg border px-3 text-left text-sm hover:border-brand-500 pointer-coarse:min-h-11 ${
              chosen.length > 0
                ? 'border-brand-500 bg-brand-50 font-semibold text-brand-800'
                : 'border-line-strong bg-surface'
            }`}
          >
            {searching && <Search aria-hidden="true" className="size-4 shrink-0 text-ink-muted" />}
            <span className="min-w-0 flex-1 truncate">{summary}</span>
            <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-ink-muted" />
          </button>
        )}
      >
        {(close) => (
          <ChoiceList
            title={title}
            choices={choices}
            chosen={chosen}
            multiple={multiple}
            withSearch={searching || choices.length >= SEARCH_FROM}
            state={loading ? 'loading' : failed ? 'failed' : 'ready'}
            onChange={(values) => {
              set({ values })
              if (!multiple) close()
            }}
          />
        )}
      </Popover>
    </>
  )
}

/** Searchable list, one or several choices. Arrow keys move, Space or Enter chooses. */
export function ChoiceList({
  title,
  choices,
  chosen,
  multiple,
  withSearch,
  state = 'ready',
  onChange,
}: {
  title: string
  choices: Choice[]
  chosen: (string | null)[]
  multiple: boolean
  withSearch: boolean
  state?: 'loading' | 'failed' | 'ready'
  onChange: (values: (string | null)[]) => void
}) {
  const { t } = useTranslation()
  const [text, setText] = useState('')
  const words = text.trim().toLowerCase()
  const found = choices.filter((choice) => choice.label.toLowerCase().includes(words))
  const toggle = (key: string | null) => {
    if (!multiple) return onChange(chosen.includes(key) ? [] : [key])
    onChange(chosen.includes(key) ? chosen.filter((c) => c !== key) : [...chosen, key])
  }
  return (
    <div
      onKeyDown={(event) => {
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
        event.preventDefault()
        const options = [...event.currentTarget.querySelectorAll<HTMLElement>('[role=option]')]
        const at = options.indexOf(document.activeElement as HTMLElement)
        const next = event.key === 'ArrowDown' ? at + 1 : at - 1
        options[Math.max(0, Math.min(options.length - 1, next))]?.focus()
      }}
    >
      {withSearch && (
        <label className="relative mb-1 block">
          <span className="sr-only">{t('board.filter.search', { title })}</span>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted"
          />
          <input
            type="search"
            autoFocus
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={t('board.filter.searchPlaceholder')}
            className="h-10 w-full rounded-lg border border-line-strong bg-surface pr-3 pl-9 text-sm pointer-coarse:h-11"
          />
        </label>
      )}
      {state !== 'ready' ? (
        <p role="status" className="px-3 py-4 text-center text-sm text-ink-muted">
          {state === 'loading' ? t('states.loading') : t('board.filter.failed')}
        </p>
      ) : (
        <>
          <ul
            role="listbox"
            aria-label={title}
            aria-multiselectable={multiple || undefined}
            className="max-h-64 overflow-y-auto"
          >
            {!words && (
              <Option
                label={t('board.filter.all')}
                selected={chosen.length === 0}
                multiple={false}
                onClick={() => onChange([])}
              />
            )}
            {found.slice(0, MAX_SHOWN).map((choice) => (
              <Option
                key={choice.key ?? '\u0000'}
                label={choice.label}
                selected={chosen.includes(choice.key)}
                multiple={multiple}
                onClick={() => toggle(choice.key)}
              />
            ))}
          </ul>
          {found.length === 0 && (
            <p className="px-3 py-3 text-center text-sm text-ink-muted">
              {t('states.noSearchResult')}
            </p>
          )}
          {found.length > MAX_SHOWN && (
            <p className="px-3 pt-2 text-xs text-ink-muted">
              {t('board.filter.more', { count: found.length - MAX_SHOWN })}
            </p>
          )}
        </>
      )}
    </div>
  )
}

function Option({
  label,
  selected,
  multiple,
  onClick,
}: {
  label: string
  selected: boolean
  multiple: boolean
  onClick: () => void
}) {
  return (
    <li role="presentation">
      <button
        type="button"
        role="option"
        aria-selected={selected}
        onClick={onClick}
        className={`flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-sm hover:bg-brand-50 pointer-coarse:min-h-11 ${
          selected ? 'font-semibold text-brand-800' : 'text-ink'
        }`}
      >
        <span
          aria-hidden="true"
          className={`inline-flex size-[18px] shrink-0 items-center justify-center border ${
            multiple ? 'rounded' : 'rounded-full'
          } ${selected ? 'border-brand-700 bg-brand-700 text-white' : 'border-line-strong'}`}
        >
          {selected && <Check className="size-3.5" strokeWidth={3} />}
        </span>
        <span className="min-w-0 break-words">{label}</span>
      </button>
    </li>
  )
}

function ButtonsControl({ item, title, value, set, info }: ControlProps) {
  const { t } = useTranslation()
  const id = useId()
  const { choices } = useChoices(item)
  const multiple = item.config.multiple !== false
  const chosen = value.values ?? []
  const pill = (active: boolean) =>
    `inline-flex min-h-9 items-center rounded-full border px-3 text-left text-xs font-semibold pointer-coarse:min-h-11 ${
      active
        ? 'border-brand-700 bg-brand-700 text-white'
        : 'border-line-strong bg-surface text-ink hover:border-brand-500 hover:bg-brand-50'
    }`
  return (
    <>
      <Label id={id} info={info}>
        {title}
      </Label>
      <div role="group" aria-labelledby={id} className="flex flex-wrap gap-1.5">
        <button
          type="button"
          aria-pressed={chosen.length === 0}
          onClick={() => set({ values: [] })}
          className={pill(chosen.length === 0)}
        >
          {t('board.filter.all')}
        </button>
        {choices.slice(0, 40).map((choice) => {
          const active = chosen.includes(choice.key)
          return (
            <button
              key={choice.key ?? '\u0000'}
              type="button"
              aria-pressed={active}
              onClick={() =>
                set({
                  values: active
                    ? chosen.filter((c) => c !== choice.key)
                    : multiple
                      ? [...chosen, choice.key]
                      : [choice.key],
                })
              }
              className={pill(active)}
            >
              {choice.label}
            </button>
          )
        })}
      </div>
    </>
  )
}

/** One step at a time through ordered members (years, months); the far left means "all". */
function SliderControl({ item, title, value, set, info }: ControlProps) {
  const { t } = useTranslation()
  const id = useId()
  const { choices } = useChoices(item)
  const chosen = value.values?.[0]
  const at = chosen === undefined ? 0 : choices.findIndex((c) => c.key === chosen) + 1
  const name = at === 0 ? t('board.filter.all') : (choices[at - 1]?.label ?? '')
  const go = (index: number) => {
    const choice = choices[index - 1]
    set({ values: choice ? [choice.key] : [] })
  }
  const arrow =
    'inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-line-strong hover:bg-brand-50 disabled:opacity-40 pointer-coarse:size-11'
  return (
    <>
      <div className="mb-0.5 flex flex-wrap items-baseline justify-between gap-x-2">
        <span className="flex min-w-0 items-start gap-1">
          <label htmlFor={id} className="text-xs font-semibold break-words text-ink-muted">
            {title}
          </label>
          {info}
        </span>
        <output
          htmlFor={id}
          className="max-w-full truncate text-sm leading-5 font-bold text-brand-800"
        >
          {name}
        </output>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          className={arrow}
          disabled={at === 0}
          onClick={() => go(at - 1)}
          aria-label={t('board.filter.previous', { title })}
        >
          <ChevronLeft aria-hidden="true" className="size-4" />
        </button>
        <input
          id={id}
          type="range"
          min={0}
          max={choices.length}
          step={1}
          value={at}
          aria-valuetext={name}
          onChange={(event) => go(Number(event.target.value))}
          className="slider h-9 min-w-0 flex-1 rounded-full pointer-coarse:h-11"
        />
        <button
          type="button"
          className={arrow}
          disabled={at >= choices.length}
          onClick={() => go(at + 1)}
          aria-label={t('board.filter.next', { title })}
        >
          <ChevronRight aria-hidden="true" className="size-4" />
        </button>
      </div>
    </>
  )
}

function DateRange({ title, value, set, info }: ControlProps) {
  const { t } = useTranslation()
  const id = useId()
  // 12 px inside, like the lists beside it: the dates start where their names start.
  const field =
    'h-10 w-full min-w-0 rounded-lg border border-line-strong bg-surface px-3 text-sm pointer-coarse:h-11'
  const active = Boolean(value.from || value.to)
  return (
    <div role="group" aria-labelledby={id}>
      <div className="flex items-start justify-between gap-2">
        <Label id={id} info={info}>
          {title}
        </Label>
        {active && (
          <button
            type="button"
            onClick={() => set({ from: null, to: null })}
            aria-label={t('board.filter.clear', { title })}
            className="-mt-1 inline-flex size-7 items-center justify-center rounded-full text-ink-muted hover:bg-brand-50 pointer-coarse:-my-2.5 pointer-coarse:-mr-2 pointer-coarse:size-11"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        )}
      </div>
      <div className="flex items-center gap-1.5">
        <input
          type="date"
          aria-label={t('board.filter.from')}
          value={value.from ?? ''}
          max={value.to ?? undefined}
          onChange={(event) => set({ from: event.target.value || null, to: value.to ?? null })}
          className={field}
        />
        <span aria-hidden="true" className="text-ink-muted">
          –
        </span>
        <input
          type="date"
          aria-label={t('board.filter.to')}
          value={value.to ?? ''}
          min={value.from ?? undefined}
          onChange={(event) => set({ from: value.from ?? null, to: event.target.value || null })}
          className={field}
        />
      </div>
    </div>
  )
}
