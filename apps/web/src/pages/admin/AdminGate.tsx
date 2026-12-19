import { Outlet } from 'react-router'
import { useCurrentUser } from '../../hooks/queries'
import { NotFoundPage } from '../NotFoundPage'

/** Administration pages exist only for administrators; the API refuses everyone else anyway. */
export function AdminGate() {
  const me = useCurrentUser()
  return me.data?.is_admin ? <Outlet /> : <NotFoundPage />
}
