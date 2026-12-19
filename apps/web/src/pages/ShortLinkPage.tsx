import { useQuery } from '@tanstack/react-query'
import { Navigate, useParams } from 'react-router'
import { LoadingState } from '../components/ui/States'
import { PublicSiteLayout } from '../layout/PublicSiteLayout'
import { useDataSource } from '../services/use-data-source'
import { NotFoundRoute } from './NotFoundRoute'

/** /AB12CD from a poster or a QR code leads to the dashboard it was printed for. */
export function ShortLinkPage() {
  const { code = '' } = useParams()
  const ds = useDataSource()
  const target = useQuery({
    queryKey: ['public', 'short', code],
    queryFn: () => ds.resolveShort(code),
    retry: false,
    staleTime: Infinity,
  })
  if (target.data) return <Navigate to={`/lihat/${target.data.slug}`} replace />
  if (target.isError) return <NotFoundRoute />
  return (
    <PublicSiteLayout>
      <LoadingState />
    </PublicSiteLayout>
  )
}
