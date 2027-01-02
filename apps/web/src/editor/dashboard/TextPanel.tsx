import {
  MOST_TEXT_FIGURES,
  type CanvasItem,
  type DashboardBundle,
  type TextFigureShow,
  type WorksheetBundle,
} from '@dashboard/shared'
import { AlignCenter, AlignLeft, AlignRight, Hash } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { figureMark, nextFigureId, withoutFigure } from '../../board/text-figures'
import { ContentPicker } from '../ContentPicker'
import { Segments } from '../../components/ui/Segments'
import { Group } from '../controls'
import type { SetConfig } from './ItemPanel'
import { partsOf, withParts, type Parts } from './model'
import { FigureKindDialog, TextFigureList } from './TextFigures'

/** What each button puts around the marked words. */
const MARKS = {
  heading: ['\n# ', ''],
  bold: ['**', '**'],
  italic: ['*', '*'],
  list: ['\n- ', ''],
  link: ['[', '](https://)'],
  asOf: ['{data_per}', ''],
  refreshed: ['{diperbarui}', ''],
} as const

const MARK_BUTTON =
  'min-h-9 pointer-coarse:min-h-11 rounded-lg border border-line px-2 text-xs font-semibold hover:border-brand-300 hover:bg-brand-50'

/** Words on the canvas, in a small writing style nobody has to learn: the buttons write it. */
export function TextPanel({
  bundle,
  item,
  set,
  onParts,
}: {
  bundle: DashboardBundle
  item: CanvasItem
  set: SetConfig
  onParts: (next: (parts: Parts) => Parts) => void
}) {
  const { t } = useTranslation()
  const [language, setLanguage] = useState<'id' | 'en'>('id')
  const [dialog, setDialog] = useState<null | 'chart' | { id: string; chart: WorksheetBundle }>(
    null,
  )
  const box = useRef<HTMLTextAreaElement>(null)
  const id = useId()
  const { config } = item
  const field = language === 'id' ? 'text' : 'text_en'
  const text = config[field] ?? ''
  const figures = config.figures ?? []
  const full = figures.length >= MOST_TEXT_FIGURES

  /** Writes at the cursor of the box, or over the words marked there. */
  const write = (
    before: string,
    after: string,
    step: string,
    more: Parameters<SetConfig>[0] = {},
  ) => {
    const element = box.current
    const from = element?.selectionStart ?? text.length
    const to = element?.selectionEnd ?? text.length
    const atStart = from === 0 || text[from - 1] === '\n'
    const opening = atStart ? before.trimStart() || before : before
    const next = text.slice(0, from) + opening + text.slice(from, to) + after + text.slice(to)
    set({ ...more, [field]: next }, step)
    requestAnimationFrame(() => {
      if (!element) return
      element.focus()
      const start = from + opening.length
      element.setSelectionRange(start, start + (to - from))
    })
  }
  const put = (mark: keyof typeof MARKS) => {
    const [before, after] = MARKS[mark]
    write(before, after, `${field}-${mark}`)
  }
  /** A new figure from the chosen chart, with its mark where the cursor stood. */
  const addFigure = (worksheetId: string, show: TextFigureShow) => {
    const figure = { id: nextFigureId(figures), worksheet_id: worksheetId, show }
    write(figureMark(figure.id), '', `${field}-figure`, { figures: [...figures, figure] })
  }

  return (
    <Group title={t('editor.item.kind.TEXT')}>
      <Segments
        label={t('editor.textItem.language')}
        value={language}
        options={[
          { value: 'id', label: t('editor.text.indonesian') },
          { value: 'en', label: t('editor.text.english') },
        ]}
        onValue={setLanguage}
      />
      <div>
        <label htmlFor={id} className="mb-1 block text-xs font-semibold">
          {t('editor.textItem.text')}
        </label>
        <div
          role="group"
          aria-label={t('editor.textItem.style')}
          className="mb-1.5 flex flex-wrap gap-1"
        >
          {(Object.keys(MARKS) as (keyof typeof MARKS)[]).map((mark) => (
            <button key={mark} type="button" onClick={() => put(mark)} className={MARK_BUTTON}>
              {t(`editor.textItem.${mark}`)}
            </button>
          ))}
          <button
            type="button"
            disabled={full}
            title={full ? t('editor.textItem.figureFull', { count: MOST_TEXT_FIGURES }) : undefined}
            onClick={() => setDialog('chart')}
            className={`${MARK_BUTTON} inline-flex items-center gap-1 text-brand-700 disabled:cursor-not-allowed disabled:opacity-50`}
          >
            <Hash aria-hidden="true" className="size-3.5" />
            {t('editor.textItem.figure')}
          </button>
        </div>
        <textarea
          id={id}
          ref={box}
          rows={8}
          maxLength={5000}
          value={text}
          onChange={(event) => set({ [field]: event.target.value }, field)}
          className="w-full rounded-lg border border-line-strong bg-surface px-2.5 py-2 text-sm leading-relaxed focus:border-brand-500"
        />
        <p className="text-xs text-ink-muted">{t('editor.textItem.hint')}</p>
        <p className="text-xs text-ink-muted">{t('editor.textItem.figureHint')}</p>
      </div>
      <TextFigureList
        bundle={bundle}
        figures={figures}
        text={text}
        onInsert={(figure) => write(figureMark(figure), '', `${field}-figure`)}
        onRemove={(figure) => set(withoutFigure(config, figure), 'figure-remove')}
      />
      <Segments
        label={t('editor.textItem.align')}
        value={config.align ?? 'LEFT'}
        options={[
          { value: 'LEFT', label: t('editor.textItem.aligns.LEFT'), icon: AlignLeft },
          { value: 'CENTER', label: t('editor.textItem.aligns.CENTER'), icon: AlignCenter },
          { value: 'RIGHT', label: t('editor.textItem.aligns.RIGHT'), icon: AlignRight },
        ]}
        onValue={(align) => set({ align: align === 'LEFT' ? undefined : align })}
      />
      <Segments
        label={t('editor.textItem.tone')}
        value={config.tone ?? 'PLAIN'}
        options={(['PLAIN', 'SOFT', 'BRAND'] as const).map((tone) => ({
          value: tone,
          label: t(`editor.textItem.tones.${tone}`),
        }))}
        onValue={(tone) => set({ tone: tone === 'PLAIN' ? undefined : tone })}
      />
      {dialog === 'chart' && (
        <ContentPicker
          kinds={['WORKSHEET']}
          several={false}
          lead={t('editor.pickChart.leadFigure')}
          onClose={() => setDialog(null)}
          onPick={([picked]) => {
            if (picked?.bundle.kind !== 'WORKSHEET') return setDialog(null)
            const chart = picked.bundle
            onParts((now) => withParts(now, partsOf(chart)))
            setDialog({ id: picked.id, chart })
          }}
        />
      )}
      {dialog && dialog !== 'chart' && (
        <FigureKindDialog
          worksheet={dialog.chart.worksheet}
          dataset={dialog.chart.datasets[dialog.chart.worksheet.dataset_id]}
          onBack={() => setDialog('chart')}
          onClose={() => setDialog(null)}
          onPick={(show) => {
            addFigure(dialog.id, show)
            setDialog(null)
          }}
        />
      )}
    </Group>
  )
}
