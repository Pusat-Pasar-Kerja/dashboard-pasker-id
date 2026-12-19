import { useTranslation } from 'react-i18next'
import { Group, LongText, TextBox } from '../controls'
import type { WorksheetDraft } from './model'

/** Words around the chart, in both languages. */
export function TextPanel({
  draft,
  suggestion,
  onDraft,
}: {
  draft: WorksheetDraft
  suggestion: string
  onDraft: (next: (draft: WorksheetDraft) => WorksheetDraft, step?: string) => void
}) {
  const { t } = useTranslation()
  const set = (key: keyof WorksheetDraft) => (value: string) =>
    onDraft((now) => ({ ...now, [key]: value }), key)
  return (
    <>
      <Group title={t('editor.text.indonesian')}>
        <TextBox
          label={t('editor.text.title')}
          hint={t('editor.text.titleHint')}
          placeholder={suggestion}
          maxLength={200}
          value={draft.title}
          onValue={set('title')}
        />
        <TextBox
          label={t('editor.text.subtitle')}
          maxLength={300}
          value={draft.subtitle}
          onValue={set('subtitle')}
        />
        <LongText
          label={t('editor.text.note')}
          hint={t('editor.text.noteHint')}
          maxLength={1000}
          value={draft.note}
          onValue={set('note')}
        />
      </Group>
      <Group title={t('editor.text.english')} hint={t('editor.text.englishHint')}>
        <TextBox
          label={t('editor.text.title')}
          maxLength={200}
          value={draft.title_en}
          onValue={set('title_en')}
        />
        <TextBox
          label={t('editor.text.subtitle')}
          maxLength={300}
          value={draft.subtitle_en}
          onValue={set('subtitle_en')}
        />
        <LongText
          label={t('editor.text.note')}
          maxLength={1000}
          value={draft.note_en}
          onValue={set('note_en')}
        />
      </Group>
    </>
  )
}
