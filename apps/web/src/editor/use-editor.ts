import type { ContentBundle, ContentDetail, ContentKind } from '@dashboard/shared'
import { useMutation } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { useToast } from '../components/ui/toast-context'
import { KIND_PATH, useContentChanged } from '../hooks/content'
import { apiFieldErrors } from '../lib/api-errors'
import { spacePath } from '../lib/home'
import type { ContentSaveInput } from '../services/data-source'
import { useDataSource } from '../services/use-data-source'
import { useHistory, type Edits, type History } from './use-history'

/** Work that moves along from the address of a new thing to the address it gets. */
let handedOver: { name: string; history: unknown; saved: string } | null = null
/** With its version: work left behind must never replace what was saved after it. */
const nameOf = (kind: ContentKind, id: string, version: number) => `${kind}:${id}:${version}`

export interface Editor<Draft> extends Edits<Draft> {
  dirty: boolean
  saving: boolean
  /** Why the last save failed. */
  error: unknown
  /** Somebody else saved a newer version in between. */
  conflict: boolean
  save: (force?: boolean) => void
}

/** Is this key press meant for a text box? Then undo belongs to the box. */
const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    target instanceof HTMLTextAreaElement ||
    (target instanceof HTMLInputElement &&
      !['checkbox', 'radio', 'button', 'range', 'color'].includes(target.type)))

/** What the three editors share: steps back, saving, and not overwriting each other. */
export function useEditor<Draft, Bundle extends ContentBundle>({
  code,
  kind,
  detail,
  initial,
  toInput,
  ready,
  finish,
}: {
  code: string
  kind: ContentKind
  /** null = not saved yet. */
  detail: ContentDetail<Bundle> | null
  initial: Draft
  toInput: (draft: Draft) => ContentSaveInput
  /** Whether there is enough to save. */
  ready: (draft: Draft) => boolean
  /** Fills in what may be left empty (a title) right before saving. */
  finish?: (draft: Draft) => Draft
}): Editor<Draft> {
  const { t } = useTranslation()
  const ds = useDataSource()
  const navigate = useNavigate()
  const { show } = useToast()
  const changed = useContentChanged()
  const name = detail ? nameOf(kind, detail.id, detail.current_version) : null
  const [start] = useState(() =>
    name && handedOver?.name === name
      ? { history: handedOver.history as History<Draft>, saved: handedOver.saved }
      : { history: initial, saved: detail ? JSON.stringify(initial) : '' },
  )
  const edits = useHistory<Draft>(start.history)
  const { value: draft, undo, redo } = edits
  const [saved, setSaved] = useState(start.saved)
  const [created, setCreated] = useState<{ id: string; version: number } | null>(null)
  const [untouched] = useState(() => JSON.stringify(initial))

  const save = useMutation({
    mutationFn: ({ draft, force }: { draft: Draft; force: boolean }) => {
      const input = toInput(draft)
      return detail
        ? ds.saveContent<Bundle>(code, kind, detail.id, {
            ...input,
            ...(!force && { base_version: detail.current_version }),
          })
        : ds.createContent<Bundle>(code, kind, input)
    },
    onSuccess: (result, sent) => {
      setSaved(JSON.stringify(sent.draft))
      changed(code, result)
      show(t('editor.saved'))
      if (!detail) setCreated({ id: result.id, version: result.current_version })
    },
  })

  const { history } = edits
  useEffect(() => {
    if (!created) return
    handedOver = { name: nameOf(kind, created.id, created.version), history, saved }
    const address = `${spacePath(code)}/${KIND_PATH[kind]}/${created.id}/ubah`
    void navigate(address, { replace: true })
  }, [created, kind, code, navigate, history, saved])
  useEffect(() => {
    if (name && handedOver?.name === name) handedOver = null
  }, [name])

  const now = useMemo(() => JSON.stringify(draft), [draft])
  // A new thing nobody typed into yet may be left without a question.
  const dirty = now !== saved && (Boolean(detail) || now !== untouched)
  const { mutate, isPending } = save
  const canSave = ready(draft) && (dirty || !detail)
  const { change } = edits
  const run = useCallback(
    (force = false) => {
      if (isPending || !ready(draft)) return
      const whole = finish ? finish(draft) : draft
      if (whole !== draft) change(() => whole)
      mutate({ draft: whole, force })
    },
    [isPending, mutate, draft, ready, finish, change],
  )

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return
      const key = event.key.toLowerCase()
      if (key === 's') {
        event.preventDefault()
        if (canSave) run()
      } else if (key === 'z' && !isTyping(event.target)) {
        event.preventDefault()
        if (event.shiftKey) redo()
        else undo()
      } else if (key === 'y' && !isTyping(event.target)) {
        event.preventDefault()
        redo()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [canSave, run, undo, redo])

  return {
    ...edits,
    dirty: dirty && !created,
    saving: isPending,
    error: save.error,
    conflict: save.isError && apiFieldErrors(save.error).base_version !== undefined,
    save: run,
  }
}
