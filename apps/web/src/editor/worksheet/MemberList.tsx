import type { BundleField, DateGrain } from '@dashboard/shared'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSpace } from '../../hooks/use-space'
import { useMembers } from './use-members'

const SHOWN = 100

/** Tick the members that count; long lists are searched, not scrolled. */
export function MemberList({
  datasetId,
  field,
  grain,
  values,
  onValues,
}: {
  datasetId: string
  field: BundleField
  grain?: DateGrain
  values: (string | null)[]
  onValues: (values: (string | null)[]) => void
}) {
  const { t } = useTranslation()
  const { code } = useSpace()
  const { members, isPending, isError, label } = useMembers(code, datasetId, field, grain)
  const [words, setWords] = useState('')
  const asked = words.trim().toLowerCase()
  const known = new Set(members.map((member) => member.key))
  // A chosen member that is no longer in the data stays visible, or nobody could remove it.
  const all = [
    ...values.filter((key) => !known.has(key)).map((key) => ({ key, label: label(key) })),
    ...members,
  ]
  const found = all.filter((member) => member.label.toLowerCase().includes(asked))
  if (isPending) return <p className="text-xs text-ink-muted">{t('states.loading')}</p>
  if (isError) return <p className="text-xs text-danger">{t('board.filter.failed')}</p>
  return (
    <div className="space-y-1.5">
      {all.length > 8 && (
        <input
          type="search"
          value={words}
          onChange={(event) => setWords(event.target.value)}
          aria-label={t('editor.searchMember')}
          placeholder={t('editor.searchMember')}
          className="min-h-9 pointer-coarse:min-h-11 w-full rounded-lg border border-line-strong bg-surface px-2.5 text-sm"
        />
      )}
      <ul className="max-h-52 space-y-0.5 overflow-y-auto rounded-lg border border-line p-1">
        {found.slice(0, SHOWN).map((member) => {
          const picked = values.includes(member.key)
          return (
            <li key={member.key ?? '\u0000'}>
              <label className="flex min-h-9 pointer-coarse:min-h-11 cursor-pointer items-center gap-2 rounded-md px-2 text-sm hover:bg-brand-50">
                <input
                  type="checkbox"
                  checked={picked}
                  onChange={() =>
                    onValues(
                      picked
                        ? values.filter((value) => value !== member.key)
                        : [...values, member.key],
                    )
                  }
                  className="size-4 shrink-0 accent-brand-700"
                />
                <span className="min-w-0 break-words">{member.label}</span>
              </label>
            </li>
          )
        })}
        {found.length === 0 && (
          <li className="px-2 py-2 text-sm text-ink-muted">{t('states.noSearchResult')}</li>
        )}
      </ul>
      <p className="text-xs text-ink-muted" role="status">
        {t('board.filter.chosen', { count: values.length })}
        {found.length > SHOWN && ` · ${t('board.filter.more', { count: found.length - SHOWN })}`}
      </p>
    </div>
  )
}
