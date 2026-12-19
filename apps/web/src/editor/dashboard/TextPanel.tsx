import type { CanvasItem } from '@dashboard/shared'
import { AlignCenter, AlignLeft, AlignRight } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Group, Segments } from '../controls'
import type { SetConfig } from './ItemPanel'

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

/** Words on the canvas, in a small writing style nobody has to learn: the buttons write it. */
export function TextPanel({ item, set }: { item: CanvasItem; set: SetConfig }) {
  const { t } = useTranslation()
  const [language, setLanguage] = useState<'id' | 'en'>('id')
  const box = useRef<HTMLTextAreaElement>(null)
  const id = useId()
  const { config } = item
  const field = language === 'id' ? 'text' : 'text_en'
  const text = config[field] ?? ''
  const put = (mark: keyof typeof MARKS) => {
    const element = box.current
    if (!element) return
    const [before, after] = MARKS[mark]
    const { selectionStart: from, selectionEnd: to } = element
    const atStart = from === 0 || text[from - 1] === '\n'
    const opening = atStart ? before.trimStart() || before : before
    const next = text.slice(0, from) + opening + text.slice(from, to) + after + text.slice(to)
    set({ [field]: next }, `${field}-${mark}`)
    requestAnimationFrame(() => {
      element.focus()
      const start = from + opening.length
      element.setSelectionRange(start, start + (to - from))
    })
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
            <button
              key={mark}
              type="button"
              onClick={() => put(mark)}
              className="min-h-9 pointer-coarse:min-h-11 rounded-lg border border-line px-2 text-xs font-semibold hover:border-brand-300 hover:bg-brand-50"
            >
              {t(`editor.textItem.${mark}`)}
            </button>
          ))}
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
      </div>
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
    </Group>
  )
}
