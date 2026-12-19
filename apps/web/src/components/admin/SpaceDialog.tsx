import { codeSchema, type WorkspaceDto } from '@dashboard/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, Save } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { apiErrorText, apiFieldErrors, serverText } from '../../lib/api-errors'
import { useDataSource } from '../../services/use-data-source'
import { Button } from '../ui/Button'
import { FormAlert, TextArea, TextField } from '../ui/Form'
import { useToast } from '../ui/toast-context'
import { PanelDialog } from './PanelDialog'
import { refreshSpaces } from './refresh'

/** "Informasi Pasar Kerja" -> "INFORMASI-PASAR-KERJA": a first proposal, free to change. */
function proposeCode(name: string): string {
  const words = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .split(/[^A-Z0-9]+/)
    .filter(Boolean)
  let code = ''
  for (const word of words) {
    const longer = code ? `${code}-${word}` : word
    if (longer.length > 24) break
    code = longer
  }
  return code || (words[0] ?? '').slice(0, 24)
}

/** Make a workspace, or change its name, code and description. */
export function SpaceDialog({
  space,
  onClose,
}: {
  space: WorkspaceDto | null
  onClose: () => void
}) {
  const { t } = useTranslation()
  const ds = useDataSource()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [name, setName] = useState(space?.name ?? '')
  const [nameEn, setNameEn] = useState(space?.name_en ?? '')
  const [description, setDescription] = useState(space?.description ?? '')
  /** null = still follows the name. */
  const [ownCode, setOwnCode] = useState<string | null>(space?.workspace_code ?? null)
  const [errors, setErrors] = useState<{ name?: string; code?: string }>({})
  const code = (ownCode ?? proposeCode(name)).trim()

  const values = {
    workspace_code: code.toUpperCase(),
    name: name.trim(),
    name_en: nameEn.trim(),
    description: description.trim(),
  }
  const before = {
    workspace_code: space?.workspace_code ?? '',
    name: space?.name ?? '',
    name_en: space?.name_en ?? '',
    description: space?.description ?? '',
  }
  const keys = Object.keys(values) as (keyof typeof values)[]
  const changed = keys.filter((key) => values[key] !== before[key])

  const save = useMutation({
    mutationFn: () =>
      space
        ? ds.updateWorkspace(
            space.id,
            Object.fromEntries(changed.map((key) => [key, values[key]])) as Partial<typeof values>,
          )
        : ds.createWorkspace(values),
    onSuccess: (saved) => {
      refreshSpaces(queryClient)
      toast.show(t(space ? 'admin.spaces.saved' : 'admin.spaces.created', { name: saved.name }))
      onClose()
    },
    onError: (error) => {
      const message = apiFieldErrors(error).workspace_code
      if (message) setErrors({ code: serverText(t, message) ?? t('admin.spaces.invalidCode') })
    },
  })

  const submit = () => {
    const found = {
      name: values.name ? undefined : t('form.required'),
      code: codeSchema(40).safeParse(code).success ? undefined : t('admin.spaces.invalidCode'),
    }
    setErrors(found)
    if (!found.name && !found.code && changed.length > 0) save.mutate()
  }

  return (
    <PanelDialog
      title={space ? t('admin.spaces.editTitle', { name: space.name }) : t('admin.spaces.create')}
      subtitle={space ? undefined : t('admin.spaces.createIntro')}
      busy={save.isPending}
      dirty={changed.length > 0}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={save.isPending}>
            {t('actions.cancel')}
          </Button>
          <Button
            type="submit"
            icon={space ? Save : Plus}
            loading={save.isPending}
            disabled={Boolean(space) && changed.length === 0}
          >
            {space ? t('actions.save') : t('admin.spaces.create')}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={t('fields.name')}
          required
          maxLength={200}
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={errors.name}
        />
        <TextField
          label={t('fields.nameEn')}
          maxLength={200}
          lang="en"
          value={nameEn}
          onChange={(event) => setNameEn(event.target.value)}
        />
      </div>
      <TextField
        label={t('admin.spaces.code')}
        required
        maxLength={40}
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck={false}
        hint={t('admin.spaces.codeHint')}
        value={ownCode ?? proposeCode(name)}
        onChange={(event) => setOwnCode(event.target.value.toUpperCase())}
        error={errors.code}
      />
      {space && values.workspace_code !== before.workspace_code && (
        <p
          role="status"
          className="animate-fade-in rounded-xl bg-warning-soft p-3 text-sm text-warning"
        >
          {t('admin.spaces.codeWarning')}
        </p>
      )}
      <TextArea
        label={t('fields.description')}
        rows={3}
        maxLength={2000}
        value={description}
        onChange={(event) => setDescription(event.target.value)}
      />
      <FormAlert message={save.isError && !errors.code ? apiErrorText(t, save.error) : null} />
    </PanelDialog>
  )
}
