import {
  suggestMerges,
  VALUE_LIST_LIMITS,
  type DatasetDetail,
  type FieldValue,
  type MergeSuggestion,
} from '@dashboard/shared'
import { useQuery } from '@tanstack/react-query'
import { Clock, EyeOff, Info, type LucideIcon } from 'lucide-react'
import { useId, useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { PanelDialog } from '../../components/admin/PanelDialog'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { CONTROL_HEIGHT, FIELD, FILTER_LABEL, fieldBorder } from '../../components/ui/control'
import { CheckboxField, SelectField, TextField } from '../../components/ui/Form'
import { Pagination } from '../../components/ui/Pagination'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { Segments } from '../../components/ui/Segments'
import { inLocale, useLocale } from '../../i18n/use-locale'
import { apiErrorText } from '../../lib/api-errors'
import { formatNumber } from '../../lib/format'
import { ApiClientError } from '../../services/api-client'
import { useDataSource } from '../../services/use-data-source'
import { QuickSearch } from '../sql/TableTree'
import { useSaveDataset } from '../use-dataset'
import {
  firstName,
  mergeColumns,
  MOST_STEPS,
  PAGE_SIZE,
  planMerges,
  readDismissed,
  rowsAfter,
  shownValues,
  suggestionKey,
  writeDismissed,
  type Merge,
  type MergeProblem,
  type ValueOrder,
} from './merge'
import { MERGE_LIMITS } from './steps'

type View = 'SUGGESTED' | 'PICK'
/** A name of one's own instead of one of the ticked values. */
const OTHER = '\u0000other'
/** Suggestions on one page. */
const CARDS = 20
/** Ticked values offered as the merged name; any other one can be typed. */
const NAMES = 8

/** A merge the newest steps cannot take: found only while saving. */
class MergeTrouble extends Error {
  constructor(readonly problem: MergeProblem) {
    super(problem.code)
  }
}

/**
 * "Gabungkan Nilai": spellings of one name in a text column become one, as a clean-up step.
 * The values come as they stand after the steps already saved, with their rows.
 */
export function MergeDialog({
  code,
  dataset,
  field,
  onClose,
}: {
  code: string
  dataset: DatasetDetail
  /** The column to start with (its key); the first text column otherwise. */
  field?: string
  onClose: () => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const ds = useDataSource()
  const columns = mergeColumns(dataset)
  const [key, setKey] = useState(
    () => columns.find((c) => c.field_key === field)?.field_key ?? columns[0]?.field_key ?? '',
  )
  const column = columns.find((c) => c.field_key === key) ?? null
  const reading = dataset.latest?.status_code === 'RUNNING'
  const answer = useQuery({
    queryKey: [
      'field-values',
      code,
      dataset.id,
      column?.id ?? '',
      dataset.latest?.id ?? '',
      dataset.latest?.status_code ?? '',
    ],
    queryFn: () => ds.getFieldValues(code, dataset.id, column?.id ?? ''),
    enabled: column !== null,
    // Each look at small groups of people is written down: never asked again unprompted.
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  })
  const list = answer.data?.values
  const suggestions = useMemo(() => (list ? suggestMerges(list) : []), [list])

  const [view, setView] = useState<View | null>(null)
  const [dismissed, setDismissed] = useState(() => readDismissed(dataset.id, key))
  const [showDismissed, setShowDismissed] = useState(false)
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set())
  const [names, setNames] = useState<ReadonlyMap<string, string>>(new Map())
  const [cards, setCards] = useState(1)
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set())
  const [choice, setChoice] = useState<string | null>(null)
  const [other, setOther] = useState('')
  const [words, setWords] = useState('')
  const [order, setOrder] = useState<ValueOrder>('ROWS')
  const [page, setPage] = useState(1)
  const [tried, setTried] = useState(false)
  const save = useSaveDataset(code, dataset.id, onClose)

  const pickColumn = (next: string) => {
    setKey(next)
    setDismissed(readDismissed(dataset.id, next))
    setShowDismissed(false)
    setTicked(new Set())
    setNames(new Map())
    setCards(1)
    setPicked(new Set())
    setChoice(null)
    setOther('')
    setWords('')
    setPage(1)
    setView(null)
    setTried(false)
    save.reset()
  }

  const rows = (n: number) => t('data.rows', { count: n, rows: formatNumber(n, locale) })
  const nameOf = (s: MergeSuggestion) => names.get(suggestionKey(s)) ?? s.into
  const open = suggestions.filter((s) => !dismissed.has(suggestionKey(s)))
  const putAside = suggestions.length - open.length
  const cardsShown = showDismissed ? suggestions : open
  // A page that emptied (the last suggestion on it put aside) gives way to the one before.
  const cardPage = Math.min(cards, Math.max(1, Math.ceil(cardsShown.length / CARDS)))
  const chosen = suggestions.filter((s) => ticked.has(suggestionKey(s)))
  const values = list ?? []
  const fallback = firstName(values, picked)
  const named = (
    choice === OTHER ? other : choice !== null && picked.has(choice) ? choice : fallback
  ).trim()
  const merges: Merge[] = [
    ...chosen.map((s) => ({ values: s.values.map((v) => v.value), into: nameOf(s) })),
    ...(picked.size > 0 ? [{ values: [...picked], into: named }] : []),
  ]
  const planned = planMerges(dataset.prep_steps, key, merges)
  const problem = tried && 'problem' in planned ? planned.problem : null
  const current: View = view ?? (open.length > 0 ? 'SUGGESTED' : 'PICK')

  const problemText = (p: MergeProblem) =>
    t(`data.merge.problem.${p.code}`, {
      value: p.code === 'TWICE' ? p.value : '',
      longest: MERGE_LIMITS.longest,
      most: MOST_STEPS,
    })
  const alert = problem
    ? problemText(problem)
    : save.error instanceof MergeTrouble
      ? problemText(save.error.problem)
      : save.error
        ? apiErrorText(t, save.error)
        : null

  const submit = () => {
    setTried(true)
    if (reading || 'problem' in planned) return
    save.mutate((newest) => {
      // A colleague may have saved other steps meanwhile: they stay.
      const again = planMerges(newest.prep_steps, key, merges)
      if ('problem' in again) throw new MergeTrouble(again.problem)
      return { prep_steps: again.steps }
    })
  }

  const remember = (next: Set<string>) => {
    setDismissed(next)
    writeDismissed(dataset.id, key, next)
  }
  const dismiss = (s: MergeSuggestion) => {
    // The view stays, also when the last suggestion was just put aside.
    setView(current)
    const id = suggestionKey(s)
    const next = new Set(dismissed)
    if (next.has(id)) next.delete(id)
    else {
      next.add(id)
      setTicked((now) => new Set([...now].filter((other) => other !== id)))
    }
    remember(next)
  }
  const allTicked = open.length > 0 && open.every((s) => ticked.has(suggestionKey(s)))

  const summary = [
    chosen.length > 0 &&
      t('data.merge.chosen', {
        count: chosen.length,
        rows: rows(chosen.reduce((sum, s) => sum + s.rows, 0)),
      }),
    picked.size > 0 &&
      named &&
      t('data.merge.summary', {
        count: picked.size,
        into: named,
        rows: rows(rowsAfter(values, picked, named)),
      }),
  ].filter(Boolean)

  let content: ReactNode
  if (!column) {
    content = <EmptyState description={t('data.merge.noColumns')} />
  } else if (answer.isPending) {
    content = <LoadingState rows={4} />
  } else if (answer.isError) {
    content =
      answer.error instanceof ApiClientError && answer.error.status === 409 ? (
        <EmptyState title={t('data.merge.noCopyTitle')} description={t('data.merge.noCopy')} />
      ) : (
        <ErrorState error={answer.error} onRetry={() => void answer.refetch()} />
      )
  } else {
    const { hidden, long, total } = answer.data
    content = (
      <>
        {hidden > 0 && <Notice icon={EyeOff}>{t('data.merge.hidden', { count: hidden })}</Notice>}
        {total > values.length && (
          <Notice icon={Info}>
            {t('data.merge.limited', {
              shown: formatNumber(values.length, locale),
              total: formatNumber(total, locale),
            })}
          </Notice>
        )}
        {long > 0 && (
          <Notice icon={Info}>
            {t('data.merge.long', { count: long, longest: VALUE_LIST_LIMITS.longest })}
          </Notice>
        )}
        {values.length === 0 ? (
          <EmptyState title={t('data.merge.emptyTitle')} description={t('data.merge.empty')} />
        ) : (
          <>
            <Segments
              label={t('data.merge.view')}
              hideLabel
              value={current}
              options={[
                { value: 'SUGGESTED', label: t('data.merge.suggested', { count: open.length }) },
                { value: 'PICK', label: t('data.merge.pick') },
              ]}
              onValue={setView}
            />
            {current === 'SUGGESTED' ? (
              <div className="space-y-3">
                {open.length === 0 && !showDismissed ? (
                  <EmptyState
                    title={t('data.merge.noSuggestionsTitle')}
                    description={t('data.merge.noSuggestions')}
                    action={
                      <Button variant="secondary" onClick={() => setView('PICK')}>
                        {t('data.merge.pick')}
                      </Button>
                    }
                  />
                ) : (
                  <>
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <p className="text-sm text-ink-muted">{t('data.merge.suggestedIntro')}</p>
                      {open.length > 0 && (
                        <Button
                          variant="ghost"
                          className="self-start sm:self-auto"
                          onClick={() =>
                            setTicked(
                              allTicked ? new Set() : new Set(open.map((s) => suggestionKey(s))),
                            )
                          }
                        >
                          {allTicked ? t('data.merge.takeNone') : t('data.merge.takeAll')}
                        </Button>
                      )}
                    </div>
                    <ul className="space-y-3">
                      {cardsShown.slice((cardPage - 1) * CARDS, cardPage * CARDS).map((s) => {
                        const id = suggestionKey(s)
                        return (
                          <SuggestionCard
                            key={id}
                            suggestion={s}
                            name={nameOf(s)}
                            ticked={ticked.has(id)}
                            dismissed={dismissed.has(id)}
                            tried={tried}
                            rows={rows}
                            onTick={(on) =>
                              setTicked((now) => {
                                const next = new Set(now)
                                if (on) next.add(id)
                                else next.delete(id)
                                return next
                              })
                            }
                            onName={(name) => setNames((now) => new Map(now).set(id, name))}
                            onDismiss={() => dismiss(s)}
                          />
                        )
                      })}
                    </ul>
                    {cardsShown.length > CARDS && (
                      <Pagination
                        page={cardPage}
                        pageSize={CARDS}
                        total={cardsShown.length}
                        onPageChange={setCards}
                      />
                    )}
                  </>
                )}
                {putAside > 0 && (
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setShowDismissed(!showDismissed)
                      setCards(1)
                    }}
                  >
                    {showDismissed
                      ? t('data.merge.hideDismissed')
                      : t('data.merge.showDismissed', { count: putAside })}
                  </Button>
                )}
              </div>
            ) : (
              <PickValues
                values={values}
                label={t('data.merge.listLabel', {
                  name: inLocale(locale, column.label, column.label_en),
                })}
                picked={picked}
                named={named}
                choice={choice}
                other={other}
                words={words}
                order={order}
                page={page}
                tried={tried}
                rows={rows}
                onPicked={setPicked}
                onChoice={setChoice}
                onOther={setOther}
                onWords={(next) => {
                  setWords(next)
                  setPage(1)
                }}
                onOrder={(next) => {
                  setOrder(next)
                  setPage(1)
                }}
                onPage={setPage}
              />
            )}
          </>
        )}
      </>
    )
  }

  return (
    <PanelDialog
      title={t('data.merge.title')}
      subtitle={t('data.merge.subtitle')}
      busy={save.isPending}
      dirty={merges.length > 0}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <Button variant="secondary" disabled={save.isPending} onClick={onClose}>
            {t('actions.cancel')}
          </Button>
          <Button type="submit" loading={save.isPending} disabled={reading || !list}>
            {t('data.merge.save')}
          </Button>
          {/* Beside the buttons, so it stays in sight however far the list was scrolled. */}
          {alert ? (
            <p
              role="alert"
              className="text-sm font-medium break-words text-danger sm:order-first sm:mr-auto sm:self-center"
            >
              {alert}
            </p>
          ) : (
            summary.length > 0 && (
              <p
                aria-live="polite"
                className="text-sm break-words text-ink-muted sm:order-first sm:mr-auto sm:self-center"
              >
                {summary.join(' ')}
              </p>
            )
          )}
        </>
      }
    >
      <SelectField
        label={t('data.merge.column')}
        required
        value={key}
        onChange={(event) => pickColumn(event.target.value)}
        options={columns.map((c) => ({
          value: c.field_key,
          label: inLocale(locale, c.label, c.label_en),
        }))}
      />
      {reading && (
        <Notice icon={Clock} tone="warning">
          {t('data.merge.reading')}
        </Notice>
      )}
      {content}
    </PanelDialog>
  )
}

