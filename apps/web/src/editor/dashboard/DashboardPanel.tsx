import { CARD_LOOKS, type DashboardBundle, type ItemType } from '@dashboard/shared'
import {
  ChartColumn,
  Image as ImageIcon,
  ListFilter,
  Plus,
  SquareMousePointer,
  Table2,
  Type,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/ui/Button'
import { Tabs } from '../../components/ui/Tabs'
import { useSpace } from '../../hooks/use-space'
import { inLocale, useLocale } from '../../i18n/use-locale'
import { useDataSource } from '../../services/use-data-source'
import { Check, Entry, Group, LongText, NumberBox, Segments, Select, TextBox } from '../controls'
import { moved } from '../moved'
import { PaletteField } from '../PaletteField'
import { ImagePicker } from './ImagePicker'
import type { Change } from './ItemPanel'
import { addPage, changePage, removePage, type DashboardDraft } from './model'

const ADD: readonly { type: ItemType; icon: LucideIcon }[] = [
  { type: 'WORKSHEET', icon: ChartColumn },
  { type: 'FILTER', icon: ListFilter },
  { type: 'TEXT', icon: Type },
  { type: 'IMAGE', icon: ImageIcon },
  { type: 'BUTTON', icon: SquareMousePointer },
  // Last and as wide as the chart, so that both columns stay even.
  { type: 'ROWS', icon: Table2 },
]

/** Everything about the dashboard as a whole, while no single thing is chosen. */
export function DashboardPanel({
  draft,
  bundle,
  pageKey,
  onPage,
  onAdd,
  onDraft,
}: {
  draft: DashboardDraft
  bundle: DashboardBundle
  pageKey: string
  onPage: (key: string) => void
  onAdd: (type: ItemType) => void
  onDraft: Change
}) {
  const { t } = useTranslation()
  const [tab, setTab] = useState('isi')
  return (
    <Tabs
      label={t('editor.settings')}
      active={tab}
      onChange={setTab}
      tabs={[
        {
          id: 'isi',
          label: t('editor.tab.content'),
          content: (
            <div className="rounded-2xl border border-line bg-surface shadow-xs">
              <Group title={t('editor.add.title')} hint={t('editor.add.lead')}>
                <div className="grid grid-cols-2 gap-2">
                  {ADD.map(({ type, icon: Icon }) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => onAdd(type)}
                      className="flex min-h-12 items-center gap-2.5 rounded-xl border border-line px-3 text-left text-sm font-semibold hover:border-brand-300 hover:bg-brand-50 first:col-span-2 first:border-brand-300 first:bg-brand-50 last:col-span-2"
                    >
                      <Icon aria-hidden="true" className="size-5 shrink-0 text-brand-700" />
                      {t(`editor.item.kind.${type}`)}
                    </button>
                  ))}
                </div>
              </Group>
              <Pages draft={draft} pageKey={pageKey} onPage={onPage} onDraft={onDraft} />
            </div>
          ),
        },
        {
          id: 'tampilan',
          label: t('editor.tab.look'),
          content: (
            <div className="rounded-2xl border border-line bg-surface shadow-xs">
              <Look draft={draft} bundle={bundle} onDraft={onDraft} />
            </div>
          ),
        },
        {
          id: 'teks',
          label: t('editor.tab.words'),
          content: (
            <div className="rounded-2xl border border-line bg-surface shadow-xs">
              <Words draft={draft} onDraft={onDraft} />
            </div>
          ),
        },
      ]}
    />
  )
}

