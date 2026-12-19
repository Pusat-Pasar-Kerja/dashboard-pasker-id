import { WORKSPACE_ROLES, formatWib, type WorkspaceMemberDto } from '@dashboard/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Ban, Eye, PencilLine, Trash2, UserPlus, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '../../components/ui/Badge'
import { Button, ButtonLink } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/Dialog'
import { FormAlert } from '../../components/ui/Form'
import { PageHeader } from '../../components/ui/PageHeader'
import { Section } from '../../components/ui/Section'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { useToast } from '../../components/ui/toast-context'
import { RoleBadge } from '../../data/badges'
import { ChoiceCards } from '../../data/ChoiceCards'
import { matches } from '../../data/space/people'
import { SpacePage, type Space } from '../../data/SpacePage'
import { QuickSearch } from '../../data/sql/TableTree'
import { useAdminUsers, useMembers } from '../../hooks/queries'
import { useLocale } from '../../i18n/use-locale'
import { apiErrorText } from '../../lib/api-errors'
import { spacePath } from '../../lib/home'
import { useDataSource } from '../../services/use-data-source'

type Role = WorkspaceMemberDto['role_code']
/** A list this long is easier to search than to read. */
const SEARCH_FROM = 12

export function MembersPage() {
  const { t } = useTranslation()
  return (
    <SpacePage>
      {(space) => (
        <>
          <PageHeader
            title={t('nav.members')}
            subtitle={t('data.member.intro')}
            crumbs={[{ label: space.name, to: spacePath(space.code) }, { label: t('nav.members') }]}
          />
          <Members space={space} />
        </>
      )}
    </SpacePage>
  )
}

/** Every change answers with the new list; what people may open elsewhere follows from it. */
function useMemberList(code: string) {
  const client = useQueryClient()
  return (list: WorkspaceMemberDto[]) => {
    client.setQueryData(['members', code], list)
    for (const key of ['workspace', 'workspaces', 'admin-users', 'me', 'grants']) {
      void client.invalidateQueries({ queryKey: [key] })
    }
  }
}

