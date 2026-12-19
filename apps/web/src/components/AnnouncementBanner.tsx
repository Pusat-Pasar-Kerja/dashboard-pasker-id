import { Megaphone, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { usePublicSettings } from '../hooks/queries'
import { useExitRef } from './ui/exit'

const DISMISSED_KEY = 'dp.dismissed-announcement'

function wasDismissed(text: string): boolean {
  try {
    return sessionStorage.getItem(DISMISSED_KEY) === text
  } catch {
    return false
  }
}

/** The announcement of the site settings; closing it counts for this tab and this text. */
function Banner({ text }: { text: string }) {
  const { t } = useTranslation()
  const [dismissed, setDismissed] = useState(() => wasDismissed(text))
  const exitRef = useExitRef<HTMLDivElement>()
  if (!text || dismissed) return null
  return (
    <div
      ref={exitRef}
      role="status"
      className="flex animate-fade-in items-start gap-3 border-b border-line bg-pastel-butter px-4 py-2 text-sm text-ink sm:px-6 lg:px-8"
    >
      <Megaphone aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-pastel-butter-ink" />
      <p className="min-w-0 flex-1 break-words whitespace-pre-line">
        <span className="sr-only">{t('shell.announcement')}: </span>
        {text}
      </p>
      <button
        type="button"
        onClick={() => {
          setDismissed(true)
          try {
            sessionStorage.setItem(DISMISSED_KEY, text)
          } catch {
            // Storage blocked: closed for this view only.
          }
        }}
        className="-my-2 -mr-2 inline-flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-neutral-soft"
      >
        <X aria-hidden="true" className="size-4" />
        <span className="sr-only">{t('shell.dismiss')}</span>
      </button>
    </div>
  )
}

/** Shown above every page with the website's frame, signed in or not. */
export function AnnouncementBanner() {
  const settings = usePublicSettings()
  const text = settings.data?.['site.announcement'] ?? ''
  return <Banner key={text} text={text} />
}