function Pages({
  draft,
  pageKey,
  onPage,
  onDraft,
}: {
  draft: DashboardDraft
  pageKey: string
  onPage: (key: string) => void
  onDraft: Change
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const count = draft.pages.length
  return (
    <Group
      title={t('editor.pages.title')}
      hint={t('editor.pages.lead')}
      action={
        count < 20 && (
          <button
            type="button"
            onClick={() => {
              const { draft: next, key } = addPage(
                draft,
                t('editor.pages.name', { number: count + 1 }),
              )
              onDraft(() => next)
              onPage(key)
            }}
            className="inline-flex min-h-9 pointer-coarse:min-h-11 items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-2.5 text-xs font-semibold text-brand-700 hover:bg-brand-50"
          >
            <Plus aria-hidden="true" className="size-4" />
            {t('actions.add')}
          </button>
        )
      }
    >
      <ul className="space-y-1.5">
        {draft.pages.map((page, i) => {
          const name = inLocale(locale, page.title, page.title_en) || t('editor.pages.unnamed')
          const move = (to: number) => () =>
            onDraft((now) => ({ ...now, pages: moved(now.pages, i, to) }))
          return (
            <Entry
              key={page.key}
              title={name}
              subtitle={t('editor.pages.items', { count: page.items.length })}
              name={name}
              open={page.key === pageKey}
              onOpen={() => onPage(page.key)}
              {...(count > 1 && {
                onUp: i > 0 ? move(i - 1) : null,
                onDown: i < count - 1 ? move(i + 1) : null,
              })}
              onRemove={
                count > 1
                  ? () => {
                      const next = draft.pages[i === 0 ? 1 : i - 1]
                      if (page.key === pageKey && next) onPage(next.key)
                      onDraft((now) => removePage(now, page.key))
                    }
                  : undefined
              }
            >
              <TextBox
                label={t('editor.pages.titleId')}
                maxLength={120}
                value={page.title}
                onValue={(title) =>
                  onDraft((now) => changePage(now, page.key, { title }), `page-${page.key}`)
                }
              />
              <TextBox
                label={t('editor.pages.titleEn')}
                maxLength={120}
                value={page.title_en ?? ''}
                onValue={(title_en) =>
                  onDraft((now) => changePage(now, page.key, { title_en }), `page-en-${page.key}`)
                }
              />
            </Entry>
          )
        })}
      </ul>
    </Group>
  )
}

function Look({
  draft,
  bundle,
  onDraft,
}: {
  draft: DashboardDraft
  bundle: DashboardBundle
  onDraft: Change
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const ds = useDataSource()
  const { code } = useSpace()
  const [choosing, setChoosing] = useState(false)
  const { theme, interaction } = draft
  const setTheme = (next: Partial<DashboardDraft['theme']>) =>
    onDraft((now) => ({ ...now, theme: { ...now.theme, ...next } }))
  const header = theme.header ?? 'BANNER'
  const filters = draft.pages
    .flatMap((page) => page.items)
    .filter((item) => item.type === 'FILTER' && item.config.control !== 'DATE_RANGE')
  return (
    <>
      <Group title={t('editor.look.header')}>
        <Segments
          label={t('editor.look.headerHow')}
          value={header}
          options={(['BANNER', 'PLAIN', 'NONE'] as const).map((value) => ({
            value,
            label: t(`editor.look.headers.${value}`),
          }))}
          onValue={(value) => setTheme({ header: value })}
        />
        {header === 'BANNER' && (
          <div className="space-y-2">
            {draft.banner_file_id && (
              <img
                src={ds.fileUrl(code, draft.banner_file_id)}
                alt=""
                className="h-20 w-full rounded-lg object-cover"
              />
            )}
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => setChoosing(true)}>
                {draft.banner_file_id ? t('editor.look.bannerChange') : t('editor.look.bannerAdd')}
              </Button>
              {draft.banner_file_id && (
                <Button
                  variant="ghost"
                  onClick={() => onDraft((now) => ({ ...now, banner_file_id: null }))}
                >
                  {t('actions.removeThis')}
                </Button>
              )}
            </div>
            <p className="text-xs text-ink-muted">{t('editor.look.bannerHint')}</p>
            <Check
              label={t('editor.look.logos')}
              hint={t('editor.look.logosHint')}
              checked={theme.logos === true}
              onValue={(logos) => setTheme({ logos })}
            />
          </div>
        )}
      </Group>
      <Group title={t('editor.style.colors')}>
        <PaletteField
          label={t('editor.palette.title')}
          value={theme.palette ?? 'PASKER'}
          onValue={(palette) => setTheme({ palette })}
        />
        <div className="space-y-1">
          <Segments
            label={t('editor.look.cards')}
            value={theme.cards ?? 'PLAIN'}
            options={CARD_LOOKS.map((value) => ({
              value,
              label: t(`editor.look.cardLooks.${value}`),
            }))}
            onValue={(cards) => setTheme({ cards })}
          />
          <p className="text-xs leading-snug text-ink-muted">{t('editor.look.cardsHint')}</p>
        </div>
        <Segments
          label={t('editor.look.background')}
          value={theme.background ?? 'SOFT'}
          options={(['SOFT', 'PLAIN'] as const).map((value) => ({
            value,
            label: t(`editor.look.backgrounds.${value}`),
          }))}
          onValue={(background) => setTheme({ background })}
        />
      </Group>
      <Group title={t('editor.play.title')} hint={t('editor.play.lead')}>
        <Select
          label={t('editor.play.filter')}
          value={interaction.play_filter ?? ''}
          options={[
            { value: '', label: t('editor.play.none') },
            ...filters.map((item) => {
              const target = item.config.targets?.[0]
              const field = target && bundle.datasets[target.dataset]?.fields[target.field]
              return {
                value: item.config.key,
                label:
                  inLocale(locale, item.config.title ?? '', item.config.title_en) ||
                  (field ? inLocale(locale, field.label, field.label_en) : item.config.key),
              }
            }),
          ]}
          onValue={(key) =>
            onDraft((now) => ({
              ...now,
              interaction: { ...now.interaction, play_filter: key || null },
            }))
          }
        />
        {interaction.play_filter && (
          <NumberBox
            label={t('editor.play.seconds')}
            min={0.5}
            max={10}
            step={0.5}
            value={interaction.play_seconds ?? 1.5}
            onValue={(seconds) =>
              onDraft(
                (now) => ({
                  ...now,
                  interaction: { ...now.interaction, play_seconds: seconds ?? 1.5 },
                }),
                'play-seconds',
              )
            }
          />
        )}
      </Group>
      {choosing && (
        <ImagePicker
          kind="BANNER"
          onClose={() => setChoosing(false)}
          onPick={(file) => {
            setChoosing(false)
            onDraft((now) => ({ ...now, banner_file_id: file.id }))
          }}
        />
      )}
    </>
  )
}

function Words({ draft, onDraft }: { draft: DashboardDraft; onDraft: Change }) {
  const { t } = useTranslation()
  const set = (key: 'title' | 'title_en' | 'description' | 'description_en') => (value: string) =>
    onDraft((now) => ({ ...now, [key]: value }), key)
  return (
    <>
      <Group title={t('editor.text.indonesian')}>
        <TextBox
          label={t('editor.text.title')}
          maxLength={200}
          value={draft.title}
          onValue={set('title')}
        />
        <LongText
          label={t('editor.text.description')}
          hint={t('editor.text.descriptionHint')}
          rows={4}
          maxLength={2000}
          value={draft.description}
          onValue={set('description')}
        />
      </Group>
      <Group title={t('editor.text.english')} hint={t('editor.text.englishHint')}>
        <TextBox
          label={t('editor.text.title')}
          maxLength={200}
          value={draft.title_en}
          onValue={set('title_en')}
        />
        <LongText
          label={t('editor.text.description')}
          rows={4}
          maxLength={2000}
          value={draft.description_en}
          onValue={set('description_en')}
        />
      </Group>
    </>
  )
}
