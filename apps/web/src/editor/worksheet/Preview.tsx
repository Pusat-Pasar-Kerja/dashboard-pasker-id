import { formatDay, PEOPLE_STEP, type DatasetSchemaDto, type QueryResult } from '@dashboard/shared'
import type { UseQueryResult } from '@tanstack/react-query'
import {
  ChartColumn,
  MousePointerClick,
  Table2,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { hasFigures, type ItemAnswer } from '../../board/source'
import { ChartSkeleton, ChartView } from '../../charts/ChartView'
import { inLocale, useLocale } from '../../i18n/use-locale'
import { apiErrorText } from '../../lib/api-errors'
import { fieldMap, missingIn, type WorksheetDraft } from './model'

/** The chart as it will look on a dashboard, or what stands in the way of drawing it. */
export function Preview({
  draft,
  title,
  schema,
  answer,
}: {
  draft: WorksheetDraft
  title: string
  schema: DatasetSchemaDto | undefined
  answer: UseQueryResult<ItemAnswer>
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const [asTable, setAsTable] = useState(false)
  const missing = missingIn(draft)
  const { chart_type: type, query, style } = draft
  const result: QueryResult | null = hasFigures(answer.data) ? answer.data : null
  const failed = answer.data && 'error' in answer.data ? answer.data.error : null
  const problem = answer.isError
    ? apiErrorText(t, answer.error)
    : failed
      ? failed === 'BROKEN'
        ? t('editor.worksheet.cannot')
        : t(`board.problem.${failed}`)
      : null
  const isKpi = type === 'KPI'
  const subtitle = inLocale(locale, draft.subtitle, draft.subtitle_en)
  const note = inLocale(locale, draft.note, draft.note_en)
  const names = schema ? fieldMap(schema) : null
  const Other = asTable ? ChartColumn : Table2
  return (
    <div className="space-y-3">
      <div className={isKpi ? 'mx-auto max-w-xs py-8' : ''}>
        <section
          aria-label={title}
          className={`flex flex-col rounded-2xl border border-line bg-surface shadow-xs ${
            isKpi ? 'h-36 px-4 py-3' : 'h-[min(34rem,calc(100dvh-14rem))] min-h-80 p-4'
          }`}
        >
          <header className="flex shrink-0 items-start gap-2">
            <div className="min-w-0 flex-1">
              <h2
                className={`leading-snug font-bold break-words ${
                  isKpi ? 'text-[0.8125rem] text-ink-muted' : 'text-base text-brand-800'
                }`}
              >
                {title}
              </h2>
              {subtitle && !isKpi && <p className="text-xs text-ink-muted">{subtitle}</p>}
            </div>
            {!isKpi && type !== 'TABLE' && result && !missing && (
              <button
                type="button"
                onClick={() => setAsTable(!asTable)}
                className="-my-1.5 -mr-2 inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-brand-700 hover:bg-brand-50 pointer-coarse:min-h-11"
              >
                <Other aria-hidden="true" className="size-4" />
                {asTable ? t('board.card.asChart') : t('board.card.asTable')}
              </button>
            )}
          </header>
          <div className={`min-h-0 flex-1 ${isKpi ? '' : 'pt-3'}`}>
            {missing ? (
              <Message icon={MousePointerClick} text={t(`editor.missing.${missing}`)} />
            ) : problem ? (
              <Message icon={TriangleAlert} text={problem} warning />
            ) : result ? (
              <ChartView
                type={type}
                result={result}
                query={query}
                style={style}
                palette={style.palette ?? 'PASKER'}
                title={title}
                fieldName={(id) => names?.get(id)?.key ?? id}
                asTable={asTable}
                busy={answer.isPlaceholderData}
              />
            ) : (
              <ChartSkeleton />
            )}
          </div>
          {note && !isKpi && (
            <p className="shrink-0 pt-2 text-xs whitespace-pre-line text-ink-muted">{note}</p>
          )}
        </section>
      </div>
      {schema && (
        <p className="px-1 text-xs text-ink-muted">
          {[
            t('board.source', {
              source: inLocale(locale, schema.source_label, schema.source_label_en),
            }),
            schema.stamp.as_of &&
              t('board.asOf', { date: formatDay(schema.stamp.as_of, locale, true) }),
            result &&
              !missing &&
              query.limit &&
              result.members > query.limit.count &&
              t('editor.worksheet.members', { shown: query.limit.count, all: result.members }),
            schema.stamp.people &&
              t('editor.worksheet.people', {
                count: schema.stamp.people.min,
                step: PEOPLE_STEP,
              }),
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      )}
    </div>
  )
}

function Message({
  icon: Icon,
  text,
  warning = false,
}: {
  icon: LucideIcon
  text: string
  warning?: boolean
}) {
  return (
    <div
      role={warning ? 'alert' : 'status'}
      className="flex h-full flex-col items-center justify-center gap-2 text-center"
    >
      <Icon
        aria-hidden="true"
        className={`size-8 ${warning ? 'text-warning' : 'text-brand-300'}`}
      />
      <p className="max-w-sm text-sm text-ink-muted">{text}</p>
    </div>
  )
}