function Members({ space }: { space: Space }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { code } = space
  const ds = useDataSource()
  const toast = useToast()
  const keep = useMemberList(code)
  const members = useMembers(code)
  // Only administrators decide who belongs to a workspace.
  const manages = space.isAdmin && !space.workspace.is_archived
  const [words, setWords] = useState('')
  const [target, setTarget] = useState<WorkspaceMemberDto | null>(null)
  const [asking, setAsking] = useState(false)
  const change = useMutation({
    mutationFn: ({ member, role }: { member: WorkspaceMemberDto; role: Role }) =>
      ds.updateMember(code, member.user.id, role),
    onSuccess: (list, { member, role }) => {
      keep(list)
      toast.show(
        t('data.member.changed', { name: member.user.display_name, role: t(`codes.role.${role}`) }),
      )
    },
    onError: (error) => toast.show(apiErrorText(t, error), 'error'),
  })
  const remove = useMutation({
    mutationFn: (member: WorkspaceMemberDto) => ds.removeMember(code, member.user.id),
    onSuccess: (list, member) => {
      setAsking(false)
      keep(list)
      toast.show(t('data.member.removed', { name: member.user.display_name }))
    },
    onError: (error) => {
      setAsking(false)
      toast.show(apiErrorText(t, error), 'error')
    },
  })
  if (members.isPending) return <LoadingState rows={6} />
  if (members.isError) {
    return <ErrorState error={members.error} onRetry={() => void members.refetch()} />
  }
  const shown = members.data.filter(({ user }) => matches(user, words))
  return (
    <div className="space-y-5">
      {manages && <AddMember space={space} members={members.data} />}
      <Section
        title={t('data.member.count', { count: members.data.length })}
        description={t('data.member.admins')}
      >
        {members.data.length === 0 ? (
          <EmptyState
            title={t('data.member.noneTitle')}
            description={manages ? t('data.member.noneAdmin') : t('data.member.none')}
          />
        ) : (
          <>
            {members.data.length >= SEARCH_FROM && (
              <div className="mb-3 max-w-md">
                <QuickSearch label={t('data.member.search')} value={words} onChange={setWords} />
              </div>
            )}
            {shown.length === 0 && (
              <p className="py-3 text-sm text-ink-muted">{t('states.noSearchResult')}</p>
            )}
            <ul className="divide-y divide-line">
              {shown.map((member) => {
                const { user } = member
                return (
                  <li
                    key={user.id}
                    className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 font-semibold">
                        <span className="min-w-0 break-words">{user.display_name}</span>
                        {user.system_role && (
                          <Badge tone="brand" label={t(`codes.systemRole.${user.system_role}`)} />
                        )}
                        {!user.is_active && (
                          <Badge tone="muted" icon={Ban} label={t('data.member.inactive')} />
                        )}
                      </p>
                      <p className="text-sm break-all text-ink-muted">{user.email}</p>
                      <p className="text-xs text-ink-muted">
                        {t('data.member.since', {
                          date: formatWib(member.joined_at, locale, false),
                        })}
                      </p>
                    </div>
                    {manages ? (
                      <div className="flex shrink-0 items-center gap-1">
                        <select
                          aria-label={t('data.member.roleOf', { name: user.display_name })}
                          value={member.role_code}
                          disabled={change.isPending}
                          onChange={(event) =>
                            change.mutate({ member, role: event.target.value as Role })
                          }
                          className="min-h-11 rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink focus:border-brand-500"
                        >
                          {WORKSPACE_ROLES.map((role) => (
                            <option key={role} value={role}>
                              {t(`codes.role.${role}`)}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          aria-label={t('data.member.remove', { name: user.display_name })}
                          onClick={() => {
                            setTarget(member)
                            setAsking(true)
                          }}
                          className="inline-flex size-11 items-center justify-center rounded-lg text-ink-muted hover:bg-danger-soft hover:text-danger"
                        >
                          <Trash2 aria-hidden="true" className="size-4" />
                        </button>
                      </div>
                    ) : (
                      <RoleBadge value={member.role_code} />
                    )}
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </Section>
      <ConfirmDialog
        open={asking}
        title={t('data.member.removeTitle', { name: target?.user.display_name })}
        body={t('data.member.removeBody', { space: space.name })}
        confirmLabel={t('actions.remove')}
        busy={remove.isPending}
        onConfirm={() => target && remove.mutate(target)}
        onCancel={() => setAsking(false)}
      />
    </div>
  )
}

/** Pick an account by name or e-mail, then say what the person may do. */
function AddMember({ space, members }: { space: Space; members: WorkspaceMemberDto[] }) {
  const { t } = useTranslation()
  const ds = useDataSource()
  const toast = useToast()
  const keep = useMemberList(space.code)
  const users = useAdminUsers('')
  const [words, setWords] = useState('')
  const [picked, setPicked] = useState<string | null>(null)
  const [role, setRole] = useState<Role>('VIEWER')
  const chosen = users.data?.find((user) => user.id === picked) ?? null
  const add = useMutation({
    mutationFn: (id: string) => ds.addMember(space.code, id, role),
    onSuccess: (list) => {
      keep(list)
      toast.show(t('data.member.added', { name: chosen?.display_name }))
      setPicked(null)
      setWords('')
      setRole('VIEWER')
    },
  })
  const inside = new Set(members.map((member) => member.user.id))
  const found = words.trim()
    ? (users.data ?? []).filter((user) => user.is_active && matches(user, words))
    : []
  return (
    <Section title={t('data.member.add')} description={t('data.member.addHint')}>
      {chosen ? (
        <form
          className="animate-fade-in space-y-4"
          onSubmit={(event) => {
            event.preventDefault()
            add.mutate(chosen.id)
          }}
        >
          <div className="flex items-center justify-between gap-3 rounded-xl bg-brand-50 p-3">
            <div className="min-w-0 text-sm">
              <p className="font-semibold break-words text-brand-800">{chosen.display_name}</p>
              <p className="break-all text-ink-muted">{chosen.email}</p>
            </div>
            <button
              type="button"
              aria-label={t('data.member.pickOther')}
              disabled={add.isPending}
              onClick={() => {
                add.reset()
                setPicked(null)
              }}
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-surface"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          </div>
          <ChoiceCards
            legend={t('data.member.role')}
            value={role}
            onChange={setRole}
            columns={2}
            choices={WORKSPACE_ROLES.map((value) => ({
              value,
              label: t(`codes.role.${value}`),
              hint: t(`codes.roleHelp.${value}`),
              icon: value === 'EDITOR' ? PencilLine : Eye,
            }))}
          />
          <FormAlert message={add.isError ? apiErrorText(t, add.error) : null} />
          <Button type="submit" icon={UserPlus} loading={add.isPending}>
            {t('data.member.addThis')}
          </Button>
        </form>
      ) : (
        <div className="space-y-3">
          <div className="max-w-md">
            <QuickSearch label={t('data.member.find')} value={words} onChange={setWords} />
          </div>
          {users.isError && <ErrorState error={users.error} onRetry={() => void users.refetch()} />}
          {found.length > 0 && (
            <ul className="max-h-72 divide-y divide-line overflow-y-auto rounded-xl border border-line">
              {found.map((user) => (
                <li key={user.id}>
                  <button
                    type="button"
                    disabled={inside.has(user.id)}
                    onClick={() => setPicked(user.id)}
                    className="flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-brand-50 disabled:bg-canvas disabled:hover:bg-canvas"
                  >
                    <span className="min-w-0">
                      <span className="block font-medium break-words">{user.display_name}</span>
                      <span className="block break-all text-ink-muted">{user.email}</span>
                    </span>
                    {inside.has(user.id) && (
                      <span className="shrink-0 text-xs text-ink-muted">
                        {t('data.member.already')}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {words.trim() && users.data && found.length === 0 && (
            <div className="flex animate-fade-in flex-col items-start gap-3 text-sm">
              <p className="text-ink-muted">{t('data.member.notFound')}</p>
              <ButtonLink to="/admin/users" variant="secondary" icon={UserPlus}>
                {t('data.member.newAccount')}
              </ButtonLink>
            </div>
          )}
        </div>
      )}
    </Section>
  )
}
