import { type CanvasItem } from '@dashboard/shared'
import { ArrowRight, Download, ExternalLink, RotateCcw } from 'lucide-react'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { inLocale, useLocale } from '../i18n/use-locale'
import { useBoard } from './board-context'
import { cardFrame, useCardTint } from './card-look'
import { useNeededHeight } from './measure'
import { RichText } from './RichText'
import { fillDates } from './rich-text'

const ALIGN = { LEFT: 'text-left', CENTER: 'text-center', RIGHT: 'text-right' } as const
const TONE = {
  PLAIN: '',
  SOFT: 'rounded-2xl border border-line bg-brand-50',
  BRAND: 'rounded-2xl bg-brand-700 text-white',
} as const

export function TextItem({ item }: { item: CanvasItem }) {
  const locale = useLocale()
  const { stamps } = useBoard()
  const { text = '', text_en, align = 'LEFT', tone = 'PLAIN' } = item.config
  const body = useRef<HTMLDivElement>(null)
  useNeededHeight(item.config.key, body)
  // A soft text is a card too: it takes the tint of the cards when there is one.
  const tint = useCardTint(item)
  const frame = cardFrame(tint)
  return (
    <div
      className={`flex h-full flex-col justify-center text-sm leading-relaxed ${
        tint ? `rounded-2xl ${frame.className}` : TONE[tone]
      }`}
      style={frame.style}
    >
      <div ref={body} className={`${ALIGN[align]} ${tone === 'PLAIN' ? 'px-1 py-1' : 'px-4 py-3'}`}>
        <RichText
          text={fillDates(inLocale(locale, text, text_en), stamps, locale)}
          onBrand={tone === 'BRAND'}
        />
      </div>
    </div>
  )
}

export function ImageItem({ item }: { item: CanvasItem }) {
  const locale = useLocale()
  const { source } = useBoard()
  if (!item.file_id) return null
  return (
    <img
      src={source.fileUrl(item.file_id)}
      alt={inLocale(locale, item.config.alt ?? '', item.config.alt_en)}
      loading="lazy"
      className={`size-full rounded-2xl ${
        item.config.fit === 'COVER' ? 'object-cover' : 'object-contain'
      }`}
    />
  )
}

export function ButtonItem({ item }: { item: CanvasItem }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { controls } = useBoard()
  const { action = 'LINK', url, page, title, title_en } = item.config
  const standard = {
    LINK: t('board.button.link'),
    PAGE: t('board.button.page'),
    RESET: t('board.toolbar.RESET'),
    DOWNLOAD: t('board.toolbar.DOWNLOAD'),
  }[action]
  const label = title ? inLocale(locale, title, title_en) : standard
  const Icon = { LINK: ExternalLink, PAGE: ArrowRight, RESET: RotateCcw, DOWNLOAD: Download }[
    action
  ]
  const look =
    'my-auto flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-700 px-4 py-1.5 text-center text-sm font-semibold break-words text-white shadow-xs hover:bg-brand-800'
  const content = (
    <>
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      {label}
    </>
  )
  if (action === 'LINK') {
    if (!url) return null
    return (
      <div className="flex h-full">
        <a href={url} target="_blank" rel="noopener noreferrer" className={look}>
          {content}
        </a>
      </div>
    )
  }
  return (
    <div className="flex h-full">
      <button
        type="button"
        className={look}
        onClick={(event) => {
          if (action === 'PAGE' && page) controls.goPage(page)
          if (action === 'RESET') controls.reset()
          if (action === 'DOWNLOAD') {
            // One download menu per dashboard: the button opens the one in the toolbar.
            const menu = event.currentTarget
              .closest('[data-board]')
              ?.querySelector<HTMLElement>('[data-board-download]')
            menu?.scrollIntoView({ block: 'center' })
            menu?.click()
          }
        }}
      >
        {content}
      </button>
    </div>
  )
}
