import {
  CANVAS,
  filtersFor,
  type CanvasItem,
  type DashboardBundle,
  type ItemConfig,
} from '@dashboard/shared'
import { ArrowLeft, Copy, ExternalLink, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/ui/Button'
import { useSpace } from '../../hooks/use-space'
import { inLocale, useLocale } from '../../i18n/use-locale'
import { siteBase } from '../../lib/download'
import { useDataSource } from '../../services/use-data-source'
import { ContentPicker } from '../ContentPicker'
import { Check, Group, Segments, Select, TextBox } from '../controls'
import { FilterPanel } from './FilterPanel'
import { ImagePicker } from './ImagePicker'
import {
  changeConfig,
  changeItem,
  copyItem,
  partsOf,
  removeItem,
  withParts,
  type DashboardDraft,
  type Parts,
} from './model'
import { TextPanel } from './TextPanel'

export type Change = (next: (draft: DashboardDraft) => DashboardDraft, step?: string) => void
export type SetConfig = (change: Partial<ItemConfig>, step?: string) => void

/** Settings of the chosen thing. */
export function ItemPanel({
  bundle,
  item,
  pageKey,
  name,
  parts,
  onParts,
  onDraft,
  onSelect,
  onPlaceWidth,
}: {
  bundle: DashboardBundle
  item: CanvasItem
  pageKey: string
  name: string
  parts: Parts
  onParts: (next: (parts: Parts) => Parts) => void
  onDraft: Change
  onSelect: (key: string | null) => void
  onPlaceWidth: (key: string, w: number) => void
}) {
  const { t } = useTranslation()
  const { key } = item.config
  const set: SetConfig = (change, step) =>
    onDraft((now) => changeConfig(now, key, change), step && `${key}-${step}`)
  return (
    <section aria-label={name} className="rounded-2xl border border-line bg-surface shadow-xs">
      <header className="flex items-center gap-2 border-b border-line px-3 py-2">
        <button
          type="button"
          onClick={() => onSelect(null)}
          className="inline-flex size-10 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-brand-50 hover:text-brand-700 pointer-coarse:size-11"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          <span className="sr-only">{t('editor.item.back')}</span>
        </button>
        <div className="min-w-0">
          <p className="text-xs text-ink-muted">{t(`editor.item.kind.${item.type}`)}</p>
          <h2 className="text-sm leading-snug font-bold break-words text-brand-800">{name}</h2>
        </div>
      </header>

      {item.type === 'WORKSHEET' && (
        <ChartSettings
          bundle={bundle}
          item={item}
          pageKey={pageKey}
          set={set}
          onParts={onParts}
          onDraft={onDraft}
        />
      )}
      {item.type === 'FILTER' && (
        <FilterPanel
          key={key}
          bundle={bundle}
          item={item}
          pageKey={pageKey}
          parts={parts}
          set={set}
        />
      )}
      {item.type === 'TEXT' && <TextPanel key={key} item={item} set={set} />}
      {item.type === 'IMAGE' && <ImageSettings item={item} set={set} onDraft={onDraft} />}
      {item.type === 'BUTTON' && <ButtonSettings bundle={bundle} item={item} set={set} />}

      <Group title={t('editor.item.place')}>
        <Segments
          label={t('editor.item.width')}
          value={String(item.layout.lg.w)}
          options={[3, 4, 6, 8, 12].map((w) => ({
            value: String(w),
            label: t(`editor.item.widths.${w as 3 | 4 | 6 | 8 | 12}`),
          }))}
          onValue={(w) => onPlaceWidth(key, Number(w))}
        />
        <p className="text-xs text-ink-muted">
          {t('editor.item.placeHint', { columns: CANVAS.lg.columns })}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            icon={Copy}
            onClick={() => {
              let made: string | null = null
              onDraft((now) => {
                const copy = copyItem(now, pageKey, key)
                made = copy.keys[0] ?? null
                return copy.draft
              })
              if (made) onSelect(made)
            }}
          >
            {t('actions.duplicate')}
          </Button>
          <Button
            variant="ghost"
            icon={Trash2}
            className="text-danger hover:bg-danger-soft"
            onClick={() => {
              onSelect(null)
              onDraft((now) => removeItem(now, key))
            }}
          >
            {t('actions.removeThis')}
          </Button>
        </div>
      </Group>
    </section>
  )
}

function ChartSettings({
  bundle,
  item,
  pageKey,
  set,
  onParts,
  onDraft,
}: {
  bundle: DashboardBundle
  item: CanvasItem
  pageKey: string
  set: SetConfig
  onParts: (next: (parts: Parts) => Parts) => void
  onDraft: Change
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { code } = useSpace()
  const [swapping, setSwapping] = useState(false)
  const { config } = item
  const worksheet = item.worksheet_id ? bundle.worksheets[item.worksheet_id] : undefined
  const page = bundle.pages.find((p) => p.key === pageKey)
  const filters = page ? filtersFor(bundle, page) : []
  const isKpi = worksheet?.chart_type === 'KPI'
  return (
    <>
      <Group title={t('editor.item.kind.WORKSHEET')} hint={worksheet?.title}>
        <div className="flex flex-wrap gap-2">
          {worksheet && (
            <a
              href={`${siteBase()}ruang/${code}/worksheet/${worksheet.id}/ubah`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-line-strong px-3 text-sm font-semibold hover:bg-neutral-soft"
            >
              <ExternalLink aria-hidden="true" className="size-4" />
              {t('editor.item.editChart')}
            </a>
          )}
          <Button variant="secondary" onClick={() => setSwapping(true)}>
            {t('editor.item.swapChart')}
          </Button>
        </div>
        <p className="text-xs text-ink-muted">{t('editor.item.editChartHint')}</p>
      </Group>
      <Group title={t('editor.item.heading')}>
        <Check
          label={t('editor.item.showTitle')}
          checked={config.show_title !== false}
          onValue={(on) => set({ show_title: on ? undefined : false })}
        />
        {config.show_title !== false && (
          <>
            <TextBox
              label={t('editor.item.ownTitle')}
              placeholder={worksheet?.title}
              maxLength={200}
              value={config.title ?? ''}
              onValue={(title) => set({ title }, 'title')}
            />
            {config.title && (
              <TextBox
                label={t('editor.item.ownTitleEn')}
                maxLength={200}
                value={config.title_en ?? ''}
                onValue={(title_en) => set({ title_en }, 'title_en')}
              />
            )}
          </>
        )}
        <Check
          label={t('editor.item.frame')}
          checked={config.frame !== false}
          onValue={(on) => set({ frame: on ? undefined : false })}
        />
      </Group>
      <Group title={t('editor.item.interaction')}>
        {!isKpi && (
          <Check
            label={t('editor.item.click')}
            hint={t('editor.item.clickHint')}
            checked={config.click !== false}
            onValue={(on) => set({ click: on ? undefined : false })}
          />
        )}
        {filters.length > 0 && worksheet && (
          <fieldset className="min-w-0 space-y-2">
            <legend className="mb-1 text-xs font-semibold">{t('editor.item.follows')}</legend>
            {filters.map((filter) => {
              const target = filter.config.targets?.find((x) => x.dataset === worksheet.dataset_id)
              const first = filter.config.targets?.[0]
              const field = first && bundle.datasets[first.dataset]?.fields[first.field]
              const label =
                inLocale(locale, filter.config.title ?? '', filter.config.title_en) ||
                (field ? inLocale(locale, field.label, field.label_en) : filter.config.key)
              const excluded = filter.config.exclude?.includes(config.key) ?? false
              return (
                <Check
                  key={filter.config.key}
                  label={label}
                  hint={target ? undefined : t('editor.item.otherData')}
                  disabled={!target}
                  checked={Boolean(target) && !excluded}
                  onValue={(on) =>
                    onDraft((now) => {
                      const list = filter.config.exclude ?? []
                      const exclude = on
                        ? list.filter((key) => key !== config.key)
                        : [...list, config.key]
                      return changeConfig(now, filter.config.key, {
                        exclude: exclude.length > 0 ? exclude : undefined,
                      })
                    })
                  }
                />
              )
            })}
          </fieldset>
        )}
      </Group>
      {swapping && (
        <ContentPicker
          kinds={['WORKSHEET']}
          several={false}
          onClose={() => setSwapping(false)}
          onPick={([chart]) => {
            setSwapping(false)
            if (!chart) return
            onParts((now) => withParts(now, partsOf(chart.bundle)))
            onDraft((now) =>
              changeItem(now, config.key, (old) => ({ ...old, worksheet_id: chart.id })),
            )
          }}
        />
      )}
    </>
  )
}

function ImageSettings({
  item,
  set,
  onDraft,
}: {
  item: CanvasItem
  set: SetConfig
  onDraft: Change
}) {
  const { t } = useTranslation()
  const ds = useDataSource()
  const { code } = useSpace()
  const [choosing, setChoosing] = useState(false)
  const { config } = item
  return (
    <Group title={t('editor.item.kind.IMAGE')}>
      {item.file_id && (
        <img
          src={ds.fileUrl(code, item.file_id)}
          alt=""
          className="max-h-36 w-full rounded-lg bg-canvas object-contain"
        />
      )}
      <Button variant="secondary" onClick={() => setChoosing(true)}>
        {t('editor.image.change')}
      </Button>
      <TextBox
        label={t('editor.image.alt')}
        hint={t('editor.image.altHint')}
        maxLength={300}
        value={config.alt ?? ''}
        onValue={(alt) => set({ alt }, 'alt')}
      />
      <TextBox
        label={t('editor.image.altEn')}
        maxLength={300}
        value={config.alt_en ?? ''}
        onValue={(alt_en) => set({ alt_en }, 'alt_en')}
      />
      <Segments
        label={t('editor.image.fit')}
        value={config.fit ?? 'CONTAIN'}
        options={(['CONTAIN', 'COVER'] as const).map((fit) => ({
          value: fit,
          label: t(`editor.image.fits.${fit}`),
        }))}
        onValue={(fit) => set({ fit })}
      />
      {choosing && (
        <ImagePicker
          kind="IMAGE"
          onClose={() => setChoosing(false)}
          onPick={(file) => {
            setChoosing(false)
            onDraft((now) =>
              changeConfig(
                changeItem(now, config.key, (old) => ({ ...old, file_id: file.id })),
                config.key,
                {
                  alt: file.alt_text ?? undefined,
                  alt_en: file.alt_text_en ?? undefined,
                },
              ),
            )
          }}
        />
      )}
    </Group>
  )
}

const ACTIONS = ['LINK', 'PAGE', 'RESET', 'DOWNLOAD'] as const

function ButtonSettings({
  bundle,
  item,
  set,
}: {
  bundle: DashboardBundle
  item: CanvasItem
  set: SetConfig
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { config } = item
  const action = config.action ?? 'LINK'
  return (
    <Group title={t('editor.item.kind.BUTTON')}>
      <TextBox
        label={t('editor.button.text')}
        maxLength={200}
        value={config.title ?? ''}
        onValue={(title) => set({ title }, 'title')}
      />
      <TextBox
        label={t('editor.button.textEn')}
        maxLength={200}
        value={config.title_en ?? ''}
        onValue={(title_en) => set({ title_en }, 'title_en')}
      />
      <Select
        label={t('editor.button.action')}
        value={action}
        options={ACTIONS.map((value) => ({ value, label: t(`editor.button.actions.${value}`) }))}
        onValue={(value) => set({ action: value })}
      />
      {action === 'LINK' && (
        <TextBox
          label={t('editor.button.url')}
          type="url"
          placeholder="https://"
          maxLength={500}
          value={config.url ?? ''}
          onValue={(url) => set({ url }, 'url')}
        />
      )}
      {action === 'PAGE' && (
        <Select
          label={t('editor.button.page')}
          value={config.page ?? ''}
          options={[
            ...(config.page ? [] : [{ value: '', label: t('editor.choose') }]),
            ...bundle.pages.map((page) => ({
              value: page.key,
              label: inLocale(locale, page.title, page.title_en),
            })),
          ]}
          onValue={(page) => set({ page })}
        />
      )}
    </Group>
  )
}