function Notice({
  icon: Icon,
  tone = 'info',
  children,
}: {
  icon: LucideIcon
  tone?: 'info' | 'warning'
  children: ReactNode
}) {
  return (
    <p
      className={`flex animate-fade-in items-start gap-2 rounded-xl p-3 text-sm ${
        tone === 'warning' ? 'bg-warning-soft text-warning' : 'bg-info-soft text-info'
      }`}
    >
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </p>
  )
}

/** One suggestion: its values, why they may be one, and the name they would get. */
function SuggestionCard({
  suggestion,
  name,
  ticked,
  dismissed,
  tried,
  rows,
  onTick,
  onName,
  onDismiss,
}: {
  suggestion: MergeSuggestion
  name: string
  ticked: boolean
  dismissed: boolean
  tried: boolean
  rows: (n: number) => string
  onTick: (on: boolean) => void
  onName: (name: string) => void
  onDismiss: () => void
}) {
  const { t } = useTranslation()
  const all = suggestion.values.map((v) => v.value).join(', ')
  return (
    <li
      className={`rounded-xl border p-3 sm:p-4 ${ticked ? 'border-brand-500 bg-brand-50' : 'border-line'}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-2">
          <CheckboxField
            label={t('data.merge.take', { into: name.trim() || suggestion.into })}
            hint={t(`data.merge.reason.${suggestion.reason}`)}
            checked={ticked}
            disabled={dismissed}
            onChange={(event) => onTick(event.target.checked)}
          />
          {dismissed && (
            <Badge tone="muted" icon={EyeOff} label={t('data.merge.dismissed')} className="ml-8" />
          )}
        </div>
        <Button variant="ghost" className="shrink-0" onClick={onDismiss}>
          {dismissed ? t('data.merge.restore') : t('data.merge.dismiss')}
          <span className="sr-only">: {all}</span>
        </Button>
      </div>
      <ul className="mt-2 flex flex-wrap gap-1.5 sm:pl-8">
        {suggestion.values.map((v) => (
          <li
            key={v.value}
            className="max-w-full rounded-md bg-neutral-soft px-2 py-1 text-sm break-words whitespace-pre-wrap"
          >
            {v.value}{' '}
            <span className="ml-1 text-xs whitespace-nowrap text-ink-muted">{rows(v.rows)}</span>
          </li>
        ))}
      </ul>
      {ticked && (
        <TextField
          className="mt-3 sm:pl-8"
          label={t('data.steps.mergeInto')}
          hint={t('data.merge.intoHint')}
          required
          maxLength={MERGE_LIMITS.longest}
          value={name}
          error={tried && !name.trim() ? t('form.required') : undefined}
          onChange={(event) => onName(event.target.value)}
        />
      )}
    </li>
  )
}

/** Values ticked by hand, found by searching, and the one name they get. */
function PickValues({
  values,
  label,
  picked,
  named,
  choice,
  other,
  words,
  order,
  page,
  tried,
  rows,
  onPicked,
  onChoice,
  onOther,
  onWords,
  onOrder,
  onPage,
}: {
  values: FieldValue[]
  label: string
  picked: ReadonlySet<string>
  named: string
  choice: string | null
  other: string
  words: string
  order: ValueOrder
  page: number
  tried: boolean
  rows: (n: number) => string
  onPicked: (next: ReadonlySet<string>) => void
  onChoice: (next: string) => void
  onOther: (next: string) => void
  onWords: (next: string) => void
  onOrder: (next: ValueOrder) => void
  onPage: (next: number) => void
}) {
  const { t } = useTranslation()
  const group = useId()
  const sortId = useId()
  const found = useMemo(() => shownValues(values, words, order), [values, words, order])
  const at = Math.min(page, Math.max(1, Math.ceil(found.length / PAGE_SIZE)))
  const shown = found.slice((at - 1) * PAGE_SIZE, at * PAGE_SIZE)
  const ticked = values.filter((v) => picked.has(v.value))
  const turn = (value: string, on: boolean) => {
    const next = new Set(picked)
    if (on) next.add(value)
    else next.delete(value)
    onPicked(next)
  }
  const exists = named !== '' && !picked.has(named) && values.some((v) => v.value === named)
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <QuickSearch label={t('data.merge.search')} value={words} onChange={onWords} />
        <div>
          <label htmlFor={sortId} className={FILTER_LABEL}>
            {t('data.merge.order')}
          </label>
          <select
            id={sortId}
            value={order}
            onChange={(event) => onOrder(event.target.value as ValueOrder)}
            className={`${FIELD} ${CONTROL_HEIGHT} ${fieldBorder()} sm:w-auto`}
          >
            {(['ROWS', 'NAME'] as const).map((value) => (
              <option key={value} value={value}>
                {t(`data.merge.orders.${value}`)}
              </option>
            ))}
          </select>
        </div>
      </div>
      {found.length === 0 ? (
        <EmptyState filtered description={t('states.noSearchResult')} />
      ) : (
        <div>
          <ul aria-label={label} className="divide-y divide-line rounded-xl border border-line">
            {shown.map((v) => (
              <li key={v.value}>
                <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 hover:bg-neutral-soft has-checked:bg-brand-50">
                  <input
                    type="checkbox"
                    checked={picked.has(v.value)}
                    onChange={(event) => turn(v.value, event.target.checked)}
                    className="size-5 shrink-0 cursor-pointer accent-brand-700"
                  />
                  <span className="min-w-0 flex-1 text-sm break-words whitespace-pre-wrap">
                    {v.value}
                  </span>
                  <span className="shrink-0 text-xs text-ink-muted tabular-nums">
                    {rows(v.rows)}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          {found.length > PAGE_SIZE && (
            <Pagination page={at} pageSize={PAGE_SIZE} total={found.length} onPageChange={onPage} />
          )}
        </div>
      )}
      {words.trim() !== '' && found.length > 1 && found.length <= MERGE_LIMITS.most && (
        <Button
          variant="ghost"
          onClick={() => onPicked(new Set([...picked, ...found.map((v) => v.value)]))}
        >
          {t('data.merge.takeFound')}
        </Button>
      )}
      {picked.size > 0 && (
        <fieldset className="min-w-0 space-y-2 rounded-xl border border-line p-3 sm:p-4">
          <legend className="px-1 text-sm font-medium">{t('data.steps.mergeInto')}</legend>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-ink-muted">
              {t('data.merge.picked', { count: picked.size })}
            </p>
            <Button variant="ghost" onClick={() => onPicked(new Set())}>
              {t('data.merge.takeNone')}
            </Button>
          </div>
          {ticked.slice(0, NAMES).map((v) => (
            <label key={v.value} className="flex min-h-11 cursor-pointer items-center gap-3">
              <input
                type="radio"
                name={group}
                checked={choice !== OTHER && named === v.value.trim()}
                onChange={() => onChoice(v.value)}
                className="size-5 shrink-0 cursor-pointer accent-brand-700"
              />
              <span className="min-w-0 flex-1 text-sm break-words whitespace-pre-wrap">
                {v.value}
              </span>
              <span className="shrink-0 text-xs text-ink-muted tabular-nums">{rows(v.rows)}</span>
            </label>
          ))}
          <label className="flex min-h-11 cursor-pointer items-center gap-3">
            <input
              type="radio"
              name={group}
              checked={choice === OTHER}
              onChange={() => onChoice(OTHER)}
              className="size-5 shrink-0 cursor-pointer accent-brand-700"
            />
            <span className="text-sm">{t('data.merge.otherName')}</span>
          </label>
          {choice === OTHER && (
            <TextField
              label={t('data.merge.otherName')}
              hint={t('data.merge.intoHint')}
              required
              maxLength={MERGE_LIMITS.longest}
              value={other}
              error={tried && !other.trim() ? t('form.required') : undefined}
              onChange={(event) => onOther(event.target.value)}
            />
          )}
          {exists && (
            <p className="text-xs text-ink-muted">{t('data.merge.exists', { into: named })}</p>
          )}
        </fieldset>
      )}
    </div>
  )
}
