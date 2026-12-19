import { useMemo } from 'react'
import { useAdminUsers, useMembers } from '../hooks/queries'

export interface Person {
  id: string
  name: string
  email: string
}

/**
 * Everyone who can be given something in this workspace: its members, and the administrators,
 * who may open every workspace without being a member. For administrators only.
 */
export function usePeople(code: string) {
  const members = useMembers(code)
  const users = useAdminUsers('')
  const people = useMemo(() => {
    const found = new Map<string, Person>()
    for (const { user } of members.data ?? []) {
      if (user.is_active) {
        found.set(user.id, { id: user.id, name: user.display_name, email: user.email })
      }
    }
    for (const user of users.data ?? []) {
      if (user.is_active && user.system_role) {
        found.set(user.id, { id: user.id, name: user.display_name, email: user.email })
      }
    }
    return [...found.values()].sort((a, b) => a.name.localeCompare(b.name, 'id'))
  }, [members.data, users.data])
  return {
    people,
    isPending: members.isPending || users.isPending,
    error: members.error ?? users.error,
  }
}
